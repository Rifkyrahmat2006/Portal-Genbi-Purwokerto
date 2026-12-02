"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSignedProofUrl } from "@/lib/image-upload";
import { formatWibDateRange, formatWibDateTime } from "@/lib/event-helpers";
import type { AdminEventRow } from "@/components/admin/events/EventFormModal";
import type {
  AttendanceMethod,
  AttendanceStatus,
  VerificationStatus,
} from "@/types/database";

interface EventAttendanceModalProps {
  event: AdminEventRow;
  onClose: () => void;
}

interface MemberAttendanceRecord {
  user_id: string;
  nim: string;
  full_name: string;
  faculty_name: string;
  prodi_name: string;
  degree: string;
  division: string;
  status: AttendanceStatus;
  method: AttendanceMethod | null;
  verification_status: VerificationStatus | null;
  checked_in_at: string | null;
  distance_meters: number | null;
  notes: string | null;
  proof_url: string | null;
}

function formatMethodLabel(method: AttendanceMethod | null): string {
  if (method === "selfie_gps") return "Selfie GPS";
  if (method === "qr_scan") return "QR Scan";
  if (method === "manual") return "Manual";
  return "-";
}

type StatusFilter = "all" | AttendanceStatus;

const STATUS_BADGE: Record<AttendanceStatus, { label: string; cls: string }> = {
  hadir: {
    label: "Hadir",
    cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  },
  izin: {
    label: "Izin",
    cls: "bg-blue-50 text-genbi-blue ring-1 ring-blue-200",
  },
  sakit: {
    label: "Sakit",
    cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  },
  alpha: {
    label: "Belum Absen (Alpha)",
    cls: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  },
};

