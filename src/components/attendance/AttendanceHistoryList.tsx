"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSignedProofUrl } from "@/lib/image-upload";
import {
  EVENT_CATEGORY_LABELS,
  formatWibDateRange,
  formatWibDateTime,
} from "@/lib/event-helpers";
import { buildGoogleMapsUrl } from "@/lib/geo-helpers";
import type {
  AttendanceMethod,
  AttendanceStatus,
  EventCategory,
  VerificationStatus,
} from "@/types/database";

export interface AttendanceHistoryItem {
  id: string;
  event_id: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  verification_status: VerificationStatus;
  checked_in_at: string;
  distance_meters: number | null;
  notes: string | null;
  admin_notes: string | null;
  proof_url: string | null;
  event: {
    id: string;
    title: string;
    category: EventCategory;
    location: string;
    latitude?: number | null;
    longitude?: number | null;
    start_time: string;
    end_time: string;
  } | null;
}

interface AttendanceHistoryListProps {
  items: AttendanceHistoryItem[];
}

const VERIFICATION_UI: Record<
  VerificationStatus,
  { label: string; cls: string; icon: typeof CheckCircle2 }
> = {
  approved: {
    label: "Disetujui",
    cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    icon: CheckCircle2,
  },
  pending: {
    label: "Menunggu Verifikasi",
    cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
    icon: Clock,
  },
  rejected: {
    label: "Ditolak",
    cls: "bg-red-50 text-red-700 ring-1 ring-red-200",
    icon: XCircle,
  },
};

const ATTENDANCE_STATUS_LABEL: Record<AttendanceStatus, string> = {
  hadir: "Hadir",
  izin: "Izin",
  sakit: "Sakit",
  alpha: "Alpha",
};

export function AttendanceHistoryList({ items }: AttendanceHistoryListProps) {
  const [openingId, setOpeningId] = useState<string | null>(null);

  async function handleOpenProof(itemId: string, proofPath: string) {
    setOpeningId(itemId);
    try {
      const supabase = createClient();
      const url = await getSignedProofUrl(
        supabase,
        "attendance-proofs",
        proofPath
      );
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-bi-navy">Riwayat Absensi</h2>
        <span className="text-xs font-medium text-slate-500">
          {items.length} catatan
        </span>
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          Belum ada riwayat absensi. Pindai QR kegiatan atau ajukan absensi
          manual.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((item) => {
            const verif = VERIFICATION_UI[item.verification_status];
            const VerifIcon = verif.icon;

            return (
              <article
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.event && (
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-genbi-blue">
                        {EVENT_CATEGORY_LABELS[item.event.category]}
                      </span>
                    )}
                    <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                      {ATTENDANCE_STATUS_LABEL[item.status]} ·{" "}
                      {item.method === "selfie_gps"
                        ? "Selfie GPS"
                        : item.method === "qr_scan"
                          ? "QR Scan"
                          : "Surat / Manual"}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${verif.cls}`}
                  >
                    <VerifIcon className="h-3.5 w-3.5" />
                    <span>{verif.label}</span>
                  </span>
                </div>

                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  {item.event?.title ?? "Kegiatan"}
                </h3>

                {item.event && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      {formatWibDateRange(
                        item.event.start_time,
                        item.event.end_time
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {(() => {
                        const mapsUrl = buildGoogleMapsUrl(
                          item.event.latitude,
                          item.event.longitude,
                          item.event.location
                        );
                        if (!mapsUrl) return item.event.location;
                        return (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-genbi-blue hover:underline"
                          >
                            {item.event.location}
                          </a>
                        );
                      })()}
                    </span>
                  </div>
                )}

                <p className="mt-1.5 text-[11px] text-slate-500">
                  Dicatat pada {formatWibDateTime(item.checked_in_at)}
                  {item.distance_meters != null
                    ? ` · Jarak lokasi: ${Math.round(item.distance_meters)} m`
                    : ""}
                </p>

                {item.notes && (
                  <p className="mt-1.5 text-xs text-slate-700">
                    Catatan Anda: {item.notes}
                  </p>
                )}

                {item.admin_notes && (
                  <p className="mt-1 text-xs font-medium text-rose-700">
                    Catatan Admin: {item.admin_notes}
                  </p>
                )}

                {item.proof_url && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleOpenProof(item.id, item.proof_url as string)
                    }
                    disabled={openingId === item.id}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-genbi-blue hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>
                      {openingId === item.id
                        ? "Membuka bukti..."
                        : "Lihat Foto Bukti"}
                    </span>
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

