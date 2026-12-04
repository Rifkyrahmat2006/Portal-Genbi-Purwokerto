"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Download, ExternalLink, FileText, X } from "lucide-react";
import { isPdfPath } from "@/lib/image-upload";
import { toSafeMediaPreviewUrl } from "@/lib/security-helpers";

interface ProofPreviewModalProps {
  title: string;
  url: string | null;
  pathHint?: string | null;
  onClose: () => void;
}

const subscribeNoop = () => () => {};
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
// Chrome Android tidak bisa menampilkan PDF di dalam iframe
const canShowPdf = () => window.navigator.pdfViewerEnabled !== false;

/**
 * Menutup pratinjau dengan tombol kembali perangkat. Satu entri riwayat ditambahkan saat terbuka,
 * sehingga "kembali" menutup pratinjau, bukan keluar dari aplikasi.
 */
function useBackToClose(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    if (!window.history.state?.genbiPreview) {
      window.history.pushState({ ...window.history.state, genbiPreview: true }, "");
    }
    const onPop = () => closeRef.current();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") window.history.back();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return () => {
    if (window.history.state?.genbiPreview) window.history.back();
    else closeRef.current();
  };
}

export function ProofPreviewModal({ title, url, pathHint, onClose }: ProofPreviewModalProps) {
  const safeUrl = toSafeMediaPreviewUrl(url);
  const close = useBackToClose(safeUrl !== null, onClose);
  const standalone = useSyncExternalStore(subscribeNoop, isStandalone, () => false);
  const pdfViewer = useSyncExternalStore(subscribeNoop, canShowPdf, () => true);
  const [zoomedUrl, setZoomedUrl] = useState<string | null>(null);

  if (!safeUrl) return null;

  const isPdf = isPdfPath(pathHint) || isPdfPath(safeUrl);
  const zoomed = zoomedUrl === safeUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-genbi-blue" />
            <h3 className="truncate text-sm font-bold text-bi-navy">{title}</h3>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* Di aplikasi terpasang, tab baru tidak punya tombol kembali */}
            {!standalone && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-bi-navy hover:bg-slate-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Buka Tab Baru</span>
              </a>
            )}
            <button
              type="button"
              onClick={close}
              aria-label="Tutup pratinjau"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-4">
          {isPdf ? (
            pdfViewer ? (
              <iframe
                src={safeUrl}
                title={title}
                className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
              />
            ) : (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-600">Dokumen PDF dibuka dengan aplikasi PDF di perangkat Anda.</p>
                <a
                  href={safeUrl}
                  download
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 text-sm font-semibold text-white"
                >
                  <Download className="h-4 w-4" />
                  Unduh PDF
                </a>
              </div>
            )
          ) : (
            <>
              {/* Ketuk untuk memperbesar: cubit-zoom dimatikan di aplikasi terpasang */}
              <button
                type="button"
                onClick={() => setZoomedUrl(zoomed ? null : safeUrl)}
                aria-label={zoomed ? "Perkecil gambar" : "Perbesar gambar"}
                className={zoomed ? "block cursor-zoom-out" : "flex w-full cursor-zoom-in justify-center"}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={safeUrl}
                  alt={title}
                  className={`rounded-xl border border-slate-200 bg-white shadow-sm ${
                    zoomed ? "w-[250%] max-w-none" : "max-h-[68vh] w-auto max-w-full object-contain"
                  }`}
                />
              </button>
              <p className="mt-2 text-center text-xs text-slate-500">
                Ketuk gambar untuk {zoomed ? "memperkecil" : "memperbesar"}.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
