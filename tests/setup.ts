// Menyiapkan database uji terpisah (genbi_test). Tidak menyentuh database pengembangan.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";

loadEnvConfig(process.cwd());
process.env.DB_NAME = "genbi_test";
process.env.UPLOAD_DIR = mkdtempSync(path.join(tmpdir(), "genbi-uji-"));

export async function resetDatabase() {
  const { db } = await import("../src/db");
  const [tables] = (await db().execute(sql`SHOW TABLES`)) as unknown as [Record<string, string>[]];
  await db().transaction(async (tx) => {
    await tx.execute(sql`SET FOREIGN_KEY_CHECKS = 0`);
    for (const row of tables) await tx.execute(sql.raw(`DROP TABLE IF EXISTS \`${Object.values(row)[0]}\``));
    await tx.execute(sql`SET FOREIGN_KEY_CHECKS = 1`);
  });
  await migrate(db(), { migrationsFolder: "drizzle" });
}
