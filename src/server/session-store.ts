// Penyimpanan sesi tanpa ketergantungan pada next/headers, agar bisa dipakai proxy dan tes
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { profiles, sessions } from "@/db/schema";
import type { Actor } from "./guard";

export const SESSION_COOKIE = "genbi_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db().delete(sessions).where(lt(sessions.expires_at, new Date().toISOString()));
  await db().insert(sessions).values({
    token_hash: hashToken(token),
    user_id: userId,
    expires_at: new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000).toISOString(),
  });
  return token;
}

export async function findActorByToken(token: string | undefined): Promise<Actor | null> {
  if (!token) return null;
  const [row] = await db()
    .select({
      id: profiles.id,
      nim: profiles.nim,
      full_name: profiles.full_name,
      division: profiles.division,
      campus_id: profiles.campus_id,
      role: profiles.role,
      status: profiles.status,
    })
    .from(sessions)
    .innerJoin(profiles, eq(profiles.id, sessions.user_id))
    .where(and(eq(sessions.token_hash, hashToken(token)), gt(sessions.expires_at, new Date().toISOString())))
    .limit(1);
  return row ?? null;
}

export async function deleteSession(token: string) {
  await db().delete(sessions).where(eq(sessions.token_hash, hashToken(token)));
}

/** Mengakhiri semua sesi pengguna, kecuali sesi `keepToken` bila diberikan. */
export async function deleteUserSessions(userId: string, keepToken?: string) {
  await db()
    .delete(sessions)
    .where(
      keepToken
        ? and(eq(sessions.user_id, userId), ne(sessions.token_hash, hashToken(keepToken)))
        : eq(sessions.user_id, userId)
    );
}
