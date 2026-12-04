"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface ClientEnvironment {
  isStandalone: boolean;
  isIosSafari: boolean;
}

const SERVER_ENV: ClientEnvironment = {
  isStandalone: true,
  isIosSafari: false,
};

let cachedClientEnv: ClientEnvironment | null = null;

function subscribeNoop() {
  return () => {};
}

function getClientEnv(): ClientEnvironment {
  if (cachedClientEnv) {
    return cachedClientEnv;
  }

  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true;

  const ua = window.navigator.userAgent;
  const isIosDevice = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);

  cachedClientEnv = {
    isStandalone,
    isIosSafari: isIosDevice && isSafari && !isStandalone,
  };
  return cachedClientEnv;
}

interface PwaInstallPromptProps {
  variant?: "banner" | "sidebar";
}

export function PwaInstallPrompt({
  variant = "banner",
}: PwaInstallPromptProps) {
  const env = useSyncExternalStore(
    subscribeNoop,
    getClientEnv,
    () => SERVER_ENV
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Abaikan jika browser menolak registrasi SW pada mode privat
      });
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setDismissed(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setDeferredPrompt(null);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    setShowHint((prev) => !prev);
  }

  if (variant === "sidebar") {
    if (env.isStandalone) {
      return null;
    }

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
            {env.isIosSafari
              ? "iOS Safari: ketuk Bagikan (Share) lalu pilih Tambah ke Layar Utama."
              : "Buka menu browser (⋮) lalu pilih Instal Aplikasi / Add to Home Screen."}
          </p>
        )}
      </div>
    );
  }

  if (env.isStandalone || dismissed) {
    return null;
  }

  if (!deferredPrompt && !env.isIosSafari) {
    return null;
  }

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
            {deferredPrompt ? (
              <p className="mt-0.5 text-xs text-slate-100/90">
                Pasang di layar utama HP Anda agar akses absensi dan laporan
                lebih cepat layaknya aplikasi native.
              </p>
            ) : (
              <p className="mt-0.5 text-xs leading-relaxed text-slate-100/90">
                Pengguna iOS Safari: ketuk ikon{" "}
                <span className="inline-flex items-center gap-1 font-semibold text-genbi-gold">
                  <Share className="inline h-3.5 w-3.5" /> Bagikan (Share)
                </span>{" "}
                di browser, lalu pilih{" "}
                <span className="font-semibold text-white">
                  Tambah ke Layar Utama (Add to Home Screen)
                </span>
                .
              </p>
            )}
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
