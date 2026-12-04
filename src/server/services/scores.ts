import { and, count, eq, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  achievements,
  attendances,
  events,
  medsosReports,
  pollVotes,
  polls,
  profiles,
  scoringConfigs,
} from "@/db/schema";
import type { MemberScore, Tables } from "@/types/database";
import { computeScores } from "../score-formula";

/** Konfigurasi aktif satu kampus; akun pusat (tanpa kampus) memakai konfigurasi UMP sebagai tampilan. */
export async function getActiveScoringConfig(campusId: string | null): Promise<Tables<"scoring_configs"> | null> {
  const [row] = await db()
    .select()
    .from(scoringConfigs)
    .where(and(eq(scoringConfigs.is_active, true), eq(scoringConfigs.campus_id, campusId ?? "ump")))
    .limit(1);
  return row ?? null;
}

async function countByUser(
  table: typeof attendances | typeof medsosReports | typeof achievements | typeof pollVotes,
  where?: ReturnType<typeof and>
) {
  const rows = await db()
    .select({ user_id: table.user_id, total: count() })
    .from(table)
    .where(where)
    .groupBy(table.user_id);
  return new Map(rows.map((row) => [row.user_id, row.total]));
}

/**
 * Skor anggota aktif satu kampus (atau semua), urut dari tertinggi. Hanya data agregat.
 * Kegiatan wajib dan polling yang dihitung adalah milik kampus anggota ditambah gabungan.
 * Pemanggil wajib sudah memeriksa bahwa pengguna berhak melihatnya.
 */
export async function getMemberScores(campusId?: string | null): Promise<MemberScore[]> {
  const approvedMedsos = (type: "wajib" | "pribadi") =>
    and(eq(medsosReports.report_type, type), eq(medsosReports.verification_status, "approved"));
  const perCampus = async (table: typeof events | typeof polls, where?: SQL) =>
    db().select({ campus_id: table.campus_id, total: count() }).from(table).where(where).groupBy(table.campus_id);

  const [configs, members, hadir, wajib, pribadi, prestasi, votes, eventTotals, pollTotals] = await Promise.all([
    db().select().from(scoringConfigs).where(eq(scoringConfigs.is_active, true)),
    db()
      .select({
        campus_id: profiles.campus_id,
        user_id: profiles.id,
        nim: profiles.nim,
        full_name: profiles.full_name,
        faculty_name: profiles.faculty_name,
        prodi_name: profiles.prodi_name,
        division: profiles.division,
        avatar_url: profiles.avatar_url,
      })
      .from(profiles)
      .where(and(eq(profiles.status, "active"), campusId ? eq(profiles.campus_id, campusId) : undefined)),
    countByUser(attendances, and(eq(attendances.status, "hadir"), eq(attendances.verification_status, "approved"))),
    countByUser(medsosReports, approvedMedsos("wajib")),
    countByUser(medsosReports, approvedMedsos("pribadi")),
    countByUser(achievements, eq(achievements.verification_status, "approved")),
    countByUser(pollVotes),
    perCampus(events, eq(events.is_mandatory, true)),
    perCampus(polls),
  ]);

  const totalFor = (rows: { campus_id: string | null; total: number }[], campus: string) =>
    rows.filter((r) => r.campus_id === null || r.campus_id === campus).reduce((sum, r) => sum + r.total, 0);

  return members
    .flatMap((member) => {
      // Akun pusat tidak dinilai
      const config = configs.find((c) => c.campus_id === member.campus_id);
      if (!member.campus_id || !config) return [];
      const counts = {
        hadir_count: hadir.get(member.user_id) ?? 0,
        medsos_wajib_count: wajib.get(member.user_id) ?? 0,
        medsos_pribadi_count: pribadi.get(member.user_id) ?? 0,
        achievement_count: prestasi.get(member.user_id) ?? 0,
        poll_vote_count: votes.get(member.user_id) ?? 0,
      };
      const totals = {
        mandatoryEvents: totalFor(eventTotals, member.campus_id),
        polls: totalFor(pollTotals, member.campus_id),
      };
      return [{ ...member, ...counts, ...computeScores(counts, config, totals) }];
    })
    .sort((a, b) => b.total_score - a.total_score || a.full_name.localeCompare(b.full_name, "id"));
}
