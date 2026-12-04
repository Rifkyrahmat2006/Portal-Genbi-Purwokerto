/**
 * Mengaktifkan akun yang sudah terdaftar sebagai Super Admin.
 *   npm run admin:super -- <NIM>
 */
import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";

loadEnvConfig(process.cwd());

async function main() {
  const nim = process.argv[2];
  if (!nim) throw new Error("Pakai: npm run admin:super -- <NIM>");

  const { db } = await import("../src/db");
  const { profiles } = await import("../src/db/schema");

  const [member] = await db().select().from(profiles).where(eq(profiles.nim, nim)).limit(1);
  if (!member) throw new Error(`NIM ${nim} belum terdaftar. Daftar dulu lewat halaman registrasi.`);

  await db()
    .update(profiles)
    .set({ role: "super_admin", status: "active", campus_id: null, approved_at: new Date().toISOString() })
    .where(eq(profiles.id, member.id));

  console.log(`${member.full_name} (${nim}) sekarang Super Admin pusat.`);
  await db().$client.promise().end();
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
