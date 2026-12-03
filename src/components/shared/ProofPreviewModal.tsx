"use client";

import { ExternalLink, FileText, X } from "lucide-react";
import { isPdfPath } from "@/lib/image-upload";
import { toSafeMediaPreviewUrl } from "@/lib/security-helpers";

interface ProofPreviewModalProps {
  title: string;
  url: string | null;
  pathHint?: string | null;
  onClose: () => void;
}

export function ProofPreviewModal({
  title,
  url,
  pathHint,
  onClose,
}: ProofPreviewModalProps) {
  const safeUrl = toSafeMediaPreviewUrl(url);
  if (!safeUrl) return null;

  const isPdf = isPdfPath(pathHint) || isPdfPath(safeUrl);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-genbi-blue" />
            <h3 className="truncate text-sm font-bold text-bi-navy">{title}</h3>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-bi-navy hover:bg-slate-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Buka Tab Baru</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-4">
          {isPdf ? (
            <iframe
              src={safeUrl}
              title={title}
              className="h-[70vh] w-full rounded-xl border border-slate-200 bg-white"
            />
          ) : (
            <div className="flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={safeUrl}
                alt={title}
                className="max-h-[72vh] w-auto rounded-xl border border-slate-200 bg-white object-contain shadow-sm"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
