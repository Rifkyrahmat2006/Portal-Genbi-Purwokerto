"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  XCircle,
  RefreshCw,
  LogOut,
  CheckCircle2,
  Loader2,
  UserCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/types/database";
import { AuthBrandHeader } from "@/components/auth/AuthBrandHeader";

type ProfileSummary = Pick<
  Tables<"profiles">,
  | "nim"
  | "full_name"
  | "faculty_name"
  | "prodi_name"
  | "degree"
  | "division"
  | "batch_year"
  | "status"
>;

export default function WaitingApprovalPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const loadProfileData = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { unauthenticated: true as const, profile: null };
    }

    const { data } = await supabase
      .from("profiles")
      .select(
        "nim, full_name, faculty_name, prodi_name, degree, division, batch_year, status"
      )
      .eq("id", user.id)
      .maybeSingle();

    return { unauthenticated: false as const, profile: data };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const result = await loadProfileData();
        if (cancelled) return;

        if (result.unauthenticated) {
          router.replace("/login");
          return;
        }

        if (result.profile) {
          setProfile(result.profile);
          if (result.profile.status === "active") {
            router.replace("/dashboard");
            router.refresh();
            return;
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void init();

    return () => {
      cancelled = true;
    };
  }, [loadProfileData, router]);

  async function handleCheckStatus() {
    setChecking(true);
    setStatusNotice(null);
    try {
      const result = await loadProfileData();

      if (result.unauthenticated) {
        router.replace("/login");
        return;
      }

      if (result.profile) {
        setProfile(result.profile);
        if (result.profile.status === "active") {
          setStatusNotice("Akun Anda sudah disetujui! Mengalihkan ke portal...");
          router.replace("/dashboard");
          router.refresh();
          return;
        }
        setStatusNotice(
          result.profile.status === "rejected"
            ? "Status akun saat ini: Ditolak oleh Admin."
            : "Status akun masih menunggu persetujuan Admin."
        );
      } else {
        setStatusNotice("Data profil belum ditemukan. Silakan hubungi Admin.");
      }
    } catch {
      setStatusNotice("Gagal memeriksa status. Periksa koneksi internet Anda.");
    } finally {
      setChecking(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const isRejected = profile?.status === "rejected";
  const isActive = profile?.status === "active";

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F8FAFC] px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <AuthBrandHeader
          title="Status Verifikasi Akun"
          subtitle="Verifikasi keanggotaan GenBI Komisariat UMP"
        />

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-8 text-slate-500">
              <Loader2 className="h-8 w-8 animate-spin text-genbi-blue" />
              <p className="mt-3 text-sm">Memuat status pendaftaran Anda...</p>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center text-center">
                {isActive ? (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                ) : isRejected ? (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600">
                    <XCircle className="h-7 w-7" />
                  </div>
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-genbi-gold">
                    <Clock className="h-7 w-7" />
                  </div>
                )}

                <span
                  className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                    isActive
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : isRejected
                        ? "bg-red-50 text-red-700 ring-1 ring-red-200"
                        : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {isActive
                    ? "Akun Aktif"
                    : isRejected
                      ? "Pendaftaran Ditolak"
                      : "Menunggu Persetujuan Admin"}
                </span>

                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {isRejected
                    ? "Maaf, pendaftaran akun Anda belum dapat disetujui oleh pengurus. Silakan hubungi Sekretaris atau BPH GenBI UMP untuk konfirmasi data."
                    : "Pendaftaran Anda telah tercatat. Pengurus Inti / Admin GenBI UMP sedang memverifikasi data keanggotaan Anda sebelum akses portal dibuka."}
                </p>
              </div>

              {profile && (
                <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
                  <dl className="space-y-2">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Nama</dt>
                      <dd className="text-right font-semibold text-slate-900">
                        {profile.full_name}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">NIM</dt>
                      <dd className="text-right font-mono font-medium text-slate-800">
                        {profile.nim}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Program Studi</dt>
                      <dd className="text-right text-slate-800">
                        {profile.degree} - {profile.prodi_name}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Divisi</dt>
                      <dd className="text-right text-slate-800">
                        {profile.division}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Angkatan</dt>
                      <dd className="text-right text-slate-800">
                        GenBI {profile.batch_year}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {statusNotice && (
                <p
                  role="status"
                  className="mt-4 rounded-xl bg-slate-100 px-3.5 py-2.5 text-center text-xs font-medium text-slate-700"
                >
                  {statusNotice}
                </p>
              )}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handleCheckStatus()}
                  disabled={checking || signingOut}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-genbi-blue disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
                  />
                  {checking ? "Memeriksa..." : "Cek Status"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  disabled={checking || signingOut}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  {signingOut ? "Keluar..." : "Keluar"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

