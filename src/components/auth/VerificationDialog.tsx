import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { isAxiosError } from "axios";
import { getApiError } from "@/utils/apiError";
import {
  resendCode, resetPassword, startEnrollment, startRecovery, validateNewPassword, verifyCode,
} from "@/Api/EmailAuth";
import type { AuthSession } from "@/Api/EmailAuth";
import { issuedCode } from "@/lib/emailVerification";
import type { AuthFlow } from "@/lib/emailVerification";

export default function VerificationDialog({ flow, onChange, onSession }: {
  flow: AuthFlow;
  onChange: (flow: AuthFlow | null) => void;
  onSession: (session: AuthSession) => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const lock = useRef(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { field.current?.focus(); }, [flow.step]);

  const remaining = "expiresAt" in flow ? Math.max(0, Math.ceil((flow.expiresAt - now) / 1000)) : null;
  const resendRemaining = flow.step === "code" ? Math.max(0, Math.ceil((flow.resendAt - now) / 1000)) : 0;
  const heading = flow.step === "enrollment" ? "Add your verified email"
    : flow.step === "request" ? "Recover your account"
    : flow.step === "code" ? "Enter your email code"
    : flow.step === "password" ? "Choose a new password" : "Password changed";

  async function run(work: () => Promise<void>, invalidMessage?: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try { await work(); }
    catch (cause) {
      setError(invalidMessage && isAxiosError(cause) && cause.response?.status === 400
        ? invalidMessage : getApiError(cause, "The request could not be confirmed. Please try again."));
    }
    finally { lock.current = false; setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      if (flow.step === "enrollment") {
        onChange(issuedCode(await startEnrollment(flow.pending.enrollment_token, String(data.get("email"))), "enrollment", flow.pending));
      } else if (flow.step === "request") {
        onChange(issuedCode(await startRecovery(String(data.get("email"))), "recovery"));
      } else if (flow.step === "code") {
        const result = await verifyCode(flow.challenge, flow.purpose, code);
        setCode("");
        if (result.session) onSession(result.session);
        else if (result.reset_grant && result.expires_in) onChange({ step: "password", grant: result.reset_grant, expiresAt: Date.now() + result.expires_in * 1000 });
        else setError("The server did not confirm verification. Please try again.");
      } else if (flow.step === "password") {
        const password = String(data.get("password"));
        const invalid = validateNewPassword(password, String(data.get("confirm")));
        if (invalid) { setError(invalid); return; }
        await resetPassword(flow.grant, password);
        onChange({ step: "done" });
      }
    }, flow.step === "code" ? "Code invalid or expired." : flow.step === "password" ? "Reset request invalid or expired." : undefined);
  }

  return <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onChange(null); }}>
    <Dialog.Portal><Dialog.Overlay className="product-overlay"/><Dialog.Content className="product-dialog" onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}>
      <Dialog.Title>{heading}</Dialog.Title>
      <Dialog.Description>{flow.step === "enrollment" ? "Verify an email to continue using the same cricket profile, matches and statistics."
        : flow.step === "request" ? "Enter your verified email. If it is eligible, we will send a recovery code."
        : flow.step === "code" ? "If eligible, you will receive a six-digit code. Keep the code private."
        : flow.step === "password" ? "Use at least 12 characters. Your existing sessions will end." : "Sign in again with your new password."}</Dialog.Description>
      <Dialog.Close className="product-dialog-close" disabled={busy} aria-label="Close verification"><X size={20}/></Dialog.Close>
      {flow.step === "done" ? <button className="product-button product-button--primary" onClick={() => onChange(null)}>Back to sign in</button> :
        <form key={flow.step} className="product-form" onSubmit={submit} aria-busy={busy}>
          {(flow.step === "request" || flow.step === "enrollment") && <label>Email address<input ref={field} type="email" name="email" autoComplete="email" maxLength={254} required disabled={busy}/></label>}
          {flow.step === "code" && <>
            <label>Verification code<input ref={field} name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              onPaste={(event) => { event.preventDefault(); setCode(event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6)); }}
              required disabled={busy} className="tracking-[.45em] font-mono"/></label>
            <p>{remaining === 0 ? "This code has expired. Start again to request a new code." : "Code expires in " + Math.floor((remaining ?? 0) / 60) + ":" + String((remaining ?? 0) % 60).padStart(2, "0") + "."}</p>
            <button type="button" className="product-button" disabled={busy || resendRemaining > 0 || remaining === 0}
              onClick={() => void run(async () => { onChange(issuedCode(await resendCode(flow.challenge), flow.purpose, flow.pending)); setCode(""); field.current?.focus(); })}>
              {resendRemaining > 0 ? "Resend in " + resendRemaining + " seconds" : "Resend code"}</button>
            {flow.purpose !== "registration" && <button type="button" className="product-link" disabled={busy || (!!flow.pending && resendRemaining > 0)}
              onClick={() => { setCode(""); setError(""); onChange(flow.pending ? { step: "enrollment", pending: flow.pending } : { step: "request" }); }}>Use a different email</button>}
          </>}
          {flow.step === "password" && <>
            <label>New password<input ref={field} name="password" type="password" autoComplete="new-password" maxLength={72} required disabled={busy}/></label>
            <label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" maxLength={72} required disabled={busy}/></label>
            {remaining === 0 && <p>This reset authorization has expired. Start recovery again.</p>}
          </>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <button type="submit" className="product-button product-button--primary" disabled={busy || remaining === 0 || (flow.step === "code" && code.length !== 6)}>
            {busy ? "Working…" : flow.step === "code" ? "Verify code" : flow.step === "password" ? "Change password" : "Send email code"}
          </button>
          {remaining === 0 && <button type="button" className="product-button" onClick={() => onChange(null)}>Start again</button>}
        </form>}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}
