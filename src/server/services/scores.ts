import { and, count, eq } from "drizzle-orm";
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

export async function getActiveScoringConfig(): Promise<Tables<"scoring_configs"> | null> {
  const [row] = await db().select().from(scoringConfigs).where(eq(scoringConfigs.is_active, true)).limit(1);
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
 * Skor seluruh anggota aktif, urut dari tertinggi. Hanya data agregat.
 * Pemanggil wajib sudah memeriksa bahwa pengguna berhak melihatnya.
 */
export async function getMemberScores(): Promise<MemberScore[]> {
  const config = await getActiveScoringConfig();
  if (!config) return [];

  const approvedMedsos = (type: "wajib" | "pribadi") =>
    and(eq(medsosReports.report_type, type), eq(medsosReports.verification_status, "approved"));

  const [members, hadir, wajib, pribadi, prestasi, votes, [eventTotal], [pollTotal]] = await Promise.all([
    db()
      .select({
        user_id: profiles.id,
        nim: profiles.nim,
        full_name: profiles.full_name,
        faculty_name: profiles.faculty_name,
        prodi_name: profiles.prodi_name,
        division: profiles.division,
        avatar_url: profiles.avatar_url,
      })
      .from(profiles)
      .where(eq(profiles.status, "active")),
    countByUser(attendances, and(eq(attendances.status, "hadir"), eq(attendances.verification_status, "approved"))),
    countByUser(medsosReports, approvedMedsos("wajib")),
    countByUser(medsosReports, approvedMedsos("pribadi")),
    countByUser(achievements, eq(achievements.verification_status, "approved")),
    countByUser(pollVotes),
    db().select({ total: count() }).from(events).where(eq(events.is_mandatory, true)),
    db().select({ total: count() }).from(polls),
  ]);

  const totals = { mandatoryEvents: eventTotal.total, polls: pollTotal.total };

  return members
    .map((member) => {
      const counts = {
        hadir_count: hadir.get(member.user_id) ?? 0,
        medsos_wajib_count: wajib.get(member.user_id) ?? 0,
        medsos_pribadi_count: pribadi.get(member.user_id) ?? 0,
        achievement_count: prestasi.get(member.user_id) ?? 0,
        poll_vote_count: votes.get(member.user_id) ?? 0,
      };
      return { ...member, ...counts, ...computeScores(counts, config, totals) };
    })
    .sort((a, b) => b.total_score - a.total_score || a.full_name.localeCompare(b.full_name, "id"));
}
