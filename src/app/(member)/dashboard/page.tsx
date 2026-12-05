import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { and, asc, desc, eq, gt, gte, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { announcements, attendances, eventTargets, events, medsosReports, medsosTargets, pollOptions, polls, profiles } from "@/db/schema";
import { getActiveScoringConfig, getMemberScores } from "@/server/services/scores";
import { listPollVotes } from "@/server/services/member";
import { visibleTo } from "@/server/scope";
import { requireMember } from "@/server/session";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import { PushToggle } from "@/components/notifications/PushToggle";
import { HeroDashboardCard } from "@/components/dashboard/HeroDashboardCard";
import type { ScoringConfigSummary } from "@/components/dashboard/ScoreOverviewCard";
import {
  PriorityTasksCard,
  type TodayUnattendedEvent,
} from "@/components/dashboard/PriorityTasksCard";
import { AnnouncementsCard } from "@/components/dashboard/AnnouncementsCard";
import {
  ActivePollsCard,
  type ActivePollData,
} from "@/components/dashboard/ActivePollsCard";
import {
  UpcomingEventsCard,
  type UpcomingEventItem,
} from "@/components/dashboard/UpcomingEventsCard";

export const metadata: Metadata = {
  title: "Dashboard Anggota",
};

const DEFAULT_SCORING_CONFIG: ScoringConfigSummary = {
  period_name: "2026/2027",
  weight_attendance: 0.4,
  weight_medsos: 0.3,
  weight_achievement: 0.2,
  weight_participation: 0.1,
  target_medsos_reports: 12,
};

function getJakartaDateContext(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";

  const periodMonth = `${year}-${month}`;
  const todayDate = `${year}-${month}-${day}`;

  const periodMonthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  })
    .format(now)
    .toUpperCase();

  return {
    nowIso: now.toISOString(),
    periodMonth,
    periodMonthLabel,
    startOfTodayWib: `${todayDate}T00:00:00+07:00`,
    endOfTodayWib: `${todayDate}T23:59:59.999+07:00`,
  };
}

function matchesAudience(
  targetType: string,
  targetDivisions: string[] | null,
  userDivision: string
) {
  if (targetType === "all") return true;
  if (targetType === "division") {
    return (targetDivisions ?? []).includes(userDivision);
  }
  return false;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-48 animate-pulse rounded-2xl bg-slate-200/80" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="h-60 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-60 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    </div>
  );
}

