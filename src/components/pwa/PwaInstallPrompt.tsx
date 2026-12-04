"use client";

import { useState, useSyncExternalStore } from "react";
import { Download, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __genbiPwa?: { prompt: BeforeInstallPromptEvent | null; installed: boolean };
  }
}

type Platform = "standalone" | "in-app" | "ios" | "lainnya";

let cachedPlatform: Platform | null = null;

function getPlatform(): Platform {
  if (cachedPlatform) return cachedPlatform;

  const nav = window.navigator as Navigator & { standalone?: boolean };
  const ua = nav.userAgent;
  if (window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true) {
    cachedPlatform = "standalone";
  } else if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|; wv\)/.test(ua)) {
    // Browser di dalam aplikasi lain tidak bisa memasang PWA
    cachedPlatform = "in-app";
  } else if (/iPad|iPhone|iPod/.test(ua)) {
    cachedPlatform = "ios";
  } else {
    cachedPlatform = "lainnya";
  }
  return cachedPlatform;
}

const HINTS: Record<Exclude<Platform, "standalone">, string> = {
  "in-app": "Anda sedang membuka dari dalam aplikasi lain. Buka alamat ini di Chrome (Android) atau Safari (iPhone) terlebih dahulu.",
  ios: "Di Safari: ketuk tombol Bagikan (Share), lalu pilih Tambah ke Layar Utama. Bila pilihan itu tidak ada, buka alamat ini di Safari.",
  lainnya: "Buka menu browser (⋮), lalu pilih Instal aplikasi atau Tambahkan ke layar utama.",
};

function subscribePwa(onChange: () => void) {
  window.addEventListener("genbi-pwa", onChange);
  return () => window.removeEventListener("genbi-pwa", onChange);
}

interface PwaInstallPromptProps {
  variant?: "banner" | "sidebar";
}

export function PwaInstallPrompt({
  variant = "banner",
}: PwaInstallPromptProps) {
  const platform = useSyncExternalStore(subscribePwa, getPlatform, () => "standalone" as const);
  const deferredPrompt = useSyncExternalStore(
    subscribePwa,
    () => window.__genbiPwa?.prompt ?? null,
    () => null
  );
  const installed = useSyncExternalStore(
    subscribePwa,
    () => window.__genbiPwa?.installed ?? false,
    () => false
  );
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [showHint, setShowHint] = useState(false);

  async function handleInstallClick() {
    if (!deferredPrompt) {
      setShowHint((prev) => !prev);
      return;
    }
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
    } finally {
      // Satu tawaran hanya bisa dipakai sekali
      if (window.__genbiPwa) window.__genbiPwa.prompt = null;
      window.dispatchEvent(new Event("genbi-pwa"));
      setInstalling(false);
    }
  }

  if (platform === "standalone" || installed) return null;

  if (variant === "sidebar") {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          disabled={installing}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-bi-navy transition-colors hover:bg-slate-100 disabled:opacity-60"
        >
          <Smartphone className="h-3.5 w-3.5 text-genbi-blue" />
          <span>
            {installing ? "Menyiapkan..." : "Instal Aplikasi (PWA)"}
          </span>
        </button>

        {showHint && !deferredPrompt && (
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
            {HINTS[platform]}
          </p>
        )}
      </div>
    );
  }

  // Tanpa tawaran dari browser, petunjuk manual tetap ditampilkan
  if (dismissed) return null;

  return (
    <div className="rounded-2xl border border-genbi-blue/25 bg-gradient-to-r from-bi-navy to-genbi-blue p-4 text-white shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <Smartphone className="h-5 w-5 text-genbi-gold" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold leading-snug">
              Instal Aplikasi Portal GenBI Purwokerto
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-100/90">
              {deferredPrompt
                ? "Pasang di layar utama HP Anda agar akses absensi dan laporan lebih cepat layaknya aplikasi native."
                : HINTS[platform]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Tutup banner instalasi aplikasi"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {deferredPrompt && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            disabled={installing}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-genbi-gold px-4 py-2 text-xs font-bold text-bi-navy shadow-sm transition-colors hover:bg-amber-400 disabled:opacity-70"
          >
            <Download className="h-4 w-4" />
            {installing ? "Menyiapkan..." : "Instal Aplikasi"}
          </button>
        </div>
      )}
    </div>
  );
}
