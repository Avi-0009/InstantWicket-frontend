import toast from "react-hot-toast";
import { getApiError } from "@/utils/apiError";

type Tone = "success" | "error" | "warning" | "info" | "loading";

const duration: Record<Tone, number> = {
  success: 4200,
  error: 7200,
  warning: 6200,
  info: 5000,
  loading: Infinity,
};

function show(tone: Tone, message: string, id?: string) {
  const text = Array.from(message, (character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127 ? " " : character;
  }).join("").replace(/[\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();
  const short = text.length > 220 ? text.slice(0, 217).trimEnd() + "…" : text;
  if (!short) return;
  const options = {
    id: id ?? `${tone}:${short}`,
    className: tone,
    duration: duration[tone],
    ariaProps: tone === "error"
      ? { role: "alert" as const, "aria-live": "assertive" as const }
      : { role: "status" as const, "aria-live": "polite" as const },
  };

  if (tone === "loading") return toast.loading(short, options);
  if (tone === "success") return toast.success(short, options);
  if (tone === "error") return toast.error(short, options);
  return toast(short, options);
}

interface OperationMessages {
  id?: string;
  loading: string;
  success: string;
  error: string;
}

export const notify = {
  success: (message: string) => show("success", message),
  error: (message: string) => show("error", message),
  warning: (message: string) => show("warning", message),
  info: (message: string) => show("info", message),
  loading: (message: string) => show("loading", message),
  dismiss: (id: string) => toast.dismiss(id),
  apiError: (error: unknown, fallback: string) => show("error", getApiError(error, fallback)),
  async track<T>(run: () => Promise<T>, messages: OperationMessages): Promise<T> {
    const id = show("loading", messages.loading, messages.id);
    try {
      const result = await run();
      show("success", messages.success, id);
      return result;
    } catch (error) {
      show("error", getApiError(error, messages.error), id);
      throw error;
    }
  },
};
