/**
 * Data awal. Aman dijalankan berulang kali.
 *   npm run db:seed
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const { db } = await import("../src/db");
  const { campuses, medsosTargets, scoringConfigs } = await import("../src/db/schema");

  await db()
    .insert(campuses)
    .values({ id: "ump", name: "Universitas Muhammadiyah Purwokerto" })
    .onDuplicateKeyUpdate({ set: { id: "ump" } });

  if ((await db().$count(scoringConfigs)) === 0) {
    await db().insert(scoringConfigs).values({ campus_id: "ump", period_name: "2026/2027" });
  }

  if ((await db().$count(medsosTargets)) === 0) {
    await db().insert(medsosTargets).values([
      {
        platform: "instagram",
        account_name: "KPwBI Purwokerto",
        account_handle: "@bank_indonesia_purwokerto",
        instruction: "Follow, like, dan berikan komentar positif pada unggahan resmi KPwBI Purwokerto bulan ini.",
      },
      {
        platform: "instagram",
        account_name: "GenBI Purwokerto",
        account_handle: "@genbipurwokerto",
        instruction: "Follow, like, komentar, dan repost story informasi kegiatan GenBI Purwokerto.",
      },
      {
        platform: "instagram",
        account_name: "GenBI Komisariat UMP",
        account_handle: "@genbi_ump",
        instruction: "Follow, like, dan komentar pada unggahan resmi GenBI Komisariat UMP.",
      },
      {
        platform: "youtube",
        account_name: "Bank Indonesia Purwokerto",
        account_handle: "Bank Indonesia Purwokerto",
        instruction: "Subscribe dan like konten edukasi terbaru dari KPwBI Purwokerto.",
      },
    ]);
  }

  console.log("Data awal siap.");
  await db().$client.promise().end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
