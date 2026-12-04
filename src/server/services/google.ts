import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { googleAccounts, profiles } from "@/db/schema";
import type { GoogleNotice } from "@/lib/google-notices";
import { isDuplicateError } from "../db-errors";
import type { Actor } from "../guard";

/** Kegagalan yang boleh diberitahukan ke pengguna lewat kode di URL. */
export class GoogleAuthError extends Error {
  constructor(readonly code: GoogleNotice) {
    super(code);
  }
}

const claimsSchema = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  exp: z.number(),
  nonce: z.string(),
  sub: z.string().min(1).max(64),
  email: z.string().max(190),
  email_verified: z.union([z.boolean(), z.literal("true"), z.literal("false")]),
  picture: z.string().max(1000).optional().catch(undefined),
});

export interface GoogleIdentity {
  subject: string;
  email: string;
  picture?: string;
}

export function verifyClaims(
  claims: unknown,
  expected: { clientId: string; nonce: string; now?: number }
): GoogleIdentity {
  const parsed = claimsSchema.safeParse(claims);
  if (!parsed.success) throw new GoogleAuthError("gagal");
  const data = parsed.data;
  const now = expected.now ?? Date.now();
  if (data.aud !== expected.clientId || data.nonce !== expected.nonce || data.exp * 1000 <= now) {
    throw new GoogleAuthError("gagal");
  }
  if (data.email_verified !== true && data.email_verified !== "true") {
    throw new GoogleAuthError("belum-terverifikasi");
  }
  return {
    subject: data.sub,
    email: data.email.trim().toLowerCase(),
    ...(data.picture ? { picture: data.picture } : {}),
  };
}

export async function getGoogleLink(userId: string) {
  const [row] = await db().select().from(googleAccounts).where(eq(googleAccounts.user_id, userId)).limit(1);
  return row ?? null;
}

/** Menautkan akun Google ke akun yang sedang masuk; emailnya harus sama dengan email kampus. */
export async function linkGoogle(actor: Actor, identity: GoogleIdentity) {
  if (actor.status !== "active") throw new GoogleAuthError("tidak-aktif");
  const [profile] = await db()
    .select({ campus_email: profiles.campus_email })
    .from(profiles)
    .where(eq(profiles.id, actor.id))
    .limit(1);
  if (!profile?.campus_email || profile.campus_email !== identity.email) {
    throw new GoogleAuthError("email-beda");
  }

  const values = { subject: identity.subject, email: identity.email, linked_at: new Date().toISOString() };
  try {
    await db().transaction(async (tx) => {
      await tx.delete(googleAccounts).where(eq(googleAccounts.user_id, actor.id));
      await tx.insert(googleAccounts).values({ user_id: actor.id, ...values });
    });
  } catch (error) {
    if (isDuplicateError(error)) throw new GoogleAuthError("sudah-dipakai");
    throw error;
  }
}

export async function unlinkGoogle(actor: Actor) {
  await db().delete(googleAccounts).where(eq(googleAccounts.user_id, actor.id));
}

/** Login hanya untuk akun Google yang sudah ditautkan; email saja tidak cukup. */
export async function findGoogleLogin(identity: GoogleIdentity) {
  const [row] = await db()
    .select({ userId: profiles.id, status: profiles.status })
    .from(googleAccounts)
    .innerJoin(profiles, eq(profiles.id, googleAccounts.user_id))
    .where(eq(googleAccounts.subject, identity.subject))
    .limit(1);
  if (!row) throw new GoogleAuthError("belum-tertaut");
  return row;
}
