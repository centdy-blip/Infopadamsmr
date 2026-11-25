/**
 * Memvalidasi dan mensterilkan tautan eksternal agar hanya mengizinkan protokol HTTP/HTTPS.
 * Mencegah injeksi URI berbahaya seperti `javascript:` atau `data:`.
 */
export function sanitizeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 300) return "";

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.href;
  } catch {
    return "";
  }
}
