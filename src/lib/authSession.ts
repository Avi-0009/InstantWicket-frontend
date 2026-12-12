export function tokenExpiry(token: string | null) {
  try {
    const segment = token?.split(".")[1];
    if (!segment) return null;
    const timestamp = JSON.parse(atob(segment.replace(/-/g, "+").replace(/_/g, "/"))).exp;
    return typeof timestamp === "number" && Number.isFinite(timestamp) ? timestamp * 1000 : null;
  } catch {
    return null;
  }
}
