const minCharacters = 6;
const maxBytes = 72;

export const passwordGuidance = `Use at least ${minCharacters} characters and no more than ${maxBytes} UTF-8 bytes.`;

export function validateNewPassword(password: string, confirm: string) {
  if ([...password].length < minCharacters || new TextEncoder().encode(password).length > maxBytes) {
    return passwordGuidance;
  }
  if (password.includes("\0")) return "Passwords cannot contain a null character.";
  if (password !== confirm) return "The passwords do not match.";
  return "";
}
