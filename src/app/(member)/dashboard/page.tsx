import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BadgeCheck, GraduationCap, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import {
  ScoreOverviewCard,
  type ScoringConfigSummary,
} from "@/components/dashboard/ScoreOverviewCard";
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
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(now);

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
      <div className="h-28 animate-pulse rounded-2xl bg-slate-200/80" />
      <div className="h-60 animate-pulse rounded-2xl bg-slate-200/70" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    </div>
  );
}

async function DashboardContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, nim, full_name, faculty_name, prodi_name, degree, division, batch_year, status"
    )
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    profile.status === "pending" ||
    profile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  const {
    nowIso,
    periodMonth,
    periodMonthLabel,
    startOfTodayWib,
    endOfTodayWib,
  } = getJakartaDateContext();

  const [
    scoreRes,
    configRes,
    eventsRes,
    specificTargetsRes,
    attendancesRes,
    medsosTargetsRes,
    medsosReportsRes,
    announcementsRes,
    pollsRes,
  ] = await Promise.all([
    supabase
      .from("v_member_scores")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("scoring_configs")
      .select(
        "period_name, weight_attendance, weight_medsos, weight_achievement, weight_participation, target_medsos_reports"
      )
      .eq("is_active", true)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("events")
      .select(
        "id, title, category, location, start_time, end_time, target_type, target_divisions, is_mandatory"
      )
      .gte("end_time", startOfTodayWib)
      .order("start_time", { ascending: true })
      .limit(20),
    supabase.from("event_targets").select("event_id").eq("user_id", user.id),
    supabase
      .from("attendances")
      .select("event_id, status, verification_status")
      .eq("user_id", user.id),
    supabase
      .from("medsos_targets")
      .select("id")
      .eq("is_active", true),
    supabase
      .from("medsos_reports")
      .select("id, target_id, verification_status")
      .eq("user_id", user.id)
      .eq("period_month", periodMonth)
      .eq("report_type", "wajib"),
    supabase
      .from("announcements")
      .select(
        "id, title, content, target_type, target_divisions, is_pinned, attachment_url, created_at"
      )
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("polls")
      .select(
        "id, title, description, is_anonymous, closes_at, target_type, target_divisions"
      )
      .eq("is_active", true)
      .or(`closes_at.is.null,closes_at.gt.${nowIso}`)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const scoringConfig: ScoringConfigSummary =
    configRes.data ?? DEFAULT_SCORING_CONFIG;

  const specificEventIds = new Set(
    (specificTargetsRes.data ?? []).map((item) => item.event_id)
  );
  const attendanceByEventId = new Map(
    (attendancesRes.data ?? []).map((att) => [att.event_id, att])
  );

  const targetedEvents = (eventsRes.data ?? []).filter((ev) => {
    if (ev.target_type === "specific") {
      return specificEventIds.has(ev.id);
    }
    return matchesAudience(
      ev.target_type,
      ev.target_divisions,
      profile.division
    );
  });

  // Kegiatan hari ini (WIB) yang belum memiliki catatan absensi
  const todayUnattendedEvents: TodayUnattendedEvent[] = targetedEvents
    .filter((ev) => {
      const overlapsToday =
        ev.start_time <= endOfTodayWib && ev.end_time >= startOfTodayWib;
      return overlapsToday && !attendanceByEventId.has(ev.id);
    })
    .map((ev) => ({
      id: ev.id,
      title: ev.title,
      location: ev.location,
      start_time: ev.start_time,
      end_time: ev.end_time,
    }));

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
  const activeTargetIds = new Set(
    (medsosTargetsRes.data ?? []).map((t) => t.id)
  );
  const reportsThisMonth = medsosReportsRes.data ?? [];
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
  const rejectedCount = reportsThisMonth.filter(
    (r) => r.verification_status === "rejected"
  ).length;

  const medsosStatus = {
    periodMonthLabel,
    totalTargets: activeTargetIds.size,
    submittedCount: completedTargetIds.size,
    rejectedCount,
  };

  // Pengumuman sesuai divisi anggota
  const visibleAnnouncements = (announcementsRes.data ?? [])
    .filter((ann) =>
      matchesAudience(ann.target_type, ann.target_divisions, profile.division)
    )
    .slice(0, 6);

  // Polling aktif + opsi + suara
  const visiblePolls = (pollsRes.data ?? []).filter((poll) =>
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
    const [optionsRes, votesRes] = await Promise.all([
      supabase
        .from("poll_options")
        .select("id, poll_id, option_text, sort_order")
        .in("poll_id", visiblePollIds)
        .order("sort_order", { ascending: true }),
      supabase
        .from("poll_votes")
        .select("id, poll_id, option_id, user_id")
        .in("poll_id", visiblePollIds),
    ]);

    const optionsList = optionsRes.data ?? [];
    initialVotes = votesRes.data ?? [];

    activePollsData = visiblePolls.map((poll) => ({
      ...poll,
      options: optionsList.filter((opt) => opt.poll_id === poll.id),
    }));
  }

  return (
    <div className="space-y-5">
      {/* Header Profil Ringkas */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <BadgeCheck className="h-3.5 w-3.5" />
              <span>
                {profile.status === "active"
                  ? "Anggota Aktif GenBI UMP"
                  : "Alumni / Nonaktif"}
              </span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
              Halo, {profile.full_name}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 sm:text-sm">
              <span className="font-mono font-medium text-slate-800">
                NIM {profile.nim}
              </span>
              <span className="inline-flex items-center gap-1">
                <GraduationCap className="h-4 w-4 text-genbi-blue" />
                {profile.degree} - {profile.prodi_name}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-4 w-4 text-genbi-gold" />
                Divisi {profile.division} · Angkatan {profile.batch_year}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Banner Instal Aplikasi PWA */}
      <PwaInstallPrompt />

      {/* Kartu Skor Keaktifan */}
      <ScoreOverviewCard
        userId={user.id}
        initialScore={scoreRes.data ?? null}
        config={scoringConfig}
      />

      {/* Tugas Prioritas */}
      <PriorityTasksCard
        todayEvents={todayUnattendedEvents}
        medsosStatus={medsosStatus}
      />

      {/* Grid Papan Pengumuman & Polling Aktif */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AnnouncementsCard announcements={visibleAnnouncements} />
        <ActivePollsCard
          userId={user.id}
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

