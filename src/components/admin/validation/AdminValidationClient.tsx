"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Eye,
  FileWarning,
  Loader2,
  Search,
  Share2,
  X,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSignedProofUrl, type ProofBucket } from "@/lib/image-upload";
import { formatWibDateTime } from "@/lib/event-helpers";
import {
  ACHIEVEMENT_LEVEL_LABELS,
  BUSYNESS_TYPE_LABELS,
  MEDSOS_PLATFORM_LABELS,
  formatPeriodMonthLabel,
  formatWibDateOnly,
} from "@/lib/portal-helpers";
import { ProofPreviewModal } from "@/components/shared/ProofPreviewModal";
import { toSafeErrorMessage, toSafeHttpUrl } from "@/lib/security-helpers";
import type { Tables, VerificationStatus } from "@/types/database";

type ProfileMini = Pick<
  Tables<"profiles">,
  "id" | "nim" | "full_name" | "division"
>;
type EventMini = Pick<
  Tables<"events">,
  "id" | "title" | "location" | "start_time"
>;
type TargetMini = Pick<
  Tables<"medsos_targets">,
  "id" | "account_name" | "account_handle" | "platform"
>;

type ValidationTab = "absensi" | "medsos" | "prestasi" | "kesibukan";
type FilterStatus = "pending" | "approved" | "rejected" | "all";

interface AdminValidationClientProps {
  currentAdminId: string;
  profiles: ProfileMini[];
  events: EventMini[];
  medsosTargets: TargetMini[];
  initialAttendances: Tables<"attendances">[];
  initialMedsosReports: Tables<"medsos_reports">[];
  initialAchievements: Tables<"achievements">[];
  initialBusyness: Tables<"busyness_records">[];
}

