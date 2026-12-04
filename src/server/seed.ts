import { and, eq, isNull } from "drizzle-orm";
import { UINSAIZU_PROGRAMS } from "@/data/uinsaizu-prodi";
import { UNSOED_PROGRAMS } from "@/data/unsoed-prodi";
import umpData from "@/data/ump-fakultas-prodi.json";
import { db } from "@/db";
import {
  announcements,
  campuses,
  dataMigrations,
  divisions,
  events,
  faculties,
  medsosTargets,
  polls,
  profiles,
  scoringConfigs,
  studyPrograms,
} from "@/db/schema";
import { parseBulkPrograms } from "@/lib/bulk-programs";
import { CAMPUSES, type CampusId } from "@/lib/campuses";
import { isDuplicateError } from "./db-errors";

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

/** Menjalankan `work` sekali saja sepanjang umur database, agar perubahan manual tidak tertimpa. */
async function once(name: string, work: (tx: Tx) => Promise<void>) {
  try {
    await db().transaction(async (tx) => {
      await tx.insert(dataMigrations).values({ name });
      await work(tx);
    });
  } catch (error) {
    if (!isDuplicateError(error)) throw error;
    // Sudah pernah dijalankan; error duplikat lain dari `work` tidak boleh ikut tertelan
    const [done] = await db().select().from(dataMigrations).where(eq(dataMigrations.name, name)).limit(1);
    if (!done) throw error;
  }
}

/** Menambahkan prodi awal sebuah kampus; yang sudah diketik manual dipertahankan. */
async function addPrograms(tx: Tx, campusId: CampusId, source: string) {
  const prefix = campusId.toUpperCase();
  const existing = await tx.select().from(faculties).where(eq(faculties.campus_id, campusId));
  const facultyIds = new Map(existing.map((f) => [f.name.toLowerCase(), f.id]));

  for (const [index, row] of parseBulkPrograms(source).rows.entries()) {
    let facultyId = facultyIds.get(row.faculty.toLowerCase());
    if (!facultyId) {
      facultyId = crypto.randomUUID();
      await tx
        .insert(faculties)
        .values({ id: facultyId, campus_id: campusId, code: `${prefix}-F${index}`, name: row.faculty });
      facultyIds.set(row.faculty.toLowerCase(), facultyId);
    }
    await tx
      .insert(studyPrograms)
      .values({ faculty_id: facultyId, code: `${prefix}-P${index}`, name: row.name, degree: row.degree })
      .onDuplicateKeyUpdate({ set: { faculty_id: facultyId } });
  }
}

const SHARED_TARGETS = [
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
    platform: "youtube",
    account_name: "Bank Indonesia Purwokerto",
    account_handle: "Bank Indonesia Purwokerto",
    instruction: "Subscribe dan like konten edukasi terbaru dari KPwBI Purwokerto.",
  },
] as const;

const UMP_TARGET = {
  campus_id: "ump",
  platform: "instagram",
  account_name: "GenBI Komisariat UMP",
  account_handle: "@genbi_ump",
  instruction: "Follow, like, dan komentar pada unggahan resmi GenBI Komisariat UMP.",
} as const;

/** Data awal wajib. Aman dijalankan berulang kali. */
export async function seedBaseline() {
  await once("multi-kampus-v1", async (tx) => {
    for (const campus of CAMPUSES) {
      const values = {
        name: campus.name,
        short_name: campus.shortName,
        latitude: campus.latitude,
        longitude: campus.longitude,
        email_domains: campus.id === "unsoed" ? ["mhs.unsoed.ac.id"] : [],
        leader_name: campus.id === "ump" ? "Nur Utami Maulida" : null,
      };
      await tx.insert(campuses).values({ id: campus.id, ...values }).onDuplicateKeyUpdate({ set: values });

      await tx.insert(divisions).values(
        umpData.divisi_genbi.map((division, index) => ({
          campus_id: campus.id,
          name: division.nama,
          sort_order: index,
        }))
      );
      const existingConfig = await tx
        .select({ id: scoringConfigs.id })
        .from(scoringConfigs)
        .where(eq(scoringConfigs.campus_id, campus.id))
        .limit(1);
      if (existingConfig.length === 0) {
        await tx.insert(scoringConfigs).values({ campus_id: campus.id, period_name: "2026/2027" });
      }
    }

    for (const faculty of umpData.fakultas) {
      const facultyId = crypto.randomUUID();
      await tx.insert(faculties).values({ id: facultyId, campus_id: "ump", code: faculty.kode, name: faculty.nama });
      await tx.insert(studyPrograms).values(
        faculty.program_studi.map((p) => ({ faculty_id: facultyId, code: p.kode, name: p.nama, degree: p.jenjang }))
      );
    }

    // Data tahap 1 milik UMP. Setelah ini, campus_id kosong berarti "gabungan".
    await tx.update(events).set({ campus_id: "ump" }).where(isNull(events.campus_id));
    await tx.update(announcements).set({ campus_id: "ump" }).where(isNull(announcements.campus_id));
    await tx.update(polls).set({ campus_id: "ump" }).where(isNull(polls.campus_id));

    const targetCount = await tx.select({ id: medsosTargets.id }).from(medsosTargets).limit(1);
    if (targetCount.length === 0) {
      await tx.insert(medsosTargets).values([...SHARED_TARGETS, UMP_TARGET]);
    } else {
      await tx
        .update(medsosTargets)
        .set({ campus_id: "ump" })
        .where(and(isNull(medsosTargets.campus_id), eq(medsosTargets.account_name, UMP_TARGET.account_name)));
    }

    // Super Admin dari tahap 1 menjadi akun pusat
    await tx.update(profiles).set({ campus_id: null }).where(eq(profiles.role, "super_admin"));
  });

  await once("prodi-unsoed-2026", (tx) => addPrograms(tx, "unsoed", UNSOED_PROGRAMS));
  await once("prodi-uinsaizu-2026", (tx) => addPrograms(tx, "uinsaizu", UINSAIZU_PROGRAMS));
}
