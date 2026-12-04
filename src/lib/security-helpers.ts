/**
 * Error khusus untuk pesan validasi aman yang memang ditujukan kepada pengguna.
 */
export class SafeAppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeAppError";
  }
}

interface ErrorLike {
  message?: unknown;
}

/**
 * Mengubah error database/jaringan/runtime menjadi pesan aman berbahasa Indonesia
 * tanpa membocorkan stack trace, nama tabel, atau detail SQL mentah ke client.
 */
export function toSafeErrorMessage(
  err: unknown,
  fallbackMessage: string
): string {
  if (err instanceof SafeAppError) {
    return err.message;
  }

  if (err && typeof err === "object") {
    const { message } = err as ErrorLike;

    if (typeof message === "string") {
      const lower = message.toLowerCase();
      if (lower.includes("failed to fetch") || lower.includes("network")) {
        return "Gangguan koneksi internet. Silakan periksa jaringan Anda lalu coba lagi.";
      }
    }
  }

  return fallbackMessage;
}

/**
 * Memvalidasi URL eksternal agar hanya mengizinkan protokol http/https (anti-XSS).
 */
export function toSafeHttpUrl(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Memvalidasi URL pratinjau media aman (http/https/blob) untuk tag img/iframe.
 */
export function toSafeMediaPreviewUrl(
  rawUrl: string | null | undefined
): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  // File unggahan disajikan dari situs sendiri
  if (trimmed.startsWith("/api/files/") && !trimmed.includes("..")) {
    return trimmed;
  }
  if (trimmed.startsWith("blob:")) {
    return trimmed;
  }
  return toSafeHttpUrl(trimmed);
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Memastikan string berformat UUID v4/standar yang valid sebelum dipakai pada query atau rute [id].
 */
export function isValidUuid(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false;
  return UUID_REGEX.test(value.trim());
}

