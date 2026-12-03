"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Loader2,
  MapPin,
  Send,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadCompressedProofImage } from "@/lib/image-upload";
import { formatWibDateRange } from "@/lib/event-helpers";
import { buildGoogleMapsUrl } from "@/lib/geo-helpers";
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
  eligibleEvents: EligibleManualEvent[];
  onSubmitted: (item: AttendanceHistoryItem) => void;
}

export function ManualAttendanceTab({
  userId,
  eligibleEvents,
  onSubmitted,
}: ManualAttendanceTabProps) {
  const [selectedEventId, setSelectedEventId] = useState(
    eligibleEvents[0]?.id ?? ""
  );
  const [status, setStatus] = useState<"izin" | "sakit">("izin");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const targetEvent = eligibleEvents.find((ev) => ev.id === selectedEventId);
    if (!targetEvent) {
      setErrorMsg("Pilih kegiatan yang ingin diajukan.");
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

      const { data: inserted, error: insertError } = await supabase
        .from("attendances")
        .insert({
          event_id: targetEvent.id,
          user_id: userId,
          status,
          method: "manual",
          proof_url: path,
          notes: notes.trim(),
          verification_status: "pending",
        })
        .select(
          "id, event_id, status, method, verification_status, checked_in_at, distance_meters, notes, admin_notes, proof_url"
        )
        .single();

      if (insertError || !inserted) {
        if (insertError?.code === "23505") {
          setErrorMsg("Anda sudah memiliki catatan absensi untuk kegiatan ini.");
        } else {
          setErrorMsg(
            `Gagal menyimpan pengajuan: ${insertError?.message ?? "Unknown error"}`
          );
        }
        return;
      }

      const kbSize = Math.round(compressedSizeBytes / 1024);
      setSuccessMsg(
        `Pengajuan ${status.toUpperCase()} berhasil dikirim (bukti terkompresi menjadi ${kbSize} KB) dan menunggu persetujuan Admin.`
      );
      setNotes("");
      setProofFile(null);

      onSubmitted({
        ...inserted,
        event: {
          id: targetEvent.id,
          title: targetEvent.title,
          category: targetEvent.category,
          location: targetEvent.location,
          start_time: targetEvent.start_time,
          end_time: targetEvent.end_time,
        },
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi gangguan saat mengunggah file surat keterangan."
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
        Gunakan formulir ini jika berhalangan hadir karena izin atau sakit.
        Anda dapat memilih foto surat keterangan dari galeri tanpa harus berada
        di lokasi acara.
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
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
            >
              {eligibleEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({formatWibDateRange(ev.start_time, ev.end_time)})
                </option>
              ))}
            </select>
            {(() => {
              const selectedEv = eligibleEvents.find(
                (ev) => ev.id === selectedEventId
              );
              if (!selectedEv) return null;
              const mapsUrl = buildGoogleMapsUrl(
                selectedEv.latitude,
                selectedEv.longitude,
                selectedEv.location
              );
              return (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-genbi-blue" />
                    <span>{selectedEv.location}</span>
                  </p>
                  {mapsUrl && (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-genbi-blue hover:bg-blue-100 hover:text-bi-navy"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>Lihat Lokasi di Google Maps</span>
                    </a>
                  )}
                </div>
              );
            })()}
          </div>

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
        </form>
      )}
    </div>
  );
}
