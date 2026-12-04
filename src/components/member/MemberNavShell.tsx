"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  CalendarCheck,
  Camera,
  LayoutGrid,
  LogOut,
  Share2,
  ShieldCheck,
  Trophy,
  User,
} from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { disablePush } from "@/lib/push-client";
import { logout } from "@/server/actions/auth";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import { getCampus } from "@/lib/campuses";
import type { AccountStatus, UserRole } from "@/types/database";

export interface MemberNavProfile {
  id: string;
  nim: string;
  full_name: string;
  prodi_name: string;
  degree: string;
  division: string;
  avatar_url: string | null;
  role: UserRole;
  status: AccountStatus;
  campus_id: string | null;
}

interface MemberNavShellProps {
  profile: MemberNavProfile;
  children: React.ReactNode;
}

const DESKTOP_NAV_ITEMS = [
  { href: "/dashboard", label: "Beranda", icon: LayoutGrid },
  { href: "/absensi", label: "Absensi", icon: CalendarCheck },
  { href: "/medsos", label: "Laporan Medsos", icon: Share2 },
  { href: "/tracking", label: "Prestasi & Kesibukan", icon: Award },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
] as const;

export function MemberNavShell({ profile, children }: MemberNavShellProps) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  const isAdmin =
    profile.status === "active" &&
    (profile.role === "admin" || profile.role === "super_admin");

  const initials = profile.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const campus = getCampus(profile.campus_id);
  const brandName = `GenBI ${campus?.shortName ?? "Purwokerto"}`;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await disablePush();
      await logout();
      window.location.replace("/login");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 md:flex">
      {/* Sidebar Desktop / Tablet (>= 768px) */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-200/80 md:bg-white">
        {/* Brand Header */}
        <div className="px-4 pt-5 pb-3">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex shrink-0 items-center gap-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/logo%20genbi.png"
                  alt="Logo GenBI"
                  className="h-full w-full object-contain"
                />
              </div>
              {campus && (
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={campus.logo} alt={`Logo ${campus.shortName}`} className="h-full w-full object-contain" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-bi-navy">
                {brandName}
              </p>
              <p className="truncate text-[11px] font-medium text-slate-500">
                KPwBI Purwokerto
              </p>
            </div>
          </Link>
        </div>

        {/* Navigation Links + Quick Selfie CTA */}
        <nav
          aria-label="Navigasi Utama"
          className="flex-1 space-y-1 overflow-y-auto px-3.5 py-3"
        >
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-bi-navy font-semibold text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-bi-navy"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {isAdmin && (
            <div className="pt-3">
              <Link
                href="/admin"
                className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-genbi-gold/50 bg-amber-50 px-3.5 py-2 text-xs font-bold text-bi-navy transition-colors hover:bg-amber-100"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-genbi-gold" />
                <span>Masuk Panel Admin</span>
              </Link>
            </div>
          )}
        </nav>

        {/* Bottom User Profile & PWA Install */}
        <div className="space-y-2.5 border-t border-slate-100 p-3.5">
          <NotificationBell
            label="Notifikasi"
            className="flex min-h-[40px] items-center gap-3 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          />
          <div
            className={`flex items-center justify-between gap-2 rounded-xl p-2.5 transition-colors ${
              pathname.startsWith("/profil")
                ? "bg-blue-50 ring-1 ring-bi-navy/25"
                : "bg-slate-50/90 hover:bg-slate-100/80"
            }`}
          >
            <Link
              href="/profil"
              title="Buka Profil & Rapor Evaluasi"
              className="flex min-w-0 flex-1 items-center gap-2.5"
            >
              {profile.avatar_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bi-navy text-xs font-bold text-white">
                  {initials || "GB"}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900">
                  {profile.full_name}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {profile.degree} - {profile.prodi_name}
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              title="Keluar dari akun"
              aria-label="Keluar dari akun"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-rose-600 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>

          <PwaInstallPrompt variant="sidebar" />
        </div>
      </aside>

      {/* Wrapper Konten & Header Mobile */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header Ringkas Mobile (< 768px) */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-bi-navy text-white shadow-sm md:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
              <div className="flex shrink-0 items-center gap-1">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons/logo%20genbi.png"
                    alt="Logo GenBI"
                    className="h-full w-full object-contain"
                  />
                </div>
                {campus && (
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={campus.logo} alt={`Logo ${campus.shortName}`} className="h-full w-full object-contain" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight">
                  {brandName}
                </p>
                <p className="truncate text-[11px] text-slate-200">
                  {profile.full_name}
                </p>
              </div>
            </Link>

            <div className="flex shrink-0 items-center gap-1.5">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-genbi-gold px-2.5 py-1 text-xs font-bold text-bi-navy"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Admin</span>
                </Link>
              )}
              <NotificationBell className="flex h-11 w-11 items-center justify-center rounded-lg text-white/90 hover:bg-white/10" />
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                aria-label="Keluar dari akun"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-white/90 hover:bg-white/10"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto border-t border-white/10 bg-bi-navy/95 px-4 py-2 text-xs">
            <Link
              href="/tracking"
              className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                pathname.startsWith("/tracking")
                  ? "bg-white text-bi-navy"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Award className="h-3.5 w-3.5 text-genbi-gold" />
              <span>Prestasi &amp; Kesibukan</span>
            </Link>
            <Link
              href="/leaderboard"
              className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                pathname.startsWith("/leaderboard")
                  ? "bg-white text-bi-navy"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Trophy className="h-3.5 w-3.5 text-genbi-gold" />
              <span>Leaderboard</span>
            </Link>
          </div>
        </header>

        {/* Area Konten Utama */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 md:py-7 md:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Bar Mobile (< 768px) */}
      <nav
        aria-label="Navigasi Bawah Mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-1 pb-1.5 pt-1">
          <Link
            href="/dashboard"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium ${
              pathname === "/dashboard"
                ? "font-semibold text-bi-navy"
                : "text-slate-500"
            }`}
          >
            <LayoutGrid className="h-5 w-5" />
            <span>Beranda</span>
          </Link>

          <Link
            href="/absensi"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium ${
              pathname === "/absensi"
                ? "font-semibold text-bi-navy"
                : "text-slate-500"
            }`}
          >
            <CalendarCheck className="h-5 w-5" />
            <span>Absensi</span>
          </Link>

          <Link
            href="/absensi?mode=selfie"
            className="flex flex-col items-center justify-center pb-0.5"
          >
            <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-bi-navy to-genbi-blue text-white shadow-md ring-4 ring-[#F8FAFC]">
              <Camera className="h-6 w-6 text-genbi-gold" />
            </span>
            <span className="mt-1 text-[11px] font-bold text-bi-navy">
              Absen Selfie
            </span>
          </Link>

          <Link
            href="/medsos"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium ${
              pathname === "/medsos"
                ? "font-semibold text-bi-navy"
                : "text-slate-500"
            }`}
          >
            <Share2 className="h-5 w-5" />
            <span>Laporan</span>
          </Link>

          <Link
            href="/profil"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium ${
              pathname === "/profil"
                ? "font-semibold text-bi-navy"
                : "text-slate-500"
            }`}
          >
            <User className="h-5 w-5" />
            <span>Profil</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
