import { z } from "zod";
import { SafeAppError, toSafeHttpUrl } from "@/lib/security-helpers";
import { getFirstZodErrorMessage, sanitizedTextSchema } from "@/lib/validation-schemas";

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new SafeAppError(getFirstZodErrorMessage(result.error));
  return result.data;
}

export const text = (label: string, max: number) =>
  sanitizedTextSchema({
    max,
    minMessage: `${label} wajib diisi.`,
    maxMessage: `${label} maksimal ${max} karakter.`,
  });

export const optionalText = (max: number) =>
  z
    .string()
    .max(max, `Teks maksimal ${max} karakter.`)
    .nullish()
    .transform((value) => value?.trim() || null);

export const optionalUrl = z
  .string()
  .max(500, "URL terlalu panjang.")
  .nullish()
  .transform((value, ctx) => {
    if (!value?.trim()) return null;
    const safe = toSafeHttpUrl(value);
    if (!safe) {
      ctx.addIssue({ code: "custom", message: "URL harus diawali http:// atau https://." });
      return z.NEVER;
    }
    return safe;
  });

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid.");
export const isoTimestamp = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Format waktu tidak valid.");
export const divisions = z.array(z.string().max(100)).max(30).default([]);

export const campusEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Format email kampus tidak valid.").max(190, "Email terlalu panjang."));
