"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Share2,
  Upload,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSignedProofUrl, uploadProofFile } from "@/lib/image-upload";
import {
  MEDSOS_PLATFORM_LABELS,
  MEDSOS_PLATFORMS,
  formatPeriodMonthLabel,
  formatWibDateOnly,
} from "@/lib/portal-helpers";
import { ProofPreviewModal } from "@/components/shared/ProofPreviewModal";
import { toSafeErrorMessage, toSafeHttpUrl } from "@/lib/security-helpers";
import type { MedsosPlatform, Tables } from "@/types/database";

interface MemberMedsosClientProps {
  userId: string;
  isInactive: boolean;
  defaultPeriodMonth: string;
  targets: Tables<"medsos_targets">[];
  initialReports: Tables<"medsos_reports">[];
}

export function MemberMedsosClient({
  userId,
  isInactive,
  defaultPeriodMonth,
  targets,
  initialReports,
}: MemberMedsosClientProps) {
  const router = useRouter();
  const [periodMonth, setPeriodMonth] = useState(defaultPeriodMonth);
  const [activeTab, setActiveTab] = useState<"wajib" | "pribadi">("wajib");
  const [reports, setReports] =
    useState<Tables<"medsos_reports">[]>(initialReports);

  // State form unggah laporan wajib (berdasarkan target_id yang dibuka)
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);
  const [wajibFile, setWajibFile] = useState<File | null>(null);
  const [wajibNotes, setWajibNotes] = useState("");
  const [wajibLoading, setWajibLoading] = useState(false);

  // State form keaktifan pribadi (buat baru atau kirim ulang yang ditolak)
  const [editingPribadiId, setEditingPribadiId] = useState<string | null>(null);
  const [pribadiPlatform, setPribadiPlatform] =
    useState<MedsosPlatform>("instagram");
  const [pribadiPostUrl, setPribadiPostUrl] = useState("");
  const [pribadiDescription, setPribadiDescription] = useState("");
  const [pribadiFile, setPribadiFile] = useState<File | null>(null);
  const [pribadiLoading, setPribadiLoading] = useState(false);

  // Umpan balik & Pratinjau
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [previewState, setPreviewState] = useState<{
    title: string;
    url: string | null;
    pathHint?: string | null;
  }>({ title: "", url: null });
  const [openingPreviewId, setOpeningPreviewId] = useState<string | null>(null);

  const monthReports = useMemo(
    () => reports.filter((r) => r.period_month === periodMonth),
    [reports, periodMonth]
  );

  const wajibByTargetId = useMemo(() => {
    const map = new Map<string, Tables<"medsos_reports">>();
    for (const r of monthReports) {
      if (r.report_type === "wajib" && r.target_id && !map.has(r.target_id)) {
        map.set(r.target_id, r);
      }
    }
    return map;
  }, [monthReports]);

  const pribadiReports = useMemo(
    () => monthReports.filter((r) => r.report_type === "pribadi"),
    [monthReports]
  );

  const summaryStats = useMemo(() => {
    let submitted = 0;
    let approved = 0;
    let rejected = 0;

    for (const target of targets) {
      const rep = wajibByTargetId.get(target.id);
      if (!rep) continue;
      if (rep.verification_status === "approved") {
        approved += 1;
        submitted += 1;
      } else if (rep.verification_status === "pending") {
        submitted += 1;
      } else if (rep.verification_status === "rejected") {
        rejected += 1;
      }
    }

    return {
      totalTargets: targets.length,
      submitted,
      approved,
      rejected,
      pribadiCount: pribadiReports.length,
    };
  }, [targets, wajibByTargetId, pribadiReports.length]);

  async function handleOpenPreview(
    reportId: string,
    title: string,
    proofPath: string
  ) {
    setOpeningPreviewId(reportId);
    setFeedback(null);
    try {
      const supabase = createClient();
      const signedUrl = await getSignedProofUrl(
        supabase,
        "medsos-proofs",
        proofPath
      );
      if (!signedUrl) {
        setFeedback({
          type: "error",
          text: "Gagal memuat pratinjau gambar bukti dari penyimpanan.",
        });
        return;
      }
      setPreviewState({ title, url: signedUrl, pathHint: proofPath });
    } finally {
      setOpeningPreviewId(null);
    }
  }

  function openWajibUpload(
    targetId: string,
    existing?: Tables<"medsos_reports">
  ) {
    setActiveTargetId(targetId);
    setWajibFile(null);
    setWajibNotes(existing?.description ?? "");
    setFeedback(null);
  }

  async function handleSubmitWajib(
    e: React.FormEvent,
    target: Tables<"medsos_targets">,
    existingReport?: Tables<"medsos_reports">
  ) {
    e.preventDefault();
    setFeedback(null);

    if (isInactive) {
      setFeedback({
        type: "error",
        text: "Akun berstatus nonaktif tidak dapat mengirim laporan baru.",
      });
      return;
    }

    if (!wajibFile) {
      setFeedback({
        type: "error",
        text: "Pilih tangkapan layar (screenshot) bukti interaksi terlebih dahulu.",
      });
      return;
    }

    setWajibLoading(true);
    try {
      const supabase = createClient();
      const uploaded = await uploadProofFile(supabase, {
        bucket: "medsos-proofs",
        userId,
        file: wajibFile,
        allowPdf: false,
      });

      if (
        existingReport &&
        (existingReport.verification_status === "rejected" ||
          existingReport.verification_status === "pending")
      ) {
        const { data, error } = await supabase
          .from("medsos_reports")
          .update({
            proof_url: uploaded.path,
            description: wajibNotes.trim() || null,
            verification_status: "pending",
            admin_notes: null,
          })
          .eq("id", existingReport.id)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) {
          throw error;
        }

        setReports((prev) =>
          prev.map((item) => (item.id === data.id ? data : item))
        );
      } else {
        const { data, error } = await supabase
          .from("medsos_reports")
          .insert({
            user_id: userId,
            period_month: periodMonth,
            report_type: "wajib",
            target_id: target.id,
            platform: target.platform,
            proof_url: uploaded.path,
            description: wajibNotes.trim() || null,
            verification_status: "pending",
          })
          .select("*")
          .single();

        if (error) {
          throw error;
        }

        setReports((prev) => [data, ...prev]);
      }

      setActiveTargetId(null);
      setWajibFile(null);
      setWajibNotes("");
      setFeedback({
        type: "success",
        text: `Bukti laporan ${target.account_name} (${formatPeriodMonthLabel(periodMonth)}) berhasil diunggah dan menunggu verifikasi admin.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(
          err,
          "Terjadi kesalahan saat mengunggah laporan medsos."
        ),
      });
    } finally {
      setWajibLoading(false);
    }
  }

  function startEditPribadi(item: Tables<"medsos_reports">) {
    setEditingPribadiId(item.id);
    const plat = MEDSOS_PLATFORMS.includes(item.platform as MedsosPlatform)
      ? (item.platform as MedsosPlatform)
      : "lainnya";
    setPribadiPlatform(plat);
    setPribadiPostUrl(item.post_url ?? "");
    setPribadiDescription(item.description ?? "");
    setPribadiFile(null);
    setFeedback(null);
  }

  function cancelEditPribadi() {
    setEditingPribadiId(null);
    setPribadiPlatform("instagram");
    setPribadiPostUrl("");
    setPribadiDescription("");
    setPribadiFile(null);
  }

  async function handleSubmitPribadi(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (isInactive) {
      setFeedback({
        type: "error",
        text: "Akun berstatus nonaktif tidak dapat mengirim laporan baru.",
      });
      return;
    }

    const cleanUrl = pribadiPostUrl.trim();
    if (!/^https?:\/\/\S+$/i.test(cleanUrl)) {
      setFeedback({
        type: "error",
        text: "Masukkan URL postingan yang valid (diawali http:// atau https://).",
      });
      return;
    }

    if (!pribadiDescription.trim()) {
      setFeedback({
        type: "error",
        text: "Isi deskripsi singkat konten pribadi Anda.",
      });
      return;
    }

    setPribadiLoading(true);
    try {
      const supabase = createClient();
      let proofPath: string | null = null;

      if (pribadiFile) {
        const uploaded = await uploadProofFile(supabase, {
          bucket: "medsos-proofs",
          userId,
          file: pribadiFile,
          allowPdf: false,
        });
        proofPath = uploaded.path;
      }

      if (editingPribadiId) {
        const existing = reports.find((r) => r.id === editingPribadiId);
        const { data, error } = await supabase
          .from("medsos_reports")
          .update({
            platform: pribadiPlatform,
            post_url: cleanUrl,
            description: pribadiDescription.trim(),
            proof_url: proofPath ?? existing?.proof_url ?? null,
            verification_status: "pending",
            admin_notes: null,
          })
          .eq("id", editingPribadiId)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) {
          throw error;
        }

        setReports((prev) =>
          prev.map((item) => (item.id === data.id ? data : item))
        );
        setFeedback({
          type: "success",
          text: "Laporan keaktifan pribadi berhasil diperbarui dan dikirim ulang untuk verifikasi.",
        });
      } else {
        const { data, error } = await supabase
          .from("medsos_reports")
          .insert({
            user_id: userId,
            period_month: periodMonth,
            report_type: "pribadi",
            platform: pribadiPlatform,
            post_url: cleanUrl,
            proof_url: proofPath,
            description: pribadiDescription.trim(),
            verification_status: "pending",
          })
          .select("*")
          .single();

        if (error) {
          throw error;
        }

        setReports((prev) => [data, ...prev]);
        setFeedback({
          type: "success",
          text: "Tautan konten keaktifan pribadi berhasil ditambahkan dan menunggu verifikasi admin.",
        });
      }

      cancelEditPribadi();
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(
          err,
          "Gagal menyimpan laporan keaktifan pribadi."
        ),
      });
    } finally {
      setPribadiLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Filter Periode */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-genbi-blue">
              <Share2 className="h-3.5 w-3.5" />
              <span>Modul Media Sosial</span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
              Laporan Media Sosial Bulanan
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Unggah bukti interaksi akun resmi BI/GenBI dan laporkan konten
              pribadi Anda untuk periode{" "}
              <span className="font-semibold text-bi-navy">
                {formatPeriodMonthLabel(periodMonth)}
              </span>
              .
            </p>
          </div>

          <div className="shrink-0">
            <label
              htmlFor="medsos-period-month"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600"
            >
              <Calendar className="h-3.5 w-3.5 text-genbi-blue" />
              <span>Periode Bulan</span>
            </label>
            <input
              id="medsos-period-month"
              type="month"
              value={periodMonth}
              onChange={(e) => {
                if (e.target.value) {
                  setPeriodMonth(e.target.value);
                  setActiveTargetId(null);
                  cancelEditPribadi();
                }
              }}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-bi-navy outline-none focus:border-genbi-blue focus:bg-white sm:w-48"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-500">
              Wajib Terisi
            </p>
            <p className="mt-1 text-lg font-extrabold text-bi-navy">
              {summaryStats.submitted} / {summaryStats.totalTargets}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-[11px] font-medium text-emerald-700">
              Wajib Disetujui
            </p>
            <p className="mt-1 text-lg font-extrabold text-emerald-800">
              {summaryStats.approved}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3">
            <p className="text-[11px] font-medium text-rose-700">
              Perlu Unggah Ulang
            </p>
            <p className="mt-1 text-lg font-extrabold text-rose-800">
              {summaryStats.rejected}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
            <p className="text-[11px] font-medium text-genbi-blue">
              Konten Pribadi
            </p>
            <p className="mt-1 text-lg font-extrabold text-bi-navy">
              {summaryStats.pribadiCount}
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

      {/* Tab Navigation */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("wajib")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "wajib"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span>Laporan Wajib ({targets.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("pribadi")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "pribadi"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Link2 className="h-4 w-4 shrink-0" />
          <span>Keaktifan Pribadi ({pribadiReports.length})</span>
        </button>
      </div>

      {/* TAB 1: LAPORAN WAJIB */}
      {activeTab === "wajib" && (
        <section className="space-y-3">
          {targets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Belum ada daftar akun medsos wajib yang diaktifkan oleh admin.
            </div>
          ) : (
            targets.map((target) => {
              const existing = wajibByTargetId.get(target.id);
              const isFormOpen = activeTargetId === target.id;
              const status = existing?.verification_status;

              return (
                <article
                  key={target.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-bi-navy">
                          {MEDSOS_PLATFORM_LABELS[target.platform] ??
                            target.platform}
                        </span>
                        {!existing && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            Belum Lapor
                          </span>
                        )}
                        {status === "pending" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                            <Clock className="h-3 w-3" />
                            Menunggu Verifikasi
                          </span>
                        )}
                        {status === "approved" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            Disetujui
                          </span>
                        )}
                        {status === "rejected" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
                            <XCircle className="h-3 w-3" />
                            Ditolak
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 text-base font-bold text-slate-900">
                        {target.account_name}
                      </h2>
                      <p className="text-xs font-semibold text-genbi-blue">
                        {target.account_handle}
                      </p>
                      {target.instruction && (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {target.instruction}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      {(() => {
                        const safeAccountUrl = toSafeHttpUrl(
                          target.account_url
                        );
                        if (!safeAccountUrl) return null;
                        return (
                          <a
                            href={safeAccountUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Buka Akun</span>
                          </a>
                        );
                      })()}

                      {existing?.proof_url && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenPreview(
                              existing.id,
                              `Bukti ${target.account_name}`,
                              existing.proof_url as string
                            )
                          }
                          disabled={openingPreviewId === existing.id}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-bi-navy hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5 text-genbi-blue" />
                          <span>
                            {openingPreviewId === existing.id
                              ? "Memuat..."
                              : "Lihat Bukti"}
                          </span>
                        </button>
                      )}

                      {!existing && !isInactive && (
                        <button
                          type="button"
                          onClick={() => openWajibUpload(target.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-bi-navy px-4 py-2 text-xs font-semibold text-white hover:bg-genbi-blue"
                        >
                          <Upload className="h-3.5 w-3.5 text-genbi-gold" />
                          <span>Unggah Bukti</span>
                        </button>
                      )}

                      {status === "rejected" && !isInactive && (
                        <button
                          type="button"
                          onClick={() => openWajibUpload(target.id, existing)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Unggah Ulang</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {status === "rejected" && existing?.admin_notes && (
                    <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      <span className="font-bold">Catatan Revisi Admin: </span>
                      <span>{existing.admin_notes}</span>
                    </div>
                  )}

                  {isFormOpen && (
                    <form
                      onSubmit={(e) => void handleSubmitWajib(e, target, existing)}
                      className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4"
                    >
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Screenshot Bukti Interaksi (JPG / PNG / WEBP) *
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          required
                          onChange={(e) =>
                            setWajibFile(e.target.files?.[0] ?? null)
                          }
                          className="block w-full text-xs text-slate-600 file:mr-3 file:min-h-[38px] file:rounded-lg file:border-0 file:bg-bi-navy file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-genbi-blue"
                        />
                        <p className="mt-1 text-[11px] text-slate-500">
                          Gambar akan dikompres otomatis maksimal 400KB sebelum
                          diunggah.
                        </p>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Catatan Tambahan (Opsional)
                        </label>
                        <input
                          type="text"
                          value={wajibNotes}
                          onChange={(e) => setWajibNotes(e.target.value)}
                          placeholder="Contoh: Follow + like + komentar di postingan terbaru"
                          className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-genbi-blue"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveTargetId(null)}
                          className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={wajibLoading}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-bi-navy px-4 py-2 text-xs font-semibold text-white hover:bg-genbi-blue disabled:opacity-60"
                        >
                          {wajibLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {wajibLoading
                              ? "Mengunggah..."
                              : existing
                                ? "Kirim Ulang Bukti"
                                : "Kirim Laporan"}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: KEAKTIFAN PRIBADI */}
      {activeTab === "pribadi" && (
        <div className="space-y-5">
          {!isInactive && (
            <form
              onSubmit={(e) => void handleSubmitPribadi(e)}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
                  <Plus className="h-4 w-4 text-genbi-blue" />
                  <span>
                    {editingPribadiId
                      ? "Perbaiki Laporan Konten Pribadi"
                      : "Tambah Tautan Konten Pribadi"}
                  </span>
                </h2>
                {editingPribadiId && (
                  <button
                    type="button"
                    onClick={cancelEditPribadi}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Platform *
                  </label>
                  <select
                    value={pribadiPlatform}
                    onChange={(e) =>
                      setPribadiPlatform(e.target.value as MedsosPlatform)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  >
                    {MEDSOS_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {MEDSOS_PLATFORM_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    URL Postingan *
                  </label>
                  <input
                    type="url"
                    required
                    value={pribadiPostUrl}
                    onChange={(e) => setPribadiPostUrl(e.target.value)}
                    placeholder="https://www.instagram.com/p/..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Deskripsi Singkat Konten *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={pribadiDescription}
                    onChange={(e) => setPribadiDescription(e.target.value)}
                    placeholder="Contoh: Reels edukasi QRIS & Cinta Bangga Paham Rupiah di UMP"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Screenshot Pendukung (Opsional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setPribadiFile(e.target.files?.[0] ?? null)
                    }
                    className="block w-full text-xs text-slate-600 file:mr-3 file:min-h-[38px] file:rounded-lg file:border-0 file:bg-slate-100 file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-bi-navy hover:file:bg-slate-200"
                  />
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={pribadiLoading}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
                >
                  {pribadiLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4 text-genbi-gold" />
                  )}
                  <span>
                    {pribadiLoading
                      ? "Menyimpan..."
                      : editingPribadiId
                        ? "Kirim Ulang Laporan"
                        : "Simpan Keaktifan Pribadi"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Riwayat Keaktifan Pribadi */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-bi-navy">
                Riwayat Konten Pribadi ({formatPeriodMonthLabel(periodMonth)})
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {pribadiReports.length} tautan
              </span>
            </div>

            {pribadiReports.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Belum ada tautan konten pribadi untuk bulan ini.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {pribadiReports.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-bi-navy">
                          {MEDSOS_PLATFORM_LABELS[item.platform] ??
                            item.platform}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {formatWibDateOnly(item.created_at)}
                        </span>
                      </div>

                      {item.verification_status === "approved" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Disetujui
                        </span>
                      )}
                      {item.verification_status === "pending" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                          <Clock className="h-3 w-3" />
                          Menunggu Verifikasi
                        </span>
                      )}
                      {item.verification_status === "rejected" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-200">
                          <XCircle className="h-3 w-3" />
                          Ditolak
                        </span>
                      )}
                    </div>

                    {item.description && (
                      <p className="mt-2 text-sm font-medium text-slate-800">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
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
                            <span>Buka Postingan</span>
                          </a>
                        );
                      })()}

                      {item.proof_url && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleOpenPreview(
                              item.id,
                              `Bukti Konten ${item.platform}`,
                              item.proof_url as string
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-bi-navy hover:underline"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Lihat Screenshot</span>
                        </button>
                      )}

                      {item.verification_status === "rejected" && !isInactive && (
                        <button
                          type="button"
                          onClick={() => startEditPribadi(item)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Perbaiki &amp; Kirim Ulang</span>
                        </button>
                      )}
                    </div>

                    {item.verification_status === "rejected" && item.admin_notes && (
                      <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                        <span className="font-bold">Catatan Admin: </span>
                        {item.admin_notes}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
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

