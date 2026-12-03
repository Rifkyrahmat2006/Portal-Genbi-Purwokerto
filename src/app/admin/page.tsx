import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowRight,
  CalendarCog,
  Camera,
  ClipboardCheck,
  Megaphone,
  UserCheck,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatPeriodMonthLabel,
  getWibPeriodMonth,
} from "@/lib/portal-helpers";

export const metadata: Metadata = {
  title: "Panel Admin",
};

function getWibMonthBoundsIso(periodMonth: string) {
  const [yearStr, monthStr] = periodMonth.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const paddedLastDay = String(lastDay).padStart(2, "0");

  return {
    startIso: `${periodMonth}-01T00:00:00+07:00`,
    endIso: `${periodMonth}-${paddedLastDay}T23:59:59.999+07:00`,
  };
}

async function AdminSummaryContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !myProfile ||
    myProfile.status === "pending" ||
    myProfile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  if (
    myProfile.status !== "active" ||
    (myProfile.role !== "admin" && myProfile.role !== "super_admin")
  ) {
    redirect("/dashboard");
  }

  const currentPeriodMonth = getWibPeriodMonth();
  const currentMonthLabel = formatPeriodMonthLabel(currentPeriodMonth);
  const { startIso, endIso } = getWibMonthBoundsIso(currentPeriodMonth);

  const [
    activeMembersRes,
    pendingMembersRes,
    monthEventsRes,
    pendingAttendanceRes,
    pendingMedsosRes,
    pendingAchievementsRes,
    pendingBusynessRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .gte("start_time", startIso)
      .lte("start_time", endIso),
    supabase
      .from("attendances")
      .select("id", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    supabase
      .from("medsos_reports")
      .select("id", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    supabase
      .from("achievements")
      .select("id", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    supabase
      .from("busyness_records")
      .select("id", { count: "exact", head: true })
      .eq("verification_status", "pending"),
  ]);

  const pendingAttendance = pendingAttendanceRes.count ?? 0;
  const pendingMedsos = pendingMedsosRes.count ?? 0;
  const pendingAchievements = pendingAchievementsRes.count ?? 0;
  const pendingBusyness = pendingBusynessRes.count ?? 0;
  const totalValidationQueue =
    pendingAttendance + pendingMedsos + pendingAchievements + pendingBusyness;

  const stats = [
    {
      label: "Total Anggota Aktif",
      value: activeMembersRes.count ?? 0,
      sublabel: "Akun mahasiswa terverifikasi",
      href: "/admin/anggota",
      icon: Users,
      accent: "text-genbi-blue bg-blue-50",
    },
    {
      label: "Pendaftar Pending",
      value: pendingMembersRes.count ?? 0,
      sublabel: "Menunggu aktivasi admin",
      href: "/admin/anggota",
      icon: UserCheck,
      accent: "text-amber-700 bg-amber-50",
    },
    {
      label: "Antrean Validasi",
      value: totalValidationQueue,
      sublabel: `${pendingAttendance} absen · ${pendingMedsos} medsos · ${pendingAchievements} prestasi · ${pendingBusyness} kesibukan`,
      href: "/admin/validasi",
      icon: ClipboardCheck,
      accent: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Kegiatan Bulan Ini",
      value: monthEventsRes.count ?? 0,
      sublabel: currentMonthLabel,
      href: "/admin/kegiatan",
      icon: CalendarCog,
      accent: "text-bi-navy bg-slate-100",
    },
  ];

  const quickActions = [
    {
      href: "/admin/anggota",
      title: "Validasi Anggota Baru",
      desc: "Setujui pendaftar mahasiswa UMP, cari anggota, dan atur peran.",
      icon: Users,
      badge:
        (pendingMembersRes.count ?? 0) > 0
          ? `${pendingMembersRes.count} pending`
          : null,
    },
    {
      href: "/admin/validasi",
      title: "Pusat Antrean Validasi",
      desc: "Pratinjau bukti surat izin, laporan medsos, sertifikat, dan kesibukan.",
      icon: ClipboardCheck,
      badge:
        totalValidationQueue > 0 ? `${totalValidationQueue} antrean` : null,
    },
    {
      href: "/admin/kegiatan",
      title: "Kegiatan & Radius GPS",
      desc: "Kelola agenda acara, koordinat lokasi selfie, dan ekspor Excel.",
      icon: Camera,
      badge: null,
    },
    {
      href: "/admin/interaksi",
      title: "Pengumuman & Polling",
      desc: "Buat pengumuman tersemat serta polling suara anggota GenBI UMP.",
      icon: Megaphone,
      badge: null,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-bi-navy">
            Ringkasan Pengurus GenBI UMP
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Pantau statistik keanggotaan, antrean verifikasi berkas, dan agenda
            kegiatan periode {currentMonthLabel}.
          </p>
        </div>
        <Link
          href="/admin/kegiatan"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-genbi-blue"
        >
          <Camera className="h-4 w-4 text-genbi-gold" />
          <span>Kelola Kegiatan &amp; Lokasi</span>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-genbi-blue/60"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  {item.label}
                </p>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-bi-navy">
                {item.value}
              </p>
              <p className="mt-1 truncate text-[11px] font-medium text-slate-500">
                {item.sublabel}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Quick Actions */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-bi-navy">
          Pintasan Manajemen Admin
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-genbi-blue/60 hover:bg-slate-50/40"
              >
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-bi-navy/10 text-bi-navy">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {action.title}
                      </h3>
                      {action.badge && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          {action.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {action.desc}
                    </p>
                  </div>
                </div>
                <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AdminSummaryContent />
    </Suspense>
  );
}
