import { SafeAppError } from "@/lib/security-helpers";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Mengambil data hasil Server Action, atau melempar pesan errornya. */
export async function unwrap<T>(pending: Promise<ActionResult<T>>): Promise<T> {
  const result = await pending;
  if (!result.ok) throw new SafeAppError(result.error);
  return result.data;
}
