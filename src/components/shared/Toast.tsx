"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

const SUCCESS_MS = 4_000;
// Pesan gagal lebih lama agar sempat dibaca
const ERROR_MS = 8_000;

/** Pesan hasil tindakan yang melayang di atas layar, sehingga terlihat walau halaman sedang digulir. */
export function Toast({ type, message, onClose }: { type: "success" | "error"; message: string; onClose: () => void }) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const timer = window.setTimeout(() => closeRef.current(), type === "success" ? SUCCESS_MS : ERROR_MS);
    return () => window.clearTimeout(timer);
  }, [type, message]);

  const success = type === "success";
  return (
    <div className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[70] flex justify-center">
      <div
        role={success ? "status" : "alert"}
        className={`pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg ${
          success ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-800"
        }`}
      >
        {success ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        )}
        <span className="flex-1">{message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pesan"
          className="-m-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
