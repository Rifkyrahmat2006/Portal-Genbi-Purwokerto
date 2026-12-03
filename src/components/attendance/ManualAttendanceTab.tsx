"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  Send,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadCompressedProofImage } from "@/lib/image-upload";
import {
  formatWibDateLabel,
  formatWibDateRange,
  getEventHariHStatus,
} from "@/lib/event-helpers";
import { buildGoogleMapsUrl } from "@/lib/geo-helpers";
import { toSafeErrorMessage } from "@/lib/security-helpers";
import type { AttendanceHistoryItem } from "@/components/attendance/AttendanceHistoryList";
import type { EventCategory } from "@/types/database";

export interface EligibleManualEvent {
  id: string;
  title: string;
  category: EventCategory;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  start_time: string;
  end_time: string;
}

interface ManualAttendanceTabProps {
  userId: string;
  serverNowIso: string;
  eligibleEvents: EligibleManualEvent[];
  onSubmitted: (item: AttendanceHistoryItem) => void;
}

export function ManualAttendanceTab({
  userId,
  serverNowIso,
  eligibleEvents,
  onSubmitted,
}: ManualAttendanceTabProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.parse(serverNowIso));

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const defaultEventId = useMemo(() => {
    const todayEvent = eligibleEvents.find(
      (ev) => getEventHariHStatus(ev.start_time, ev.end_time, nowMs) === "today"
    );
    return todayEvent?.id ?? eligibleEvents[0]?.id ?? "";
  }, [eligibleEvents, nowMs]);

  const [selectedEventId, setSelectedEventId] = useState(defaultEventId);
  const [status, setStatus] = useState<"izin" | "sakit">("izin");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedEvent = useMemo(
    () => eligibleEvents.find((ev) => ev.id === selectedEventId) ?? null,
    [eligibleEvents, selectedEventId]
  );

  const hariHStatus = useMemo(() => {
    if (!selectedEvent) return "before" as const;
    return getEventHariHStatus(
      selectedEvent.start_time,
      selectedEvent.end_time,
      nowMs
    );
  }, [selectedEvent, nowMs]);

  const isHariH = selectedEvent != null && hariHStatus === "today";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedEvent) {
      setErrorMsg("Pilih kegiatan yang ingin diajukan.");
      return;
    }

    if (!isHariH) {
      setErrorMsg(
        hariHStatus === "before"
          ? `Pengajuan Izin / Sakit baru dapat diakses pada hari H (${formatWibDateLabel(selectedEvent.start_time)}).`
          : `Hari H kegiatan ini telah berlalu (${formatWibDateLabel(selectedEvent.end_time)}).`
      );
      return;
    }

    if (notes.trim().length < 5) {
      setErrorMsg(
        "Mohon isi alasan izin atau keterangan sakit (minimal 5 karakter)."
      );
      return;
    }

    if (!proofFile) {
      setErrorMsg(
        "Foto surat keterangan / bukti pendukung dari galeri wajib dilampirkan."
      );
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      const { path, compressedSizeBytes } = await uploadCompressedProofImage(
        supabase,
        {
          bucket: "attendance-proofs",
          userId,
          file: proofFile,
        }
      );

      const response = await fetch("/api/attendance/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: selectedEvent.id,
          status,
          notes: notes.trim(),
          proofPath: path,
        }),
      });

      const payload = (await response.json()) as {
        message?: string;
        error?: string;
        attendance?: AttendanceHistoryItem;
      };

      if (!response.ok) {
        setErrorMsg(payload.error ?? "Gagal mengirim pengajuan izin/sakit.");
        return;
      }

      const kbSize = Math.round(compressedSizeBytes / 1024);
      setSuccessMsg(
        payload.message ??
          `Pengajuan ${status.toUpperCase()} berhasil dikirim (bukti terkompresi menjadi ${kbSize} KB) dan menunggu persetujuan Admin.`
      );
      setNotes("");
      setProofFile(null);

      if (payload.attendance) {
        onSubmitted(payload.attendance);
      }
    } catch (err) {
      setErrorMsg(
        toSafeErrorMessage(
          err,
          "Terjadi gangguan saat mengunggah file surat keterangan."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-bold text-bi-navy">
        Pengajuan Izin / Sakit (Dari Galeri)
      </h2>
      <p className="mt-1 text-xs text-slate-600 sm:text-sm">
        Gunakan formulir ini pada <strong>hari H kegiatan</strong> jika
        berhalangan hadir karena izin atau sakit. Anda dapat memilih foto surat
        keterangan dari galeri tanpa harus berada di lokasi acara.
      </p>

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {eligibleEvents.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          Semua kegiatan yang ditujukan kepada Anda sudah memiliki catatan
          absensi, atau belum ada kegiatan tersedia.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700">
              Pilih Kegiatan <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={selectedEventId}
              onChange={(e) => {
                setSelectedEventId(e.target.value);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
            >
              {eligibleEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({formatWibDateRange(ev.start_time, ev.end_time)})
                </option>
              ))}
            </select>

            {selectedEvent && (
              <div className="mt-2 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-genbi-blue" />
                    <span>{selectedEvent.location}</span>
                  </p>
                  {(() => {
                    const mapsUrl = buildGoogleMapsUrl(
                      selectedEvent.latitude,
                      selectedEvent.longitude,
                      selectedEvent.location
                    );
                    if (!mapsUrl) return null;
                    return (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-genbi-blue hover:bg-blue-100 hover:text-bi-navy"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Lihat Lokasi di Google Maps</span>
                      </a>
                    );
                  })()}
                </div>

                {hariHStatus === "today" && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Hari H Aktif — Pengajuan Izin / Sakit dibuka hari ini</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {!isHariH && selectedEvent ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-slate-500">
              <Lock className="h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-bold text-slate-700">
                {hariHStatus === "before"
                  ? "Pengajuan Izin / Sakit Belum Dibuka"
                  : "Pengajuan Izin / Sakit Sudah Ditutup"}
              </p>
              <p className="mt-1 max-w-md text-xs leading-relaxed">
                {hariHStatus === "before"
                  ? `Formulir Izin / Sakit hanya dapat diakses saat hari H kegiatan pada tanggal ${formatWibDateLabel(selectedEvent.start_time)}.`
                  : `Hari H kegiatan ini (${formatWibDateLabel(selectedEvent.end_time)}) telah berlalu, sehingga pengajuan izin/sakit tidak lagi tersedia.`}
              </p>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  Keterangan <span className="text-red-500">*</span>
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "izin", label: "Izin" },
                      { value: "sakit", label: "Sakit" },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium ${
                        status === opt.value
                          ? "border-genbi-blue bg-blue-50/60 text-bi-navy"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      <input
                        type="radio"
                        name="leave_status"
                        value={opt.value}
                        checked={status === opt.value}
                        onChange={() => setStatus(opt.value)}
                        className="accent-bi-navy"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  Alasan / Keterangan <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Tuliskan alasan izin atau keterangan sakit secara jelas."
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-genbi-blue focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700">
                  Upload Surat Keterangan / Bukti (Dari Galeri, maks. 400KB){" "}
                  <span className="text-red-500">*</span>
                </label>
                <label className="mt-1.5 flex min-h-[88px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center transition-colors hover:border-genbi-blue hover:bg-blue-50/30">
                  <ImagePlus className="h-6 w-6 text-genbi-blue" />
                  <span className="mt-1.5 text-xs font-semibold text-slate-700">
                    {proofFile
                      ? `Terpilih: ${proofFile.name}`
                      : "Pilih foto surat izin / surat sakit dari galeri"}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500">
                    Format JPG, PNG, atau WEBP (otomatis dikompresi)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-genbi-blue disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mengompres &amp; Mengirim Bukti...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Kirim Pengajuan Izin / Sakit</span>
                  </>
                )}
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
