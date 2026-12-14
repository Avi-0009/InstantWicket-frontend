import { useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Register } from "@/Api/Auth";
import { registerSecure, validateNewPassword } from "@/Api/EmailAuth";
import { issuedCode } from "@/lib/emailVerification";
import type { AuthFlow } from "@/lib/emailVerification";
import { getApiError } from "@/utils/apiError";
import { notify } from "@/lib/notifications";

export default function SignUpForm({ isSignUp, setIsSignUp, emailEnabled, ready, onFlow }: {
  isSignUp: boolean;
  setIsSignUp: (value: boolean) => void;
  emailEnabled: boolean;
  ready: boolean;
  onFlow: (flow: AuthFlow) => void;
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const registration = useRef<symbol | null>(null);
  useLayoutEffect(() => () => { registration.current = null; }, [isSignUp]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !ready) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = String(fields.get("name")).trim();
    const phone = String(fields.get("phone"));
    const password = String(fields.get("password"));
    setError("");
    if (!name || !/^[1-9]\d{9}$/.test(phone)) {
      setError("Enter your name and a valid 10-digit phone number.");
      return;
    }
    const invalid = emailEnabled ? validateNewPassword(password, String(fields.get("confirm")))
      : password.length < 6 || password.length > 16 ? "Use a password between 6 and 16 characters." : "";
    if (invalid) { setError(invalid); return; }
    const attempt = Symbol();
    registration.current = attempt;
    setBusy(true);
    try {
      if (emailEnabled) {
        const challenge = await registerSecure({ name, phone_no: phone, email: String(fields.get("email")).trim(), password });
        if (registration.current !== attempt) return;
        form.reset();
        onFlow(issuedCode(challenge, "registration"));
      } else {
        await Register(name, phone, password);
        if (registration.current !== attempt) return;
        form.reset();
        setIsSignUp(false);
        notify.success("Account created. You can now sign in.");
      }
    } catch (cause) {
      setError(getApiError(cause, "Registration could not be completed."));
    } finally { setBusy(false); }
  }

  return <div inert={!isSignUp} className={`absolute inset-0 flex flex-col justify-center overflow-y-auto p-5 md:p-12 transition-all duration-500 ${isSignUp ? "opacity-100 visible scale-100 delay-200" : "opacity-0 invisible scale-95"}`}>
    <header className="mb-3 text-center md:text-left"><h1 className="text-2xl font-bold tracking-tight">Create Account</h1>
      <p className="text-sm text-muted-foreground">{emailEnabled ? "Verify an email to activate your cricket profile." : "Join InstantWicket to score and follow matches."}</p></header>
    <form className="product-form" onSubmit={submit} aria-busy={busy}>
      <label>Full name<input name="name" autoComplete="name" required maxLength={60}/></label>
      {emailEnabled && <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
      <label>Phone number<input name="phone" type="tel" autoComplete="tel" inputMode="numeric" pattern="[1-9][0-9]{9}" required maxLength={10}/></label>
      <label>Password<span className="relative"><input name="password" type={passwordVisible ? "text" : "password"} autoComplete="new-password"
        disabled={!ready} maxLength={emailEnabled ? 72 : 16} required className="pr-10!"/>
        <button type="button" onClick={() => setPasswordVisible(!passwordVisible)} aria-label={passwordVisible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-1 px-3">{passwordVisible ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
      {emailEnabled && <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" maxLength={72} required/></label>}
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <button className="product-button product-button--primary" type="submit" disabled={!ready || busy}>
        {busy ? "Creating account…" : "Create Account"} <ArrowRight size={16} aria-hidden="true"/>
      </button>
    </form>
    <p className="mt-3 flex justify-center gap-1 text-sm text-muted-foreground md:hidden">
      Already have an account? <button className="font-semibold text-accent-ink underline" onClick={() => setIsSignUp(false)}>Sign In</button>
    </p>
  </div>;
}
