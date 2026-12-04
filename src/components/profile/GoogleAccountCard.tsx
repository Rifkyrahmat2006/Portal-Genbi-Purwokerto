"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import type { getGoogleNotice } from "@/lib/google-notices";
import { unlinkGoogle } from "@/server/actions/auth";
import { Toast } from "@/components/shared/Toast";

export function GoogleAccountCard({
  campusEmail,
  linkedEmail,
  notice,
}: {
  campusEmail: string | null;
  linkedEmail: string | null;
  notice: ReturnType<typeof getGoogleNotice>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const message = error ?? (dismissed ? null : (notice?.text ?? null));

  async function handleUnlink() {
    if (!window.confirm("Putuskan akun Google? Anda tetap bisa masuk dengan PIN.")) return;
    setBusy(true);
    setError(null);
    try {
      const result = await unlinkGoogle();
      if (result.ok) router.replace("/profil");
      else setError(result.error);
      router.refresh();
    } catch {
      setError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
        <GoogleIcon />
        Masuk dengan Google
      </h2>

      {message && (
        <Toast
          type={notice?.ok && !error ? "success" : "error"}
          message={message}
          onClose={() => {
            setError(null);
            setDismissed(true);
          }}
        />
      )}

      {linkedEmail ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Terhubung ke <strong className="break-all">{linkedEmail}</strong>
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleUnlink()}
            className="min-h-[44px] rounded-xl border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
          >
            Putuskan
          </button>
        </div>
      ) : campusEmail ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Gunakan akun Google <strong className="break-all">{campusEmail}</strong>.
          </p>
          <a
            href="/api/auth/google?mode=link"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-bi-navy px-4 text-sm font-semibold text-white hover:bg-genbi-blue"
          >
            Hubungkan Google
          </a>
        </div>
      ) : (
        <p className="mt-3 text-sm text-slate-600">Lengkapi email kampus terlebih dahulu.</p>
      )}
    </section>
  );
}