async function DashboardContent() {
  await connection();
  const actor = await requireMember();
  const [profile] = await db().select().from(profiles).where(eq(profiles.id, actor.id)).limit(1);
  const isActive = actor.status === "active";

  const {
    nowIso,
    periodMonth,
    periodMonthLabel,
    startOfTodayWib,
    endOfTodayWib,
  } = getJakartaDateContext();
  const todayEndMs = Date.parse(endOfTodayWib);

  // Data bersama (kegiatan, pengumuman, polling) hanya untuk akun aktif
  const [
    allScores,
    activeConfig,
    eventRows,
    specificTargets,
    attendanceRows,
    targetRows,
    reportRows,
    announcementRows,
    pollRows,
  ] = await Promise.all([
    isActive ? getMemberScores(actor.campus_id) : [],
    getActiveScoringConfig(actor.campus_id),
    isActive
      ? db()
          .select()
          .from(events)
          .where(and(gte(events.end_time, startOfTodayWib), visibleTo(events.campus_id, actor)))
          .orderBy(asc(events.start_time))
          .limit(20)
      : [],
    db().select().from(eventTargets).where(eq(eventTargets.user_id, actor.id)),
    db().select().from(attendances).where(eq(attendances.user_id, actor.id)),
    isActive
      ? db()
          .select()
          .from(medsosTargets)
          .where(and(eq(medsosTargets.is_active, true), visibleTo(medsosTargets.campus_id, actor)))
      : [],
    db()
      .select()
      .from(medsosReports)
      .where(
        and(
          eq(medsosReports.user_id, actor.id),
          eq(medsosReports.period_month, periodMonth),
          eq(medsosReports.report_type, "wajib")
        )
      ),
    isActive
      ? db()
          .select()
          .from(announcements)
          .where(
            and(
              or(isNull(announcements.expires_at), gt(announcements.expires_at, nowIso)),
              visibleTo(announcements.campus_id, actor)
            )
          )
          .orderBy(desc(announcements.is_pinned), desc(announcements.created_at))
          .limit(15)
      : [],
    isActive
      ? db()
          .select()
          .from(polls)
          .where(
            and(
              eq(polls.is_active, true),
              or(isNull(polls.closes_at), gt(polls.closes_at, nowIso)),
              visibleTo(polls.campus_id, actor)
            )
          )
          .orderBy(desc(polls.created_at))
          .limit(10)
      : [],
  ]);

  const rankIndex = allScores.findIndex((s) => s.user_id === actor.id);
  const myScore = rankIndex >= 0 ? allScores[rankIndex] : null;
  const rankPosition = rankIndex >= 0 ? rankIndex + 1 : null;

  const scoringConfig: ScoringConfigSummary =
    activeConfig ?? DEFAULT_SCORING_CONFIG;

  const specificEventIds = new Set(
    specificTargets.map((item) => item.event_id)
  );
  const attendanceByEventId = new Map(
    attendanceRows.map((att) => [att.event_id, att])
  );

  const targetedEvents = eventRows.filter((ev) => {
    if (ev.target_type === "specific") {
      return specificEventIds.has(ev.id);
    }
    return matchesAudience(
      ev.target_type,
      ev.target_divisions,
      profile.division
    );
  });

  // Kegiatan hari ini (WIB) yang belum diabsen dan belum berakhir; yang sedang dibuka lebih dulu
  const todayUnattendedEvents: TodayUnattendedEvent[] = targetedEvents
    .filter(
      (ev) =>
        Date.parse(ev.start_time) <= todayEndMs && ev.end_time >= nowIso && !attendanceByEventId.has(ev.id)
    )
    .map((ev) => ({
      id: ev.id,
      title: ev.title,
      location: ev.location,
      start_time: ev.start_time,
      end_time: ev.end_time,
      is_open: ev.start_time <= nowIso,
    }))
    .sort((a, b) => Number(b.is_open) - Number(a.is_open));

  // Agenda terdekat yang belum berakhir sekarang
  const upcomingEvents: UpcomingEventItem[] = targetedEvents
    .filter((ev) => ev.end_time >= nowIso)
    .slice(0, 5)
    .map((ev) => {
      const att = attendanceByEventId.get(ev.id);
      return {
        id: ev.id,
        title: ev.title,
        category: ev.category,
        location: ev.location,
        start_time: ev.start_time,
        end_time: ev.end_time,
        is_mandatory: ev.is_mandatory,
        attendance: att
          ? {
              status: att.status,
              verification_status: att.verification_status,
            }
          : null,
      };
    });

  // Status laporan medsos wajib bulan berjalan
  const activeTargets = targetRows;
  const activeTargetIds = new Set(activeTargets.map((t) => t.id));
  const reportsThisMonth = reportRows;
  const completedTargetIds = new Set(
    reportsThisMonth
      .filter(
        (r) =>
          r.verification_status !== "rejected" &&
          r.target_id &&
          activeTargetIds.has(r.target_id)
      )
      .map((r) => r.target_id as string)
  );
  const missingAccountNames = activeTargets
    .filter((t) => !completedTargetIds.has(t.id))
    .map((t) => t.account_name);
  const rejectedCount = reportsThisMonth.filter(
    (r) => r.verification_status === "rejected"
  ).length;

  const medsosStatus = {
    periodMonthLabel,
    totalTargets: activeTargetIds.size,
    submittedCount: completedTargetIds.size,
    rejectedCount,
    missingAccountNames,
  };

  // Pengumuman sesuai divisi anggota
  const visibleAnnouncements = announcementRows
    .filter((ann) =>
      matchesAudience(ann.target_type, ann.target_divisions, profile.division)
    )
    .slice(0, 6);

  // Polling aktif + opsi + suara
  const visiblePolls = pollRows.filter((poll) =>
    matchesAudience(poll.target_type, poll.target_divisions, profile.division)
  );

  let activePollsData: ActivePollData[] = [];
  let initialVotes: {
    id: string;
    poll_id: string;
    option_id: string;
    user_id: string;
  }[] = [];

  if (visiblePolls.length > 0) {
    const visiblePollIds = visiblePolls.map((p) => p.id);
    const [optionsList, votes] = await Promise.all([
      db()
        .select()
        .from(pollOptions)
        .where(inArray(pollOptions.poll_id, visiblePollIds))
        .orderBy(asc(pollOptions.sort_order)),
      listPollVotes(actor, visiblePollIds),
    ]);
    initialVotes = votes;

    activePollsData = visiblePolls.map((poll) => ({
      ...poll,
      options: optionsList.filter((opt) => opt.poll_id === poll.id),
    }));
  }

  return (
    <div className="space-y-5">
      {/* Banner Instal PWA Khusus Mobile (Desktop sudah tersedia di sidebar) */}
      <div className="md:hidden">
        <PwaInstallPrompt />
      </div>

      <PushToggle promptOnly />

      {/* Hero Sambutan + Skor Keaktifan Terpadu */}
      <HeroDashboardCard
        key={profile.id}
        profile={{
          id: profile.id,
          nim: profile.nim,
          full_name: profile.full_name,
          degree: profile.degree,
          prodi_name: profile.prodi_name,
          division: profile.division,
        }}
        initialScore={myScore}
        rankPosition={rankPosition}
        config={scoringConfig}
      />

      {/* Baris Tugas Prioritas (2 Kolom) */}
      <PriorityTasksCard
        todayEvents={todayUnattendedEvents}
        medsosStatus={medsosStatus}
      />

      {/* Grid Papan Pengumuman & Polling Aktif (2 Kolom) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AnnouncementsCard announcements={visibleAnnouncements} />
        <ActivePollsCard
          key={actor.id}
          userId={actor.id}
          polls={activePollsData}
          initialVotes={initialVotes}
        />
      </div>

      {/* Agenda Kegiatan Terdekat */}
      <UpcomingEventsCard events={upcomingEvents} />
    </div>
  );
}

export default function MemberDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
