import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isAdmin, isSuperAdmin, type Actor } from "./guard";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSession,
  deleteSession,
  findActorByToken,
} from "./session-store";

export async function getSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** Hasilnya di-cache per request. */
export const getActor = cache(async (): Promise<Actor | null> => findActorByToken(await getSessionToken()));

export async function startSession(userId: string) {
  const token = await createSession(userId);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(token);
  store.delete(SESSION_COOKIE);
}

/** Untuk halaman: anggota yang sudah disetujui (aktif atau nonaktif). */
export async function requireMember(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.status === "pending" || actor.status === "rejected") redirect("/waiting-approval");
  return actor;
}

export async function requireAdminPage(): Promise<Actor> {
  const actor = await requireMember();
  if (!isAdmin(actor)) redirect("/dashboard");
  return actor;
}

export async function requireSuperAdminPage(): Promise<Actor> {
  const actor = await requireAdminPage();
  if (!isSuperAdmin(actor)) redirect("/admin");
  return actor;
}
