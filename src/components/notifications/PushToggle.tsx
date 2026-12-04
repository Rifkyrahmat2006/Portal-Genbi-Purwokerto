"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { disablePush, enablePush, getPushState, type PushState } from "@/lib/push-client";

const TEXT: Record<PushState, string> = {
  aktif: "Notifikasi HP aktif di perangkat ini.",
  mati: "Aktifkan agar kabar kegiatan, validasi, dan pengingat muncul di HP walau portal ditutup.",
  diblokir: "Notifikasi diblokir. Izinkan lewat pengaturan situs atau aplikasi di HP, lalu buka lagi halaman ini.",
  "tidak-didukung": "Perangkat atau browser ini belum mendukung notifikasi. Di iPhone, pasang dulu portal ke layar utama.",
};

/** `promptOnly`: kartu ajakan di beranda, hanya tampil selama notifikasi belum aktif. */
export function PushToggle({ promptOnly = false }: { promptOnly?: boolean }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getPushState().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!state || (promptOnly && state !== "mati")) return null;

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      if (state === "aktif") {
        await disablePush();
        setState("mati");
      } else {
        setState(await enablePush());
      }
    } catch (err) {
      console.error(err);
      setError("Gagal mengatur notifikasi. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2.5 text-sm text-bi-navy">
          <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-genbi-blue" />
          <span>{TEXT[state]}</span>
        </p>
        {(state === "mati" || state === "aktif") && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggle()}
            className={`min-h-[44px] shrink-0 rounded-xl px-4 text-sm font-semibold disabled:opacity-60 ${
              state === "mati"
                ? "bg-bi-navy text-white hover:bg-genbi-blue"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {busy ? "Memproses..." : state === "mati" ? "Aktifkan notifikasi" : "Matikan"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
