import { notify } from "@/lib/notifications";

export async function shareSportsPage(title: string, path: string) {
  const url = new URL(path, window.location.origin).href;
  try {
    if (navigator.share) await navigator.share({ title, url });
    else { await navigator.clipboard.writeText(url); notify.success("Link copied."); }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) notify.error("Could not share this link.");
  }
}