export function EventAttendanceModal({
  event,
  onClose,
}: EventAttendanceModalProps) {
  const [records, setRecords] = useState<MemberAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [openingProofId, setOpeningProofId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDetails() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const supabase = createClient();

        const [profilesRes, attendancesRes, specificTargetsRes] =
          await Promise.all([
            supabase
              .from("profiles")
              .select(
                "id, nim, full_name, faculty_name, prodi_name, degree, division"
              )
              .eq("status", "active")
              .order("full_name", { ascending: true }),
            supabase
              .from("attendances")
              .select(
                "user_id, status, method, verification_status, checked_in_at, distance_meters, notes, proof_url"
              )
              .eq("event_id", event.id),
            event.target_type === "specific"
              ? supabase
                  .from("event_targets")
                  .select("user_id")
                  .eq("event_id", event.id)
              : Promise.resolve({ data: [], error: null }),
          ]);

        if (cancelled) return;

        if (profilesRes.error || attendancesRes.error) {
          setErrorMsg("Gagal memuat data kehadiran kegiatan.");
          return;
        }

        const attendanceMap = new Map(
          (attendancesRes.data ?? []).map((att) => [att.user_id, att])
        );
        const specificIds = new Set(
          (specificTargetsRes.data ?? []).map((t) => t.user_id)
        );

        const targetMembers = (profilesRes.data ?? []).filter((member) => {
          if (attendanceMap.has(member.id)) return true;
          if (event.target_type === "all") return true;
          if (event.target_type === "division") {
            return (event.target_divisions ?? []).includes(member.division);
          }
          if (event.target_type === "specific") {
            return specificIds.has(member.id);
          }
          return false;
        });

        const merged: MemberAttendanceRecord[] = targetMembers.map((member) => {
          const att = attendanceMap.get(member.id);
          return {
            user_id: member.id,
            nim: member.nim,
            full_name: member.full_name,
            faculty_name: member.faculty_name,
            prodi_name: member.prodi_name,
            degree: member.degree,
            division: member.division,
            status: att ? att.status : "alpha",
            method: att ? att.method : null,
            verification_status: att ? att.verification_status : null,
            checked_in_at: att ? att.checked_in_at : null,
            distance_meters: att ? att.distance_meters : null,
            notes: att ? att.notes : null,
            proof_url: att ? att.proof_url : null,
          };
        });

        setRecords(merged);
      } catch {
        if (!cancelled) {
          setErrorMsg("Terjadi gangguan jaringan saat memuat data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDetails();

    return () => {
      cancelled = true;
    };
  }, [event]);

  const counts = useMemo(() => {
    return {
      all: records.length,
      hadir: records.filter((r) => r.status === "hadir").length,
      izin: records.filter((r) => r.status === "izin").length,
      sakit: records.filter((r) => r.status === "sakit").length,
      alpha: records.filter((r) => r.status === "alpha").length,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    if (filter === "all") return records;
    return records.filter((r) => r.status === filter);
  }, [filter, records]);

  async function handleViewProof(userId: string, proofPath: string) {
    setOpeningProofId(userId);
    try {
      const supabase = createClient();
      const signedUrl = await getSignedProofUrl(
        supabase,
        "attendance-proofs",
        proofPath
      );
      if (signedUrl) {
        window.open(signedUrl, "_blank", "noopener,noreferrer");
      } else {
        setErrorMsg("Tidak dapat membuka file bukti kehadiran.");
      }
    } finally {
      setOpeningProofId(null);
    }
  }

  function handleExportExcel() {
    const rows = records.map((r, index) => ({
      No: index + 1,
      NIM: r.nim,
      "Nama Lengkap": r.full_name,
      Fakultas: r.faculty_name,
      "Program Studi": `${r.degree} - ${r.prodi_name}`,
      Divisi: r.division,
      "Status Kehadiran": STATUS_BADGE[r.status].label,
      Metode: formatMethodLabel(r.method),
      "Jarak Lokasi (m)":
        r.distance_meters != null ? Math.round(r.distance_meters) : "-",
      "Status Verifikasi":
        r.verification_status === "approved"
          ? "Disetujui"
          : r.verification_status === "pending"
            ? "Menunggu"
            : r.verification_status === "rejected"
              ? "Ditolak"
              : "-",
      "Waktu Check-in": formatWibDateTime(r.checked_in_at),
      Catatan: r.notes ?? "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Absensi");

    const slug = event.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    XLSX.writeFile(
      workbook,
      `rekap-absensi-${slug || "kegiatan"}.xlsx`
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-genbi-blue">
              Detail Kehadiran Kegiatan
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-bi-navy">
              {event.title}
            </h2>
            <p className="text-xs text-slate-500">
              {formatWibDateRange(event.start_time, event.end_time)} ·{" "}
              {event.location}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || records.length === 0}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Unduh Rekap Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail kehadiran"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Filter Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "all", label: `Semua (${counts.all})` },
                { key: "hadir", label: `Hadir (${counts.hadir})` },
                { key: "izin", label: `Izin (${counts.izin})` },
                { key: "sakit", label: `Sakit (${counts.sakit})` },
                { key: "alpha", label: `Alpha (${counts.alpha})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  filter === tab.key
                    ? "bg-bi-navy text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {errorMsg}
            </p>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-genbi-blue" />
              <p className="mt-2 text-sm">Memuat daftar kehadiran...</p>
            </div>
          ) : filteredRecords.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              Tidak ada data peserta pada filter ini.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Anggota</th>
                    <th className="px-4 py-3">Divisi</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Metode &amp; Verifikasi</th>
                    <th className="px-4 py-3">Waktu / Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredRecords.map((row) => {
                    const badge = STATUS_BADGE[row.status];
                    return (
                      <tr key={row.user_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {row.full_name}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {row.nim}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {row.division}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {row.method ? (
                            <div className="space-y-0.5">
                              <p className="font-medium text-slate-800">
                                {formatMethodLabel(row.method)}
                              </p>
                              {row.distance_meters != null && (
                                <p className="text-[11px] text-slate-500">
                                  Jarak: {Math.round(row.distance_meters)} m
                                </p>
                              )}
                              <p className="text-[11px] text-slate-500">
                                {row.verification_status === "approved"
                                  ? "Disetujui"
                                  : row.verification_status === "pending"
                                    ? "Menunggu Verifikasi"
                                    : "Ditolak"}
                              </p>
                            </div>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          <p>{formatWibDateTime(row.checked_in_at)}</p>
                          {row.notes && (
                            <p className="mt-0.5 text-slate-500">
                              Catatan: {row.notes}
                            </p>
                          )}
                          {row.proof_url && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleViewProof(
                                  row.user_id,
                                  row.proof_url as string
                                )
                              }
                              disabled={openingProofId === row.user_id}
                              className="mt-1 inline-flex items-center gap-1 font-semibold text-genbi-blue hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>
                                {openingProofId === row.user_id
                                  ? "Membuka..."
                                  : "Lihat Bukti"}
                              </span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

