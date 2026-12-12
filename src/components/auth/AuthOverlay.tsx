import { Eye, Trophy } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useAuthStore } from "../../store/useAuthStore";

interface AuthOverlayProps {
  isSignUp: boolean;
  setIsSignUp: (val: boolean) => void;
}

const AuthOverlay = ({ isSignUp, setIsSignUp }: AuthOverlayProps) => {
  const { continueAsGuest } = useAuthStore();

  return (
    <div
      className={`absolute bottom-0 md:top-0 right-0 w-full md:w-1/2 h-[40%] md:h-full glass-dark border-t md:border-t-0 md:border-l flex flex-col items-center justify-center text-center p-8 transition-transform duration-700 ease-in-out z-20 shadow-[var(--shadow-panel)] ${
        isSignUp ? "md:-translate-x-full" : "translate-x-0"
      }`}
    >
      <Trophy className="w-14 h-14 text-accent mb-6 hidden md:block" />
      <h2 className="text-3xl md:text-4xl font-bold text-inverse-foreground mb-4">
        {isSignUp ? "Welcome Back!" : "Hello, Scorer!"}
      </h2>
      <p className="text-inverse-muted font-medium max-w-sm mb-8 text-sm md:text-base hidden md:block">
        {isSignUp
          ? "To keep connected with your matches, please login with your personal info."
          : "Register with your personal details to start scoring live matches instantly."}
      </p>

      <div className="flex flex-col gap-4 w-full max-w-60">
        <button
          onClick={() => setIsSignUp(!isSignUp)}
          className="hidden md:block w-full py-3 rounded-xl border border-inverse-muted text-inverse-foreground hover:bg-inverse-foreground hover:text-inverse transition-colors font-bold tracking-wide"
        >
          {isSignUp ? "SWITCH TO SIGN IN" : "SWITCH TO SIGN UP"}
        </button>

        <div className="relative flex items-center py-2">
          <div className="grow border-t border-inverse-muted/35"></div>
          <span className="shrink-0 mx-4 text-inverse-muted text-xs font-bold">
            OR
          </span>
          <div className="grow border-t border-inverse-muted/35"></div>
        </div>

        {/* Replaced programmatic navigate with NavLink */}
        <NavLink
          to="/"
          onClick={() => continueAsGuest()}
          className="w-full py-3 rounded-xl bg-accent text-[#171717] hover:bg-[#ffdc44] transition-colors font-semibold flex items-center justify-center gap-2"
        >
          <Eye className="w-4 h-4" /> View Live Scores
        </NavLink>
      </div>
    </div>
  );
};
export default AuthOverlay;
