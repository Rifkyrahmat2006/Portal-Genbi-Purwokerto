/**
 * Data awal. Aman dijalankan berulang kali.
 *   npm run db:seed
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { db } = await import("../src/db");
  const { seedBaseline } = await import("../src/server/seed");

  await seedBaseline();

  console.log("Data awal siap.");
  await db().$client.promise().end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