export function AdminValidationClient({
  currentAdminId,
  profiles,
  events,
  medsosTargets,
  initialAttendances,
  initialMedsosReports,
  initialAchievements,
  initialBusyness,
}: AdminValidationClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ValidationTab>("absensi");
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("pending");
  const [searchQuery, setSearchQuery] = useState("");

  const [attendances, setAttendances] =
    useState<Tables<"attendances">[]>(initialAttendances);
  const [medsosReports, setMedsosReports] =
    useState<Tables<"medsos_reports">[]>(initialMedsosReports);
  const [achievements, setAchievements] =
    useState<Tables<"achievements">[]>(initialAchievements);
  const [busynessList, setBusynessList] =
    useState<Tables<"busyness_records">[]>(initialBusyness);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal Pratinjau Bukti / PDF
  const [previewState, setPreviewState] = useState<{
    title: string;
    url: string | null;
    pathHint?: string | null;
  }>({ title: "", url: null });

  // Modal Tolak dengan Catatan Revisi
  const [rejectModal, setRejectModal] = useState<{
    table:
      | "attendances"
      | "medsos_reports"
      | "achievements"
      | "busyness_records";
    id: string;
    label: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles]
  );
  const eventMap = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev])),
    [events]
  );
  const targetMap = useMemo(
    () => new Map(medsosTargets.map((t) => [t.id, t])),
    [medsosTargets]
  );

  const pendingCounts = useMemo(
    () => ({
      absensi: attendances.filter((a) => a.verification_status === "pending")
        .length,
      medsos: medsosReports.filter((m) => m.verification_status === "pending")
        .length,
      prestasi: achievements.filter((a) => a.verification_status === "pending")
        .length,
      kesibukan: busynessList.filter((b) => b.verification_status === "pending")
        .length,
    }),
    [attendances, medsosReports, achievements, busynessList]
  );

  const totalPending =
    pendingCounts.absensi +
    pendingCounts.medsos +
    pendingCounts.prestasi +
    pendingCounts.kesibukan;

  const q = searchQuery.trim().toLowerCase();

  function matchesMemberAndStatus(
    userId: string,
    status: VerificationStatus,
    extraText: string
  ) {
    if (statusFilter !== "all" && status !== statusFilter) return false;
    if (!q) return true;
    const member = profileMap.get(userId);
    const haystack = [
      member?.full_name ?? "",
      member?.nim ?? "",
      member?.division ?? "",
      extraText,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  }

  const filteredAttendances = useMemo(
    () =>
      attendances.filter((item) => {
        const ev = eventMap.get(item.event_id);
        return matchesMemberAndStatus(
          item.user_id,
          item.verification_status,
          `${ev?.title ?? ""} ${item.status} ${item.notes ?? ""}`
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attendances, statusFilter, q, profileMap, eventMap]
  );

  const filteredMedsos = useMemo(
    () =>
      medsosReports.filter((item) => {
        const target = item.target_id ? targetMap.get(item.target_id) : null;
        return matchesMemberAndStatus(
          item.user_id,
          item.verification_status,
          `${item.platform} ${item.period_month} ${target?.account_name ?? ""} ${item.description ?? ""}`
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [medsosReports, statusFilter, q, profileMap, targetMap]
  );

  const filteredAchievements = useMemo(
    () =>
      achievements.filter((item) =>
        matchesMemberAndStatus(
          item.user_id,
          item.verification_status,
          `${item.title} ${item.organizer} ${item.rank_achieved}`
        )
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [achievements, statusFilter, q, profileMap]
  );

  const filteredBusyness = useMemo(
    () =>
      busynessList.filter((item) =>
        matchesMemberAndStatus(
          item.user_id,
          item.verification_status,
          `${item.type} ${item.institution_name} ${item.description ?? ""}`
        )
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busynessList, statusFilter, q, profileMap]
  );

  async function handlePreview(
    id: string,
    bucket: ProofBucket,
    title: string,
    path: string
  ) {
    setOpeningId(id);
    setFeedback(null);
    try {
      const supabase = createClient();
      const signedUrl = await getSignedProofUrl(supabase, bucket, path);
      if (!signedUrl) {
        setFeedback({
          type: "error",
          text: "File bukti gagal dimuat atau sudah tidak tersedia di penyimpanan.",
        });
        return;
      }
      setPreviewState({ title, url: signedUrl, pathHint: path });
    } finally {
      setOpeningId(null);
    }
  }

  async function applyVerification(
    table:
      | "attendances"
      | "medsos_reports"
      | "achievements"
      | "busyness_records",
    id: string,
    nextStatus: "approved" | "rejected",
    notes: string | null
  ) {
    setFeedback(null);
    setBusyId(id);
    try {
      const supabase = createClient();
      const verifiedAt = new Date().toISOString();

      const updatePayload = {
        verification_status: nextStatus,
        verified_by: currentAdminId,
        verified_at: verifiedAt,
        admin_notes: notes,
      };

      const { error } = await supabase
        .from(table)
        .update(updatePayload)
        .eq("id", id);

      if (error) throw error;

      if (table === "attendances") {
        setAttendances((prev) =>
          prev.map((row) =>
            row.id === id ? { ...row, ...updatePayload } : row
          )
        );
      } else if (table === "medsos_reports") {
        setMedsosReports((prev) =>
          prev.map((row) =>
            row.id === id ? { ...row, ...updatePayload } : row
          )
        );
      } else if (table === "achievements") {
        setAchievements((prev) =>
          prev.map((row) =>
            row.id === id ? { ...row, ...updatePayload } : row
          )
        );
      } else if (table === "busyness_records") {
        setBusynessList((prev) =>
          prev.map((row) =>
            row.id === id ? { ...row, ...updatePayload } : row
          )
        );
      }

      setFeedback({
        type: "success",
        text:
          nextStatus === "approved"
            ? "Pengajuan berhasil disetujui."
            : "Pengajuan ditolak dan catatan revisi telah disimpan.",
      });
      setRejectModal(null);
      setRejectReason("");
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal memperbarui status verifikasi."),
      });
    } finally {
      setBusyId(null);
    }
  }

  function renderStatusBadge(status: VerificationStatus) {
    if (status === "approved") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
          <CheckCircle2 className="h-3 w-3" />
          Disetujui
        </span>
      );
    }
    if (status === "rejected") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
          <XCircle className="h-3 w-3" />
          Ditolak
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
        <Clock className="h-3 w-3" />
        Menunggu Verifikasi
      </span>
    );
  }

  function renderMemberHeader(userId: string) {
    const member = profileMap.get(userId);
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
        <span className="font-bold text-slate-900">
          {member?.full_name ?? "Anggota"}
        </span>
        <span className="font-mono text-slate-500">
          ({member?.nim ?? "-"})
        </span>
        {member?.division && (
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-genbi-blue">
            {member.division}
          </span>
        )}
      </div>
    );
  }

  function renderActionButtons(
    table:
      | "attendances"
      | "medsos_reports"
      | "achievements"
      | "busyness_records",
    id: string,
    label: string,
    currentStatus: VerificationStatus
  ) {
    const isBusy = busyId === id;
    return (
      <div className="flex flex-wrap items-center gap-2">
        {currentStatus !== "rejected" && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setRejectModal({ table, id, label });
              setRejectReason("");
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Tolak</span>
          </button>
        )}
        {currentStatus !== "approved" && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void applyVerification(table, id, "approved", null)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            <span>Setujui</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
              <ClipboardCheck className="h-3.5 w-3.5 text-genbi-gold" />
              <span>Pusat Verifikasi Admin</span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
              Antrean Validasi Berkas &amp; Laporan
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Tinjau bukti surat izin/sakit, laporan medsos bulanan, sertifikat
              prestasi, dan kesibukan anggota melalui pratinjau aman.
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-center">
            <p className="text-[11px] font-medium text-amber-800">
              Total Antrean Pending
            </p>
            <p className="text-2xl font-extrabold text-amber-900">
              {totalPending}
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm lg:grid-cols-4">
        {[
          {
            key: "absensi" as const,
            label: "Absensi Manual",
            count: pendingCounts.absensi,
            icon: FileWarning,
          },
          {
            key: "medsos" as const,
            label: "Laporan Medsos",
            count: pendingCounts.medsos,
            icon: Share2,
          },
          {
            key: "prestasi" as const,
            label: "Prestasi",
            count: pendingCounts.prestasi,
            icon: Award,
          },
          {
            key: "kesibukan" as const,
            label: "Kesibukan",
            count: pendingCounts.kesibukan,
            icon: Briefcase,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                active
                  ? "bg-bi-navy text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  active
                    ? "bg-white/20 text-white"
                    : tab.count > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama anggota, NIM, divisi, atau judul..."
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3.5 pl-10 text-sm outline-none focus:border-genbi-blue focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { value: "pending", label: "Menunggu" },
              { value: "approved", label: "Disetujui" },
              { value: "rejected", label: "Ditolak" },
              { value: "all", label: "Semua" },
            ] as const
          ).map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatusFilter(f.value)}
              className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === f.value
                  ? "bg-bi-navy text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ABSENSI MANUAL */}
      {activeTab === "absensi" && (
        <section className="space-y-3">
          {filteredAttendances.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada pengajuan absensi manual pada filter ini.
            </div>
          ) : (
            filteredAttendances.map((item) => {
              const ev = eventMap.get(item.event_id);
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderStatusBadge(item.verification_status)}
                        <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-bi-navy">
                          {item.status} · {item.method}
                        </span>
                      </div>
                      {renderMemberHeader(item.user_id)}
                      <h3 className="text-sm font-bold text-slate-900">
                        {ev?.title ?? "Kegiatan"}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Diajukan {formatWibDateTime(item.checked_in_at)}
                      </p>
                      {item.notes && (
                        <p className="text-xs text-slate-700">
                          <span className="font-semibold">Alasan: </span>
                          {item.notes}
                        </p>
                      )}
                      {item.admin_notes && (
                        <p className="text-xs font-medium text-rose-700">
                          Catatan Revisi: {item.admin_notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      {item.proof_url && (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePreview(
                              item.id,
                              "attendance-proofs",
                              `Bukti Absensi: ${ev?.title ?? ""}`,
                              item.proof_url as string
                            )
                          }
                          disabled={openingId === item.id}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-bi-navy hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5 text-genbi-blue" />
                          <span>
                            {openingId === item.id
                              ? "Memuat..."
                              : "Pratinjau Bukti"}
                          </span>
                        </button>
                      )}
                      {renderActionButtons(
                        "attendances",
                        item.id,
                        `Absensi ${ev?.title ?? ""}`,
                        item.verification_status
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: LAPORAN MEDSOS */}
      {activeTab === "medsos" && (
        <section className="space-y-3">
          {filteredMedsos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada laporan media sosial pada filter ini.
            </div>
          ) : (
            filteredMedsos.map((item) => {
              const target = item.target_id
                ? targetMap.get(item.target_id)
                : null;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderStatusBadge(item.verification_status)}
                        <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-bi-navy">
                          {item.report_type === "wajib"
                            ? "Laporan Wajib"
                            : "Konten Pribadi"}{" "}
                          ·{" "}
                          {MEDSOS_PLATFORM_LABELS[item.platform] ??
                            item.platform}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {formatPeriodMonthLabel(item.period_month)}
                        </span>
                      </div>
                      {renderMemberHeader(item.user_id)}
                      <h3 className="text-sm font-bold text-slate-900">
                        {target
                          ? `${target.account_name} (${target.account_handle})`
                          : "Konten Keaktifan Pribadi"}
                      </h3>
                      {item.description && (
                        <p className="text-xs text-slate-700">
                          {item.description}
                        </p>
                      )}
                      {(() => {
                        const safePostUrl = toSafeHttpUrl(item.post_url);
                        if (!safePostUrl) return null;
                        return (
                          <a
                            href={safePostUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-genbi-blue hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Buka Tautan Postingan</span>
                          </a>
                        );
                      })()}
                      {item.admin_notes && (
                        <p className="text-xs font-medium text-rose-700">
                          Catatan Revisi: {item.admin_notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      {item.proof_url && (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePreview(
                              item.id,
                              "medsos-proofs",
                              `Bukti Medsos (${target?.account_name ?? item.platform})`,
                              item.proof_url as string
                            )
                          }
                          disabled={openingId === item.id}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-bi-navy hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5 text-genbi-blue" />
                          <span>
                            {openingId === item.id
                              ? "Memuat..."
                              : "Pratinjau Screenshot"}
                          </span>
                        </button>
                      )}
                      {renderActionButtons(
                        "medsos_reports",
                        item.id,
                        target?.account_name ?? "Laporan Medsos",
                        item.verification_status
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* TAB 3: PRESTASI */}
      {activeTab === "prestasi" && (
        <section className="space-y-3">
          {filteredAchievements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada pengajuan prestasi pada filter ini.
            </div>
          ) : (
            filteredAchievements.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {renderStatusBadge(item.verification_status)}
                      <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                        {ACHIEVEMENT_LEVEL_LABELS[item.level]}
                      </span>
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        {item.rank_achieved}
                      </span>
                    </div>
                    {renderMemberHeader(item.user_id)}
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {item.organizer} · {formatWibDateOnly(item.event_date)}
                    </p>
                    {item.admin_notes && (
                      <p className="text-xs font-medium text-rose-700">
                        Catatan Revisi: {item.admin_notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    <button
                      type="button"
                      onClick={() =>
                        void handlePreview(
                          item.id,
                          "certificates",
                          `Sertifikat: ${item.title}`,
                          item.certificate_url
                        )
                      }
                      disabled={openingId === item.id}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-bi-navy hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5 text-genbi-blue" />
                      <span>
                        {openingId === item.id
                          ? "Memuat..."
                          : "Pratinjau Sertifikat"}
                      </span>
                    </button>
                    {renderActionButtons(
                      "achievements",
                      item.id,
                      item.title,
                      item.verification_status
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 4: KESIBUKAN */}
      {activeTab === "kesibukan" && (
        <section className="space-y-3">
          {filteredBusyness.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada pengajuan kesibukan pada filter ini.
            </div>
          ) : (
            filteredBusyness.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {renderStatusBadge(item.verification_status)}
                      <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                        {BUSYNESS_TYPE_LABELS[item.type]}
                      </span>
                    </div>
                    {renderMemberHeader(item.user_id)}
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.institution_name}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {formatWibDateOnly(item.start_date)} –{" "}
                      {item.end_date
                        ? formatWibDateOnly(item.end_date)
                        : "Sekarang"}
                    </p>
                    {item.description && (
                      <p className="text-xs text-slate-700">
                        {item.description}
                      </p>
                    )}
                    {item.admin_notes && (
                      <p className="text-xs font-medium text-rose-700">
                        Catatan Revisi: {item.admin_notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    {item.proof_url && (
                      <button
                        type="button"
                        onClick={() =>
                          void handlePreview(
                            item.id,
                            "busyness-proofs",
                            `Bukti Kesibukan: ${item.institution_name}`,
                            item.proof_url as string
                          )
                        }
                        disabled={openingId === item.id}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-bi-navy hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5 text-genbi-blue" />
                        <span>
                          {openingId === item.id
                            ? "Memuat..."
                            : "Pratinjau Bukti"}
                        </span>
                      </button>
                    )}
                    {renderActionButtons(
                      "busyness_records",
                      item.id,
                      item.institution_name,
                      item.verification_status
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* Modal Tolak + Catatan Revisi */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-bi-navy">
                  Tolak &amp; Minta Revisi
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  {rejectModal.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rejectReason.trim()) return;
                void applyVerification(
                  rejectModal.table,
                  rejectModal.id,
                  "rejected",
                  rejectReason.trim()
                );
              }}
              className="mt-4 space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Catatan Revisi untuk Anggota *
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Contoh: Screenshot terpotong, silakan unggah ulang bukti yang menampilkan komentar dan username akun Anda."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyId === rejectModal.id || !rejectReason.trim()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {busyId === rejectModal.id && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Simpan Penolakan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ProofPreviewModal
        title={previewState.title}
        url={previewState.url}
        pathHint={previewState.pathHint}
        onClose={() => setPreviewState({ title: "", url: null })}
      />
    </div>
  );
}

