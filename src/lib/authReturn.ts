export function authReturnPath(next: string | null): string {
  if (!next || !/^\/(?:profile|settings|new-match|matches\/[^/?#]+\/score)(?:[?#]|$)/.test(next) || next.includes("\\")) return "/";
  return next;
}
