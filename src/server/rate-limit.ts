import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";
import { SafeAppError } from "@/lib/security-helpers";

/** Mencatat satu percobaan; melempar error bila melebihi `max` dalam jendela waktu. */
export async function consumeRateLimit(key: string, max: number, windowSeconds: number) {
  const bucket = key.slice(0, 190);
  const nowDb = new Date().toISOString().slice(0, 23).replace("T", " ");
  const resetDb = new Date(Date.now() + windowSeconds * 1000).toISOString().slice(0, 23).replace("T", " ");

  // Satu pernyataan agar percobaan serentak tetap terhitung. Urutan SET penting: hits dihitung dulu.
  await db().execute(sql`
    INSERT INTO rate_limits (bucket_key, hits, reset_at) VALUES (${bucket}, 1, ${resetDb})
    ON DUPLICATE KEY UPDATE
      hits = IF(reset_at <= ${nowDb}, 1, hits + 1),
      reset_at = IF(reset_at <= ${nowDb}, ${resetDb}, reset_at)
  `);

  const [row] = await db().select().from(rateLimits).where(eq(rateLimits.bucket_key, bucket)).limit(1);
  if (row && row.hits > max) {
    throw new SafeAppError("Terlalu banyak percobaan. Silakan coba lagi beberapa menit lagi.");
  }
}

export async function clearRateLimit(key: string) {
  await db().delete(rateLimits).where(eq(rateLimits.bucket_key, key.slice(0, 190)));
}
