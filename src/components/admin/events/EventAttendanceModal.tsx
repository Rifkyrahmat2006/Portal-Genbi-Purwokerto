"use client";

import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  X,
} from "lucide-react";
import { getEventAttendanceData, markPresent } from "@/server/actions/admin";
import { Toast } from "@/components/shared/Toast";
import type { CampusAccess } from "@/lib/campus-access";
import { getProofUrl } from "@/lib/image-upload";
import { ProofPreviewModal } from "@/components/shared/ProofPreviewModal";
import { formatWibDateRange, formatWibDateTime } from "@/lib/event-helpers";
import type { AdminEventRow } from "@/components/admin/events/EventFormModal";
import type {
  AttendanceMethod,
  AttendanceStatus,
  VerificationStatus,
} from "@/types/database";

interface EventAttendanceModalProps {
  event: AdminEventRow;
  access: CampusAccess;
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
  admin_notes: string | null;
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
  access,
  onClose,
}: EventAttendanceModalProps) {
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  // Diambil sekali saat dibuka; server tetap memeriksa waktunya
  const [started] = useState(() => Date.parse(event.start_time) <= Date.now());
  const canMark = (row: MemberAttendanceRecord) =>
    access.canMarkAttendance &&
    started &&
    row.user_id !== access.userId &&
    !(row.status === "hadir" && row.verification_status === "approved");
  const [records, setRecords] = useState<MemberAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDetails() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await getEventAttendanceData(event.id);

        if (cancelled) return;

        if (!result.ok) {
          setErrorMsg(result.error);
          return;
        }

        const attendanceMap = new Map(
          result.data.records.map((att) => [att.user_id, att])
        );
        const specificIds = new Set(
          result.data.targets.map((t) => t.user_id)
        );

        const targetMembers = result.data.members.filter((member) => {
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
            admin_notes: att ? att.admin_notes : null,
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

  async function handleMarkPresent(row: MemberAttendanceRecord) {
    const reason = window.prompt(`Tandai ${row.full_name} HADIR secara manual.\nTulis alasannya:`, "");
    if (!reason?.trim()) return;
    setBusyUserId(row.user_id);
    setFeedback(null);
    try {
      const result = await markPresent({ eventId: event.id, userId: row.user_id, reason });
      if (!result.ok) {
        setFeedback({ type: "error", text: result.error });
        return;
      }
      const saved = result.data;
      setRecords((prev) =>
        prev.map((item) =>
          item.user_id === row.user_id
            ? {
                ...item,
                status: saved.status,
                method: saved.method,
                verification_status: saved.verification_status,
                checked_in_at: saved.checked_in_at,
                admin_notes: saved.admin_notes,
              }
            : item
        )
      );
      setFeedback({ type: "success", text: `${row.full_name} dicatat hadir.` });
    } catch {
      setFeedback({ type: "error", text: "Terjadi gangguan jaringan. Silakan coba lagi." });
    } finally {
      setBusyUserId(null);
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
      "Catatan Admin": r.admin_notes ?? "-",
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
                          {canMark(row) && (
                            <button
                              type="button"
                              disabled={busyUserId !== null}
                              onClick={() => void handleMarkPresent(row)}
                              className="mt-1.5 inline-flex min-h-[36px] items-center whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                            >
                              {busyUserId === row.user_id ? "Menyimpan..." : "Tandai Hadir"}
                            </button>
                          )}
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
                        <td className="min-w-[220px] px-4 py-3 text-xs text-slate-600">
                          <p>{formatWibDateTime(row.checked_in_at)}</p>
                          {row.notes && (
                            <p className="mt-0.5 text-slate-500">
                              Catatan: {row.notes}
                            </p>
                          )}
                          {row.admin_notes && (
                            <p className="mt-0.5 text-slate-500">{row.admin_notes}</p>
                          )}
                          {row.proof_url && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreview(row.proof_url)
                              }
                              className="mt-1 inline-flex items-center gap-1 font-semibold text-genbi-blue hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>
                                Lihat Bukti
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
      {feedback && <Toast type={feedback.type} message={feedback.text} onClose={() => setFeedback(null)} />}
      <ProofPreviewModal
        title="Bukti Kehadiran"
        url={preview ? getProofUrl("attendance-proofs", preview) : null}
        pathHint={preview}
        onClose={() => setPreview(null)}
      />
    </div>
  );
}

