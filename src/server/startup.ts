// Dijalankan sekali saat server menyala. Hosting tidak menyediakan shell untuk migrasi manual.
import path from "node:path";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { seedBaseline } from "./seed";

const LOCK = "genbi_startup";

/**
 * Mengaktifkan Super Admin pertama dari variabel SUPER_ADMIN_NIM.
 * Tidak berbuat apa pun bila sudah ada Super Admin atau NIM belum terdaftar.
 */
export async function bootstrapSuperAdmin(nim = process.env.SUPER_ADMIN_NIM?.trim()) {
  if (!nim) return false;
  if ((await db().$count(profiles, eq(profiles.role, "super_admin"))) > 0) return false;

  const [member] = await db().select({ id: profiles.id }).from(profiles).where(eq(profiles.nim, nim)).limit(1);
  if (!member) return false;

  await db()
    .update(profiles)
    .set({ role: "super_admin", status: "active", campus_id: null, approved_at: new Date().toISOString() })
    .where(eq(profiles.id, member.id));
  return true;
}

export async function prepareDatabase() {
  // Kunci mencegah dua proses server menjalankan migrasi bersamaan
  const connection = await db().$client.promise().getConnection();
  try {
    const [rows] = await connection.query("SELECT GET_LOCK(?, 60) AS locked", [LOCK]);
    if ((rows as { locked: number }[])[0]?.locked !== 1) {
      throw new Error("Tidak bisa mengunci database untuk migrasi.");
    }
    try {
      await migrate(db(), { migrationsFolder: path.join(process.cwd(), "drizzle") });
      await seedBaseline();
      if (await bootstrapSuperAdmin()) console.log("Super Admin pertama diaktifkan.");
    } finally {
      await connection.query("SELECT RELEASE_LOCK(?)", [LOCK]);
    }
  } finally {
    connection.release();
  }
}
