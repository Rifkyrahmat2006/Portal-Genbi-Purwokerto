"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  Upload,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSignedProofUrl, uploadProofFile } from "@/lib/image-upload";
import {
  ACHIEVEMENT_LEVELS,
  ACHIEVEMENT_LEVEL_LABELS,
  BUSYNESS_TYPES,
  BUSYNESS_TYPE_LABELS,
  formatWibDateOnly,
} from "@/lib/portal-helpers";
import { ProofPreviewModal } from "@/components/shared/ProofPreviewModal";
import { toSafeErrorMessage } from "@/lib/security-helpers";
import type {
  AchievementLevel,
  BusynessType,
  Tables,
} from "@/types/database";

interface MemberTrackingClientProps {
  userId: string;
  isInactive: boolean;
  todayWib: string;
  initialAchievements: Tables<"achievements">[];
  initialBusyness: Tables<"busyness_records">[];
}

export function MemberTrackingClient({
  userId,
  isInactive,
  todayWib,
  initialAchievements,
  initialBusyness,
}: MemberTrackingClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"prestasi" | "kesibukan">(
    "prestasi"
  );
  const [achievements, setAchievements] =
    useState<Tables<"achievements">[]>(initialAchievements);
  const [busynessList, setBusynessList] =
    useState<Tables<"busyness_records">[]>(initialBusyness);

  // State form Prestasi
  const [editingAchievementId, setEditingAchievementId] = useState<
    string | null
  >(null);
  const [achTitle, setAchTitle] = useState("");
  const [achOrganizer, setAchOrganizer] = useState("");
  const [achLevel, setAchLevel] = useState<AchievementLevel>("universitas");
  const [achRank, setAchRank] = useState("");
  const [achDate, setAchDate] = useState(todayWib);
  const [achFile, setAchFile] = useState<File | null>(null);
  const [achLoading, setAchLoading] = useState(false);

  // State form Kesibukan
  const [editingBusynessId, setEditingBusynessId] = useState<string | null>(
    null
  );
  const [busyType, setBusyType] = useState<BusynessType>("magang");
  const [busyInstitution, setBusyInstitution] = useState("");
  const [busyStartDate, setBusyStartDate] = useState(todayWib);
  const [busyEndDate, setBusyEndDate] = useState("");
  const [busyDescription, setBusyDescription] = useState("");
  const [busyFile, setBusyFile] = useState<File | null>(null);
  const [busyLoading, setBusyLoading] = useState(false);

  // Feedback & Pratinjau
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

  const summary = useMemo(() => {
    const approvedAch = achievements.filter(
      (a) => a.verification_status === "approved"
    ).length;
    const pendingTotal =
      achievements.filter((a) => a.verification_status === "pending").length +
      busynessList.filter((b) => b.verification_status === "pending").length;
    const activeBusyness = busynessList.filter(
      (b) =>
        b.verification_status !== "rejected" &&
        (!b.end_date || b.end_date >= todayWib)
    ).length;

    return { approvedAch, pendingTotal, activeBusyness };
  }, [achievements, busynessList, todayWib]);

  async function handleOpenPreview(
    itemId: string,
    bucket: "certificates" | "busyness-proofs",
    title: string,
    path: string
  ) {
    setOpeningPreviewId(itemId);
    setFeedback(null);
    try {
      const supabase = createClient();
      const signedUrl = await getSignedProofUrl(supabase, bucket, path);
      if (!signedUrl) {
        setFeedback({
          type: "error",
          text: "Gagal memuat dokumen pratinjau dari penyimpanan.",
        });
        return;
      }
      setPreviewState({ title, url: signedUrl, pathHint: path });
    } finally {
      setOpeningPreviewId(null);
    }
  }

  function startEditAchievement(item: Tables<"achievements">) {
    setEditingAchievementId(item.id);
    setAchTitle(item.title);
    setAchOrganizer(item.organizer);
    setAchLevel(item.level);
    setAchRank(item.rank_achieved);
    setAchDate(item.event_date);
    setAchFile(null);
    setFeedback(null);
  }

  function resetAchievementForm() {
    setEditingAchievementId(null);
    setAchTitle("");
    setAchOrganizer("");
    setAchLevel("universitas");
    setAchRank("");
    setAchDate(todayWib);
    setAchFile(null);
  }

  async function handleSubmitAchievement(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (isInactive) {
      setFeedback({
        type: "error",
        text: "Akun berstatus nonaktif tidak dapat menambah data prestasi.",
      });
      return;
    }

    if (!achTitle.trim() || !achOrganizer.trim() || !achRank.trim() || !achDate) {
      setFeedback({
        type: "error",
        text: "Lengkapi seluruh data prestasi yang wajib diisi.",
      });
      return;
    }

    if (!editingAchievementId && !achFile) {
      setFeedback({
        type: "error",
        text: "Unggah sertifikat atau piagam prestasi (JPG/PNG/PDF).",
      });
      return;
    }

    setAchLoading(true);
    try {
      const supabase = createClient();
      let certPath: string | null = null;

      if (achFile) {
        const uploaded = await uploadProofFile(supabase, {
          bucket: "certificates",
          userId,
          file: achFile,
          allowPdf: true,
        });
        certPath = uploaded.path;
      }

      if (editingAchievementId) {
        const existing = achievements.find((a) => a.id === editingAchievementId);
        const { data, error } = await supabase
          .from("achievements")
          .update({
            title: achTitle.trim(),
            organizer: achOrganizer.trim(),
            level: achLevel,
            rank_achieved: achRank.trim(),
            event_date: achDate,
            certificate_url: certPath ?? existing?.certificate_url ?? "",
            verification_status: "pending",
            admin_notes: null,
          })
          .eq("id", editingAchievementId)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) throw error;
        setAchievements((prev) =>
          prev.map((a) => (a.id === data.id ? data : a))
        );
        setFeedback({
          type: "success",
          text: "Data prestasi diperbarui dan dikirim ulang untuk verifikasi admin.",
        });
      } else {
        const { data, error } = await supabase
          .from("achievements")
          .insert({
            user_id: userId,
            title: achTitle.trim(),
            organizer: achOrganizer.trim(),
            level: achLevel,
            rank_achieved: achRank.trim(),
            event_date: achDate,
            certificate_url: certPath as string,
            verification_status: "pending",
          })
          .select("*")
          .single();

        if (error) throw error;
        setAchievements((prev) => [data, ...prev]);
        setFeedback({
          type: "success",
          text: "Prestasi berhasil disimpan dan menunggu verifikasi admin.",
        });
      }

      resetAchievementForm();
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(
          err,
          "Terjadi kesalahan saat menyimpan data prestasi."
        ),
      });
    } finally {
      setAchLoading(false);
    }
  }

  function startEditBusyness(item: Tables<"busyness_records">) {
    setEditingBusynessId(item.id);
    setBusyType(item.type);
    setBusyInstitution(item.institution_name);
    setBusyStartDate(item.start_date);
    setBusyEndDate(item.end_date ?? "");
    setBusyDescription(item.description ?? "");
    setBusyFile(null);
    setFeedback(null);
  }

  function resetBusynessForm() {
    setEditingBusynessId(null);
    setBusyType("magang");
    setBusyInstitution("");
    setBusyStartDate(todayWib);
    setBusyEndDate("");
    setBusyDescription("");
    setBusyFile(null);
  }

  async function handleSubmitBusyness(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (isInactive) {
      setFeedback({
        type: "error",
        text: "Akun berstatus nonaktif tidak dapat menambah data kesibukan.",
      });
      return;
    }

    if (!busyInstitution.trim() || !busyStartDate) {
      setFeedback({
        type: "error",
        text: "Nama instansi/kegiatan dan tanggal mulai wajib diisi.",
      });
      return;
    }

    if (busyEndDate && busyEndDate < busyStartDate) {
      setFeedback({
        type: "error",
        text: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.",
      });
      return;
    }

    setBusyLoading(true);
    try {
      const supabase = createClient();
      let proofPath: string | null = null;

      if (busyFile) {
        const uploaded = await uploadProofFile(supabase, {
          bucket: "busyness-proofs",
          userId,
          file: busyFile,
          allowPdf: true,
        });
        proofPath = uploaded.path;
      }

      if (editingBusynessId) {
        const existing = busynessList.find((b) => b.id === editingBusynessId);
        const { data, error } = await supabase
          .from("busyness_records")
          .update({
            type: busyType,
            institution_name: busyInstitution.trim(),
            start_date: busyStartDate,
            end_date: busyEndDate || null,
            description: busyDescription.trim() || null,
            proof_url: proofPath ?? existing?.proof_url ?? null,
            verification_status: "pending",
            admin_notes: null,
          })
          .eq("id", editingBusynessId)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) throw error;
        setBusynessList((prev) =>
          prev.map((b) => (b.id === data.id ? data : b))
        );
        setFeedback({
          type: "success",
          text: "Data kesibukan diperbarui dan dikirim ulang untuk verifikasi admin.",
        });
      } else {
        const { data, error } = await supabase
          .from("busyness_records")
          .insert({
            user_id: userId,
            type: busyType,
            institution_name: busyInstitution.trim(),
            start_date: busyStartDate,
            end_date: busyEndDate || null,
            description: busyDescription.trim() || null,
            proof_url: proofPath,
            verification_status: "pending",
          })
          .select("*")
          .single();

        if (error) throw error;
        setBusynessList((prev) => [data, ...prev]);
        setFeedback({
          type: "success",
          text: "Data kesibukan berhasil disimpan dan menunggu verifikasi admin.",
        });
      }

      resetBusynessForm();
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(
          err,
          "Terjadi kesalahan saat menyimpan data kesibukan."
        ),
      });
    } finally {
      setBusyLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Ringkasan */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
          <Award className="h-3.5 w-3.5 text-genbi-gold" />
          <span>Tracking Mahasiswa</span>
        </div>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
          Prestasi &amp; Kesibukan Anggota
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Catat capaian lomba/kompetisi untuk poin keaktifan serta aktivitas luar
          organisasi (Magang, KKN, Kerja) sebagai informasi jadwal bagi pengurus.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-[11px] font-medium text-emerald-700">
              Prestasi Sah
            </p>
            <p className="mt-1 text-lg font-extrabold text-emerald-800">
              {summary.approvedAch}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
            <p className="text-[11px] font-medium text-genbi-blue">
              Kesibukan Aktif
            </p>
            <p className="mt-1 text-lg font-extrabold text-bi-navy">
              {summary.activeBusyness}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <p className="text-[11px] font-medium text-amber-800">
              Menunggu Review
            </p>
            <p className="mt-1 text-lg font-extrabold text-amber-900">
              {summary.pendingTotal}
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

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("prestasi")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "prestasi"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Award className="h-4 w-4 shrink-0" />
          <span>Prestasi ({achievements.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("kesibukan")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "kesibukan"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Briefcase className="h-4 w-4 shrink-0" />
          <span>Kesibukan ({busynessList.length})</span>
        </button>
      </div>

      {/* TAB PRESTASI */}
      {activeTab === "prestasi" && (
        <div className="space-y-5">
          {!isInactive && (
            <form
              onSubmit={(e) => void handleSubmitAchievement(e)}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
                  <Plus className="h-4 w-4 text-genbi-blue" />
                  <span>
                    {editingAchievementId
                      ? "Perbaiki Data Prestasi"
                      : "Tambah Data Prestasi"}
                  </span>
                </h2>
                {editingAchievementId && (
                  <button
                    type="button"
                    onClick={resetAchievementForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Judul Lomba / Prestasi *
                  </label>
                  <input
                    type="text"
                    required
                    value={achTitle}
                    onChange={(e) => setAchTitle(e.target.value)}
                    placeholder="Contoh: Lomba Karya Tulis Ilmiah Nasional Ekonomi Syariah"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Penyelenggara *
                  </label>
                  <input
                    type="text"
                    required
                    value={achOrganizer}
                    onChange={(e) => setAchOrganizer(e.target.value)}
                    placeholder="Contoh: Bank Indonesia / Kemendikbud"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tingkat Prestasi *
                  </label>
                  <select
                    value={achLevel}
                    onChange={(e) =>
                      setAchLevel(e.target.value as AchievementLevel)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  >
                    {ACHIEVEMENT_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {ACHIEVEMENT_LEVEL_LABELS[lvl]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Capaian / Juara *
                  </label>
                  <input
                    type="text"
                    required
                    value={achRank}
                    onChange={(e) => setAchRank(e.target.value)}
                    placeholder="Contoh: Juara 1 / Finalis / Best Paper"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tanggal Perolehan *
                  </label>
                  <input
                    type="date"
                    required
                    value={achDate}
                    onChange={(e) => setAchDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Unggah Sertifikat (JPG / PNG / PDF){" "}
                    {editingAchievementId ? "(Opsional jika tetap)" : "*"}
                  </label>
                  <input
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    required={!editingAchievementId}
                    onChange={(e) => setAchFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:min-h-[40px] file:rounded-lg file:border-0 file:bg-bi-navy file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-genbi-blue"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Gambar dikompres otomatis maks. 400KB; PDF maksimal 2MB.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={achLoading}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
                >
                  {achLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4 text-genbi-gold" />
                  )}
                  <span>
                    {achLoading
                      ? "Mengunggah..."
                      : editingAchievementId
                        ? "Kirim Ulang Prestasi"
                        : "Simpan Prestasi"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Riwayat Prestasi */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-bi-navy">
                Riwayat Prestasi Saya
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {achievements.length} prestasi
              </span>
            </div>

            {achievements.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Belum ada catatan prestasi. Tambahkan sertifikat prestasi Anda
                untuk menambah skor keaktifan!
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {achievements.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                          {ACHIEVEMENT_LEVEL_LABELS[item.level]}
                        </span>
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                          {item.rank_achieved}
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

                    <h3 className="mt-2 text-sm font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {item.organizer} · {formatWibDateOnly(item.event_date)}
                    </p>

                    {item.verification_status === "rejected" &&
                      item.admin_notes && (
                        <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <span className="font-bold">Catatan Admin: </span>
                          {item.admin_notes}
                        </p>
                      )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          void handleOpenPreview(
                            item.id,
                            "certificates",
                            `Sertifikat: ${item.title}`,
                            item.certificate_url
                          )
                        }
                        disabled={openingPreviewId === item.id}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-genbi-blue hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>
                          {openingPreviewId === item.id
                            ? "Membuka..."
                            : "Lihat Sertifikat"}
                        </span>
                      </button>

                      {item.verification_status === "rejected" && !isInactive && (
                        <button
                          type="button"
                          onClick={() => startEditAchievement(item)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Perbaiki &amp; Unggah Ulang</span>
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB KESIBUKAN */}
      {activeTab === "kesibukan" && (
        <div className="space-y-5">
          {!isInactive && (
            <form
              onSubmit={(e) => void handleSubmitBusyness(e)}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
                  <Plus className="h-4 w-4 text-genbi-blue" />
                  <span>
                    {editingBusynessId
                      ? "Perbaiki Data Kesibukan"
                      : "Tambah Data Kesibukan"}
                  </span>
                </h2>
                {editingBusynessId && (
                  <button
                    type="button"
                    onClick={resetBusynessForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Jenis Kesibukan *
                  </label>
                  <select
                    value={busyType}
                    onChange={(e) =>
                      setBusyType(e.target.value as BusynessType)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  >
                    {BUSYNESS_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {BUSYNESS_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Instansi / Tempat *
                  </label>
                  <input
                    type="text"
                    required
                    value={busyInstitution}
                    onChange={(e) => setBusyInstitution(e.target.value)}
                    placeholder="Contoh: PT Telkom Indonesia / Desa Kedungbanteng"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tanggal Mulai *
                  </label>
                  <input
                    type="date"
                    required
                    value={busyStartDate}
                    onChange={(e) => setBusyStartDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tanggal Selesai (Kosongkan jika masih aktif)
                  </label>
                  <input
                    type="date"
                    value={busyEndDate}
                    onChange={(e) => setBusyEndDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Deskripsi &amp; Ketersediaan Jadwal (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={busyDescription}
                    onChange={(e) => setBusyDescription(e.target.value)}
                    placeholder="Contoh: Magang Senin–Jumat pukul 08.00–16.00 WIB, bersedia rapat GenBI di akhir pekan."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bukti / Surat Keterangan (JPG / PNG / PDF, Opsional)
                  </label>
                  <input
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    onChange={(e) => setBusyFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:min-h-[40px] file:rounded-lg file:border-0 file:bg-slate-100 file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-bi-navy hover:file:bg-slate-200"
                  />
                </div>
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={busyLoading}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
                >
                  {busyLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Briefcase className="h-4 w-4 text-genbi-gold" />
                  )}
                  <span>
                    {busyLoading
                      ? "Menyimpan..."
                      : editingBusynessId
                        ? "Kirim Ulang Kesibukan"
                        : "Simpan Kesibukan"}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Daftar Kesibukan */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-bi-navy">
                Daftar Kesibukan Anggota
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {busynessList.length} catatan
              </span>
            </div>

            {busynessList.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Belum ada catatan kesibukan (magang, KKN, kerja, atau organisasi
                lain).
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {busynessList.map((item) => {
                  const isOngoing =
                    !item.end_date || item.end_date >= todayWib;

                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                            {BUSYNESS_TYPE_LABELS[item.type]}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isOngoing
                                ? "bg-blue-50 text-genbi-blue ring-1 ring-blue-200"
                                : "bg-slate-200/70 text-slate-600"
                            }`}
                          >
                            {isOngoing ? "Sedang Berlangsung" : "Selesai"}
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

                      <h3 className="mt-2 text-sm font-bold text-slate-900">
                        {item.institution_name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {formatWibDateOnly(item.start_date)} –{" "}
                        {item.end_date
                          ? formatWibDateOnly(item.end_date)
                          : "Sekarang"}
                      </p>

                      {item.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                          {item.description}
                        </p>
                      )}

                      {item.verification_status === "rejected" &&
                        item.admin_notes && (
                          <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                            <span className="font-bold">Catatan Admin: </span>
                            {item.admin_notes}
                          </p>
                        )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-3">
                        {item.proof_url && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleOpenPreview(
                                item.id,
                                "busyness-proofs",
                                `Bukti Kesibukan: ${item.institution_name}`,
                                item.proof_url as string
                              )
                            }
                            disabled={openingPreviewId === item.id}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-genbi-blue hover:underline"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>
                              {openingPreviewId === item.id
                                ? "Membuka..."
                                : "Lihat Bukti"}
                            </span>
                          </button>
                        )}

                        {item.verification_status === "rejected" && !isInactive && (
                          <button
                            type="button"
                            onClick={() => startEditBusyness(item)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Perbaiki &amp; Kirim Ulang</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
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

