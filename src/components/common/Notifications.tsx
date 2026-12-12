import { useRef } from "react";
import { createPortal } from "react-dom";
import { Check, CircleAlert, Info, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { resolveValue, useToaster } from "react-hot-toast";
import { useLocation } from "react-router-dom";
import { notify } from "@/lib/notifications";
import { useNotificationHost } from "@/store/useNotificationHost";

const icons = {
  success: Check,
  error: CircleAlert,
  warning: TriangleAlert,
  info: Info,
  loading: LoaderCircle,
};

export default function Notifications() {
  const { toasts, handlers } = useToaster();
  const previousFocus = useRef<HTMLElement | null>(null);
  const { pathname } = useLocation();
  const host = useNotificationHost((state) => state.host);
  const scoring = pathname === "/match/live" || pathname.endsWith("/score");
  const visible = toasts.filter(({ visible }) => visible).slice(0, 2);

  const stack = (
    <section
      aria-label="Notifications"
      className={host ? "notice-stack notice-stack-inline" : scoring ? "notice-stack notice-stack-scoring" : "notice-stack"}
      onMouseEnter={handlers.startPause}
      onMouseLeave={handlers.endPause}
      onFocus={(event) => {
        if (event.relatedTarget instanceof HTMLElement && !event.currentTarget.contains(event.relatedTarget)) {
          previousFocus.current = event.relatedTarget;
        }
        handlers.startPause();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) handlers.endPause();
      }}
    >
      {visible.map((toast) => {
        const tone = toast.type === "blank"
          ? toast.className === "warning" ? "warning" : "info"
          : toast.type === "custom" ? "info" : toast.type;
        const Icon = icons[tone];
        return (
          <div className="notice-card" data-tone={tone} key={toast.id}>
            <span className="notice-icon" aria-hidden="true">
              <Icon size={16} className={tone === "loading" ? "animate-spin" : undefined} />
            </span>
            <span className="notice-message" {...toast.ariaProps}>
              {resolveValue(toast.message, toast)}
            </span>
            <button
              type="button"
              className="notice-dismiss"
              aria-label="Dismiss notification"
              onClick={(event) => {
                if (document.activeElement === event.currentTarget) previousFocus.current?.focus();
                handlers.endPause();
                notify.dismiss(toast.id);
              }}
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </section>
  );
  return host ? createPortal(stack, host) : stack;
}
