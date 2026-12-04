import { headers } from "next/headers";
import type { ActionResult } from "@/lib/action-result";
import { SafeAppError } from "@/lib/security-helpers";
import type { Actor } from "./guard";
import { getActor } from "./session";

export function ipFrom(source: Headers) {
  // Entri terakhir ditambahkan oleh proxy hosting; entri awal bisa dipalsukan klien
  return source.get("x-forwarded-for")?.split(",").pop()?.trim() || source.get("x-real-ip") || "lokal";
}

export const clientIp = async () => ipFrom(await headers());

export async function runPublic<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof SafeAppError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Terjadi kesalahan pada server. Silakan coba lagi." };
  }
}

export function runAction<T>(work: (actor: Actor) => Promise<T>) {
  return runPublic(async () => {
    const actor = await getActor();
    if (!actor) throw new SafeAppError("Sesi login Anda telah berakhir. Silakan masuk kembali.");
    return work(actor);
  });
}
