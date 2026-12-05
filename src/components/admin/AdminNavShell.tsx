"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  CalendarCog,
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  ShieldCheck,
  School,
  Users,
  X,
} from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { disablePush } from "@/lib/push-client";
import { logout } from "@/server/actions/auth";
import { getCampus } from "@/lib/campuses";
import type { UserRole } from "@/types/database";

export interface AdminNavProfile {
  id: string;
  nim: string;
  full_name: string;
  division: string;
  role: UserRole;
  campus_id: string | null;
}

interface AdminNavShellProps {
  profile: AdminNavProfile;
  children: React.ReactNode;
}

const ADMIN_NAV_ITEMS = [
  { href: "/admin", label: "Ringkasan Admin", icon: LayoutDashboard, exact: true },
  { href: "/admin/kegiatan", label: "Kegiatan & Lokasi", icon: CalendarCog, exact: false },
  { href: "/admin/anggota", label: "Data Anggota", icon: Users, exact: false },
  { href: "/admin/validasi", label: "Antrean Validasi", icon: ClipboardCheck, exact: false },
  { href: "/admin/interaksi", label: "Pengumuman & Polling", icon: Megaphone, exact: false },
  { href: "/admin/rapor", label: "Rapor Evaluasi", icon: FileSpreadsheet, exact: false },
] as const;

export function AdminNavShell({ profile, children }: AdminNavShellProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isSuperAdmin = profile.role === "super_admin";
  const campus = getCampus(profile.campus_id);
  const scopeName = campus?.shortName ?? "Pusat";
  const roleName = isSuperAdmin ? (campus ? "Ketua Komisariat" : "Super Admin Pusat") : "Pengurus / Admin";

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

  function renderNavLinks(onNavigate?: () => void, beforeBack?: React.ReactNode) {
    const items = isSuperAdmin
      ? [...ADMIN_NAV_ITEMS, { href: "/admin/kampus", label: "Kelola Kampus", icon: School, exact: false }]
      : ADMIN_NAV_ITEMS;
    return (
      <>
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-bi-navy text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100 hover:text-bi-navy"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {isSuperAdmin && (
          <Link
            href="/admin/pengaturan"
            onClick={onNavigate}
            className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              pathname.startsWith("/admin/pengaturan")
                ? "bg-bi-navy text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-bi-navy"
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Pengaturan Skoring</span>
          </Link>
        )}

        {beforeBack}

        <div className="pt-3">
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-bi-navy transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4 shrink-0 text-genbi-blue" />
            <span>Kembali ke Portal Anggota</span>
          </Link>
        </div>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 md:flex">
      {/* Sidebar Desktop (>= 768px) */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-200 md:bg-white">
        <div className="border-b border-slate-100 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex shrink-0 items-center gap-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/logo%20genbi.png"
                  alt="Logo GenBI"
                  className="h-full w-full object-contain"
                />
              </div>
              {campus && (
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={campus.logo} alt={`Logo ${campus.shortName}`} className="h-full w-full object-contain" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-bi-navy">
                Panel Admin {scopeName}
              </p>
              <p className="truncate text-[11px] font-medium text-slate-500">
                {roleName}
              </p>
            </div>
          </div>
        </div>

        <div className="border-b border-slate-100 px-4 py-3">
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="truncate text-sm font-semibold text-slate-900">
              {profile.full_name}
            </p>
            <p className="truncate text-xs text-slate-500">
              {profile.nim} · {profile.division}
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi Panel Admin"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {renderNavLinks(
            undefined,
            <NotificationBell
              label="Notifikasi"
              className="flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-bi-navy [&>svg]:h-4 [&>svg]:w-4"
            />
          )}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            <span>{signingOut ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-genbi-gold" />
                <span className="text-sm font-bold text-bi-navy">
                  Menu Panel Admin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu admin"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-100 px-4 py-3">
              <p className="truncate text-sm font-semibold text-slate-900">
                {profile.full_name}
              </p>
              <p className="truncate text-xs text-slate-500">
                {profile.nim} · {isSuperAdmin ? "Super Admin" : "Admin"}
              </p>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {renderNavLinks(() => setDrawerOpen(false))}
            </nav>

            <div className="border-t border-slate-100 p-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700"
              >
                <LogOut className="h-4 w-4" />
                <span>{signingOut ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-bi-navy text-white shadow-sm md:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Buka menu panel admin"
                className="flex h-11 w-11 -ml-2 items-center justify-center rounded-lg text-white hover:bg-white/10"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="text-sm font-bold leading-tight">
                  Panel Admin {scopeName}
                </p>
                <p className="text-[11px] text-slate-200">
                  {roleName}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <NotificationBell className="flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10" />
              <Link
                href="/dashboard"
                className="rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                Portal
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

