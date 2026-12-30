/**
 * Strips HTML tags and unsafe control characters from user-supplied public text.
 * React also auto-escapes JSX output; this provides defense-in-depth at storage time.
 */
export function sanitizePlainText(input: string, maxLength = 1000): string {
  return input
    .replace(/\u0000/g, "")
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .trim()
    .slice(0, maxLength);
}
