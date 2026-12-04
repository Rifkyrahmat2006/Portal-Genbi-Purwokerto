import { NextResponse } from "next/server";
import { SafeAppError } from "@/lib/security-helpers";
import { ForbiddenError, type Actor } from "./guard";
import { HttpError } from "./services/attendance";
import { getActor } from "./session";

/** Menolak kiriman dari situs lain, termasuk subdomain tetangga yang masih dianggap "same-site". */
function isSameOrigin(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin" || fetchSite === "none";
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export const jsonError = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Pembungkus route handler: wajib login, asal yang sama, dan error yang aman. */
export async function withActor(
  request: Request,
  work: (actor: Actor) => Promise<Response>
): Promise<Response> {
  try {
    if (request.method !== "GET" && !isSameOrigin(request)) return jsonError("Permintaan ditolak.", 403);
    const actor = await getActor();
    if (!actor) return jsonError("Sesi login Anda telah berakhir. Silakan masuk kembali.", 401);
    return await work(actor);
  } catch (error) {
    if (error instanceof HttpError) return jsonError(error.message, error.status);
    if (error instanceof ForbiddenError) return jsonError(error.message, 403);
    if (error instanceof SafeAppError) return jsonError(error.message, 400);
    console.error(error);
    return jsonError("Terjadi kesalahan pada server. Silakan coba lagi.", 500);
  }
}
