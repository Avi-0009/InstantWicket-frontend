import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/store/useAuthStore";
import { notify } from "@/lib/notifications";
import { authReturnPath } from "@/lib/authReturn";
import { getInitials } from "@/utils/helpers";
import { useEmailAuth } from "@/Api/EmailAuth";
import type { AuthSession } from "@/Api/EmailAuth";
import type { AuthFlow } from "@/lib/emailVerification";
import LoginForm from "../components/auth/LoginForm";
import SignUpForm from "../components/auth/SignUpForm";
import AuthOverlay from "../components/auth/AuthOverlay";
import VerificationDialog from "../components/auth/VerificationDialog";

export default function AuthPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [flow, setFlow] = useState<AuthFlow | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const { login, logout } = useAuthStore();
  const navigate = useNavigate();
  const capabilities = useEmailAuth();
  const emailEnabled = capabilities.data === true;
  const ready = capabilities.isSuccess;

  useEffect(() => {
    if (searchParams.get("expired")) {
      logout();
      notify.warning("Your session expired. Please sign in again.");
      const next = new URLSearchParams(searchParams);
      next.delete("expired");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, logout]);

  function finishSession(session: AuthSession) {
    login({ id: session.user.id, name: session.user.name, phone: session.user.phone_no,
      avatar: session.user.avatar || getInitials(session.user.name) }, session.token);
    setFlow(null);
    notify.success("Email verified. You are signed in.");
    navigate(authReturnPath(searchParams.get("next")), { replace: true });
  }

  return (
    <div className="auth-view min-h-dvh bg-background flex items-center justify-center p-3 sm:p-5 overflow-hidden font-sans">
      <div className={`relative w-full max-w-5xl foundation-card overflow-hidden flex flex-col md:block ${emailEnabled && isSignUp ? "min-h-[950px] md:min-h-[675px]" : "min-h-187.5 md:min-h-150"}`}>
        {capabilities.isError && <div className="absolute z-30 top-2 inset-x-2 flex justify-between gap-2 p-2 bg-background border border-border text-sm" role="alert">
          Authentication is temporarily unavailable. <button className="font-semibold underline" onClick={() => void capabilities.refetch()}>Try again</button>
        </div>}
        <div className={`absolute top-0 left-0 w-full md:w-1/2 h-[60%] md:h-full bg-card transition-transform duration-700 ease-in-out z-10 ${isSignUp ? "md:translate-x-full" : "translate-x-0"}`}>
          <LoginForm isSignUp={isSignUp} setIsSignUp={setIsSignUp} emailEnabled={emailEnabled} ready={ready} onFlow={setFlow}/>
          <SignUpForm isSignUp={isSignUp} setIsSignUp={setIsSignUp} emailEnabled={emailEnabled} ready={ready} onFlow={setFlow}/>
        </div>
        <AuthOverlay isSignUp={isSignUp} setIsSignUp={setIsSignUp}/>
      </div>
      {flow && emailEnabled && <VerificationDialog flow={flow} onChange={setFlow} onSession={finishSession}/>}
    </div>
  );
}
