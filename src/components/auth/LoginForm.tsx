"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, LogIn, AlertCircle } from "lucide-react";
import { login } from "@/server/actions/auth";
import { validateNim, validatePinOrPassword } from "@/lib/auth-helpers";
import type { getGoogleNotice } from "@/lib/google-notices";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { AuthBrandHeader } from "@/components/auth/AuthBrandHeader";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";

export function LoginForm({
  googleEnabled,
  notice,
}: {
  googleEnabled: boolean;
  notice: ReturnType<typeof getGoogleNotice>;
}) {
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    notice && !notice.ok ? notice.text : null
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    const value = identifier.trim();
    if (!value.includes("@")) {
      const nimCheck = validateNim(value);
      if (!nimCheck.valid) {
        setErrorMessage(nimCheck.error ?? "NIM tidak valid.");
        return;
      }
    }

    const pinCheck = validatePinOrPassword(pin);
    if (!pinCheck.valid) {
      setErrorMessage(pinCheck.error ?? "PIN tidak valid.");
      return;
    }

    setLoading(true);
    try {
      const result = await login({ identifier: value, pin });

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      const { status } = result.data;
      window.location.replace(
        status === "pending" || status === "rejected"
          ? "/waiting-approval"
          : "/dashboard"
      );
    } catch {
      setErrorMessage(
        "Terjadi gangguan koneksi saat masuk. Silakan coba beberapa saat lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F8FAFC] px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <AuthBrandHeader
          title="Masuk Portal Anggota"
          subtitle="Gunakan NIM atau email kampus beserta PIN Anda."
        />

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="nim"
                className="block text-sm font-semibold text-slate-700"
              >
                NIM atau Email Kampus
              </label>
              <input
                id="nim"
                name="nim"
                type="text"
                autoComplete="username"
                required
                autoCapitalize="none"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="NIM atau email kampus"
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
              />
            </div>

            <div>
              <label
                htmlFor="pin"
                className="block text-sm font-semibold text-slate-700"
              >
                PIN / Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="pin"
                  name="pin"
                  type={showPin ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Masukkan PIN / Password"
                  className="block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
                  className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center text-slate-500 hover:text-bi-navy"
                >
                  {showPin ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-genbi-blue disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memeriksa Akun...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Masuk
                </>
              )}
            </button>
          </form>

          {googleEnabled && (
            <>
              <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                atau
                <span className="h-px flex-1 bg-slate-200" />
              </div>
              {/* Tautan biasa: alur OAuth harus berupa navigasi penuh, bukan prefetch */}
              <a
                href="/api/auth/google"
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <GoogleIcon />
                Masuk dengan Google
              </a>
            </>
          )}

          <div className="mt-6 border-t border-slate-100 pt-5 text-center">
            <p className="text-sm text-slate-600">
              Anggota baru GenBI?{" "}
              <Link
                href="/register"
                className="font-semibold text-genbi-blue hover:text-bi-navy hover:underline"
              >
                Daftar akun di sini
              </Link>
            </p>
          </div>
        </div>
        <div className="mt-4 md:hidden">
          <PwaInstallPrompt />
        </div>
      </div>
    </div>
  );
}

