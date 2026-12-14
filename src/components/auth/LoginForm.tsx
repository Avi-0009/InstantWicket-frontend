import { useLayoutEffect, useRef, useState } from "react";
import {
  Phone,
  Lock,
  ArrowRight,
  ChevronLeft,
  Eye,
  EyeOff,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { isAxiosError } from "axios";
import { useAuthStore } from "../../store/useAuthStore";
import { Login } from "../../Api/Auth";
import { loginSecure } from "@/Api/EmailAuth";
import type { AuthSession } from "@/Api/EmailAuth";
import type { AuthFlow } from "@/lib/emailVerification";
import { notify } from "@/lib/notifications";
import { authReturnPath } from "@/lib/authReturn";
import { getApiError } from "../../utils/apiError";

interface LoginFormProps {
  isSignUp: boolean;
  setIsSignUp: (val: boolean) => void;
  emailEnabled: boolean;
  ready: boolean;
  onFlow: (flow: AuthFlow) => void;
}

// 🔥 1. Define Zod Schemas for Phone and Password
const phoneSchema = z
  .string()
  .regex(
    /^[1-9]\d{9}$/,
    "Phone number must be exactly 10 digits and cannot start with 0.",
  );

const passwordSchema = z
  .string()
  .min(6, "Password must be at least 6 characters.")
  .max(16, "Password cannot exceed 16 characters.");

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

const LoginForm = ({ isSignUp, setIsSignUp, emailEnabled, ready, onFlow }: LoginFormProps) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login } = useAuthStore();

  // --- Login State ---
  const [loginPhone, setLoginPhone] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [isForgotMode, setIsForgotMode] = useState(false);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (emailEnabled) { setLoginPhone(e.target.value.slice(0, 254)); return; }
    let val = e.target.value.replace(/\D/g, "");
    if (val.startsWith("0")) {
      val = val.slice(1);
    }
    if (val.length > 10) {
      val = val.slice(0, 10);
    }
    setLoginPhone(val);
  };

  // Navigating away or switching forms cancels the intent to sign in.
  const loginAttempt = useRef<symbol | null>(null);
  useLayoutEffect(() => () => { loginAttempt.current = null; }, [isSignUp]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");

    // 🔥 Validate Phone
    if (!ready || isLoggingIn) return;
    const identifier = loginPhone.trim();
    if (emailEnabled ? !identifier : !phoneSchema.safeParse(identifier).success) {
      setLoginError(emailEnabled ? "Enter your email address or phone number." : "Enter a valid 10-digit phone number.");
      return;
    }
    if (emailEnabled ? !loginPassword || new TextEncoder().encode(loginPassword).length > 72 : !passwordSchema.safeParse(loginPassword).success) {
      setLoginError("Enter a valid password.");
      return;
    }

    const attempt = Symbol();
    loginAttempt.current = attempt;
    const previousToken = useAuthStore.getState().token;
    try {
      setIsLoggingIn(true);
      const data: AuthSession = emailEnabled ? await loginSecure(identifier, loginPassword) : await Login(identifier, loginPassword);
      if (attempt !== loginAttempt.current || previousToken !== useAuthStore.getState().token) return;
      setLoginPassword("");
      login(
        {
          id: data.user.id,
          name: data.user.name,
          phone: data.user.phone_no,
          avatar:
            data.user.avatar ||
            data.user.profile_picture ||
            getInitials(data.user.name),
        },
        data.token,
      );
      notify.success("Logged in successfully!");
      navigate(authReturnPath(searchParams.get("next")), { replace: true });
    } catch (err) {
      if (attempt !== loginAttempt.current) return;
      setLoginError(isAxiosError(err) && err.response?.status === 401 ? "Invalid credentials or too many attempts." : getApiError(err, "Could not sign in."));
      notify.error("Failed to login, Please try again!");
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (isForgotMode) {
    return (
      <div
        inert={isSignUp}
        className={`absolute top-0 left-0 w-full h-full flex flex-col justify-center p-8 md:p-12 transition-all duration-500 ${
          isSignUp
            ? "opacity-0 invisible scale-95"
            : "opacity-100 visible scale-100 delay-200"
        }`}
      >
        <button
          onClick={() => setIsForgotMode(false)}
          className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground mb-8 transition-colors w-fit"
        >
          <ChevronLeft className="w-4 h-4" /> Back to sign in
        </button>

        <div className="text-center md:text-left" role="status">
          <h1 className="text-2xl font-bold tracking-tight text-foreground mb-1">
            Password recovery unavailable
          </h1>
          <p className="text-muted-foreground text-sm">
            Password recovery is temporarily unavailable. You can still sign in
            with your existing password.
          </p>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STANDARD LOGIN RENDER
  // ---------------------------------------------------------------------------
  return (
    <div
      inert={isSignUp}
        className={`absolute top-0 left-0 w-full h-full flex flex-col justify-center p-8 md:p-12 transition-all duration-500 ${
        isSignUp
          ? "opacity-0 invisible scale-95"
          : "opacity-100 visible scale-100 delay-200"
      }`}
    >
      <div className="mb-8 text-center md:text-left">
        <h1 className="text-3xl font-bold tracking-tight text-foreground mb-1.5">
          Welcome Back
        </h1>
        <p className="text-muted-foreground text-sm">
          {emailEnabled ? "Phone-only accounts need an ownership review before email sign-in." : "Sign in to access your matches"}
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleLogin}>
        {/* Phone Input */}
        <div className="relative">
          <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type={emailEnabled ? "text" : "tel"}
                autoComplete="username"
            disabled={!ready}
            required
            value={loginPhone}
            onChange={handlePhoneChange}
            aria-label={emailEnabled ? "Email or phone number" : "Phone number"}
                placeholder={emailEnabled ? "Email or phone number" : "Phone Number"}
            className="flex h-11 w-full rounded-md border border-input bg-card pl-10 pr-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all"
          />
        </div>

        {/* Password Input */}
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type={showLoginPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            disabled={!ready}
            maxLength={emailEnabled ? 72 : 16}
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            aria-label="Password"
            placeholder="Password"
            className="flex h-11 w-full rounded-md border border-input bg-card pl-10 pr-10 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all"
          />
          <button
            type="button"
            aria-label={showLoginPassword ? "Hide password" : "Show password"}
            onClick={() => setShowLoginPassword(!showLoginPassword)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          >
            {showLoginPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Error Message */}
        {loginError && (
          <div className="text-destructive text-sm font-medium px-1">
            {loginError}
          </div>
        )}

        {/* Sign In Button */}
        <button
          type="submit"
          disabled={!ready || isLoggingIn}
          className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-11 w-full mt-2"
        >
          {isLoggingIn ? "Signing In..." : !ready ? "Waiting for sign-in…" : "Sign In"}{" "}
          <ArrowRight className="w-4 h-4 ml-2" />
        </button>
      </form>

      {/* Forgot Password Link - CENTERED BELOW SIGN IN */}
      <div className="mt-6 flex justify-center">
        <button
          type="button"
          disabled={!ready || isLoggingIn}
          onClick={() => { if (emailEnabled) onFlow({ step: "request" }); else setIsForgotMode(true); }}
          className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors hover:underline underline-offset-4"
        >
          Forgot password?
        </button>
      </div>

      {/* Mobile Sign Up Link */}
      <div className="mt-4 flex justify-center text-sm text-muted-foreground md:hidden">
        Don't have an account?{" "}
        <button
          onClick={() => setIsSignUp(true)}
          className="text-primary font-medium hover:underline underline-offset-4 ml-1"
        >
          Sign Up
        </button>
      </div>
    </div>
  );
};

export default LoginForm;
