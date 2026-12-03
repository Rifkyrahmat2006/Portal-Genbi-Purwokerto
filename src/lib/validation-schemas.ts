import { z } from "zod";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Membersihkan input teks biasa dari null byte, control characters,
 * CRLF berlebih, serta spasi awal/akhir.
 */
export function sanitizeTextInput(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(CONTROL_CHARS_REGEX, "")
    .trim();
}

export const uuidStringSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, "Format ID tidak valid.");

export function sanitizedTextSchema(options: {
  min?: number;
  max: number;
  minMessage?: string;
  maxMessage?: string;
}) {
  const minLen = options.min ?? 1;
  return z
    .string()
    .transform(sanitizeTextInput)
    .pipe(
      z
        .string()
        .min(
          minLen,
          options.minMessage ??
            `Input teks wajib diisi minimal ${minLen} karakter.`
        )
        .max(
          options.max,
          options.maxMessage ??
            `Input teks tidak boleh melebihi ${options.max} karakter.`
        )
    );
}

export const pinOrPasswordSchema = z
  .string()
  .min(6, "PIN / Password minimal 6 karakter atau digit.")
  .max(72, "PIN / Password maksimal 72 karakter.")
  .refine((val) => !/\s/.test(val), {
    message: "PIN / Password tidak boleh mengandung spasi.",
  });

export const proofStoragePathSchema = z
  .string()
  .trim()
  .min(3, "Path file bukti tidak valid.")
  .max(240, "Path file bukti terlalu panjang.")
  .refine((val) => !val.includes("..") && !val.includes("\\"), {
    message: "Path file bukti mengandung karakter terlarang.",
  })
  .refine((val) => /^[0-9a-f-]{36}\/[a-zA-Z0-9._-]+$/i.test(val), {
    message: "Format path file bukti tidak valid.",
  });

export function getFirstZodErrorMessage(
  error: z.ZodError,
  fallback = "Data input tidak valid."
): string {
  return error.issues[0]?.message || fallback;
}

