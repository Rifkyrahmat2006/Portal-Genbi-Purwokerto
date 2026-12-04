"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Power,
  Save,
  Settings,
  Share2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { unwrap } from "@/lib/action-result";
import { deleteMedsosTarget,
  saveMedsosTarget,
  saveScoringConfig,
  setMedsosTargetActive } from "@/server/actions/admin";
import {
  MEDSOS_PLATFORM_LABELS,
  MEDSOS_PLATFORMS,
} from "@/lib/portal-helpers";
import { toSafeErrorMessage, toSafeHttpUrl } from "@/lib/security-helpers";
import { canManage, type CampusAccess } from "@/lib/campus-access";
import { campusLabel, type CampusId } from "@/lib/campuses";
import type { MedsosPlatform, Tables } from "@/types/database";

interface AdminSettingsClientProps {
  initialConfig: Tables<"scoring_configs"> | null;
  initialTargets: Tables<"medsos_targets">[];
  access: CampusAccess;
  campusId: CampusId;
}

export function AdminSettingsClient({
  initialConfig,
  initialTargets,
  access,
  campusId,
}: AdminSettingsClientProps) {
  const [tShared, setTShared] = useState(false);
  const router = useRouter();

  // State Bobot Penilaian
  const [configId, setConfigId] = useState<string | null>(
    initialConfig?.id ?? null
  );
  const [periodName, setPeriodName] = useState(
    initialConfig?.period_name ?? "2026/2027"
  );
  const [weightAtt, setWeightAtt] = useState(
    String(initialConfig?.weight_attendance ?? 0.4)
  );
  const [weightMed, setWeightMed] = useState(
    String(initialConfig?.weight_medsos ?? 0.3)
  );
  const [weightAch, setWeightAch] = useState(
    String(initialConfig?.weight_achievement ?? 0.2)
  );
  const [weightPart, setWeightPart] = useState(
    String(initialConfig?.weight_participation ?? 0.1)
  );
  const [targetMedsos, setTargetMedsos] = useState(
    String(initialConfig?.target_medsos_reports ?? 12)
  );
  const [savingConfig, setSavingConfig] = useState(false);

  // State Target Medsos Wajib
  const [targets, setTargets] =
    useState<Tables<"medsos_targets">[]>(initialTargets);
  const [editingTargetId, setEditingTargetId] = useState<string | null>(null);
  const [tPlatform, setTPlatform] = useState<MedsosPlatform>("instagram");
  const [tName, setTName] = useState("");
  const [tHandle, setTHandle] = useState("");
  const [tUrl, setTUrl] = useState("");
  const [tInstruction, setTInstruction] = useState(
    "Follow, like, dan komentar pada unggahan terbaru bulan ini."
  );
  const [tActive, setTActive] = useState(true);
  const [savingTarget, setSavingTarget] = useState(false);
  const [busyTargetId, setBusyTargetId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const bpAtt = Math.round((Number(weightAtt) || 0) * 100);
  const bpMed = Math.round((Number(weightMed) || 0) * 100);
  const bpAch = Math.round((Number(weightAch) || 0) * 100);
  const bpPart = Math.round((Number(weightPart) || 0) * 100);
  const totalBp = bpAtt + bpMed + bpAch + bpPart;
  const isWeightSumValid =
    totalBp === 100 && bpAtt >= 0 && bpMed >= 0 && bpAch >= 0 && bpPart >= 0;

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!periodName.trim()) {
      setFeedback({
        type: "error",
        text: "Nama periode penilaian wajib diisi.",
      });
      return;
    }

    if (!isWeightSumValid) {
      setFeedback({
        type: "error",
        text: `Total keempat bobot harus tepat 1.00 (100%). Saat ini totalnya ${(totalBp / 100).toFixed(2)}.`,
      });
      return;
    }

    const parsedTarget = Number.parseInt(targetMedsos, 10);
    if (Number.isNaN(parsedTarget) || parsedTarget < 1) {
      setFeedback({
        type: "error",
        text: "Target jumlah laporan medsos per periode minimal 1.",
      });
      return;
    }

    setSavingConfig(true);
    try {
      const payload = {
        campus_id: campusId,
        period_name: periodName.trim(),
        weight_attendance: Number((bpAtt / 100).toFixed(2)),
        weight_medsos: Number((bpMed / 100).toFixed(2)),
        weight_achievement: Number((bpAch / 100).toFixed(2)),
        weight_participation: Number((bpPart / 100).toFixed(2)),
        target_medsos_reports: parsedTarget,
      };

      const saved = await unwrap(saveScoringConfig(configId, payload));
      setConfigId(saved.id);

      setFeedback({
        type: "success",
        text: "Konfigurasi bobot penilaian berhasil disimpan dan langsung berlaku pada perhitungan skor.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal menyimpan konfigurasi skoring."),
      });
    } finally {
      setSavingConfig(false);
    }
  }

  function resetTargetForm() {
    setEditingTargetId(null);
    setTPlatform("instagram");
    setTName("");
    setTHandle("");
    setTUrl("");
    setTInstruction(
      "Follow, like, dan komentar pada unggahan terbaru bulan ini."
    );
    setTActive(true);
    setTShared(false);
  }

  function startEditTarget(item: Tables<"medsos_targets">) {
    setEditingTargetId(item.id);
    setTPlatform(item.platform);
    setTName(item.account_name);
    setTHandle(item.account_handle);
    setTUrl(item.account_url ?? "");
    setTInstruction(item.instruction ?? "");
    setTActive(item.is_active);
    setTShared(item.campus_id === null);
    setFeedback(null);
  }

  async function handleSaveTarget(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!tName.trim() || !tHandle.trim()) {
      setFeedback({
        type: "error",
        text: "Nama akun dan handle/username medsos wajib diisi.",
      });
      return;
    }

    setSavingTarget(true);
    try {
      const payload = {
        campus_id: tShared ? null : campusId,
        platform: tPlatform,
        account_name: tName.trim(),
        account_handle: tHandle.trim(),
        account_url: tUrl.trim() || null,
        instruction: tInstruction.trim() || null,
        is_active: tActive,
      };

      const data = await unwrap(saveMedsosTarget(editingTargetId, payload));

      if (editingTargetId) {
        setTargets((prev) =>
          prev.map((t) => (t.id === data.id ? data : t))
        );
        setFeedback({
          type: "success",
          text: `Target akun ${data.account_name} berhasil diperbarui.`,
        });
      } else {
        setTargets((prev) => [...prev, data]);
        setFeedback({
          type: "success",
          text: `Target akun ${data.account_name} berhasil ditambahkan.`,
        });
      }

      resetTargetForm();
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal menyimpan daftar target medsos."),
      });
    } finally {
      setSavingTarget(false);
    }
  }

  async function handleToggleTargetActive(item: Tables<"medsos_targets">) {
    setBusyTargetId(item.id);
    setFeedback(null);
    try {
      const data = await unwrap(
        setMedsosTargetActive(item.id, !item.is_active)
      );

      setTargets((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal mengubah status target medsos."),
      });
    } finally {
      setBusyTargetId(null);
    }
  }

  async function handleDeleteTarget(item: Tables<"medsos_targets">) {
    setBusyTargetId(item.id);
    setFeedback(null);
    try {
      await unwrap(deleteMedsosTarget(item.id));

      setTargets((prev) => prev.filter((t) => t.id !== item.id));
      if (editingTargetId === item.id) resetTargetForm();
      setFeedback({
        type: "success",
        text: `Target akun ${item.account_name} berhasil dihapus.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal menghapus akun target medsos."),
      });
    } finally {
      setBusyTargetId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
          <ShieldCheck className="h-3.5 w-3.5 text-genbi-gold" />
          <span>Khusus Super Admin</span>
        </div>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
          Pengaturan Skoring &amp; Target Medsos Wajib
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Atur formula bobot penilaian keaktifan (wajib berjumlah 1.00) serta
          kelola daftar akun media sosial wajib GenBI {campusLabel(campusId)}.
        </p>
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

      {/* SECTION 1: BOBOT SKORING */}
      <form
        onSubmit={(e) => void handleSaveConfig(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
            <Settings className="h-4 w-4 text-genbi-blue" />
            <span>Bobot Komponen Skor Keaktifan</span>
          </h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              isWeightSumValid
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
            }`}
          >
            Total Bobot: {(totalBp / 100).toFixed(2)} / 1.00 ({totalBp}%)
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Periode Penilaian *
            </label>
            <input
              type="text"
              required
              value={periodName}
              onChange={(e) => setPeriodName(e.target.value)}
              placeholder="2026/2027"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Target Laporan Medsos / Periode *
            </label>
            <input
              type="number"
              min={1}
              max={100}
              required
              value={targetMedsos}
              onChange={(e) => setTargetMedsos(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Bobot Kehadiran ({bpAtt}%) *
            </label>
            <input
              type="number"
              step="0.01"
              min={0}
              max={1}
              required
              value={weightAtt}
              onChange={(e) => setWeightAtt(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Bobot Medsos Wajib ({bpMed}%) *
            </label>
            <input
              type="number"
              step="0.01"
              min={0}
              max={1}
              required
              value={weightMed}
              onChange={(e) => setWeightMed(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Bobot Prestasi &amp; Pribadi ({bpAch}%) *
            </label>
            <input
              type="number"
              step="0.01"
              min={0}
              max={1}
              required
              value={weightAch}
              onChange={(e) => setWeightAch(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Bobot Partisipasi Polling ({bpPart}%) *
            </label>
            <input
              type="number"
              step="0.01"
              min={0}
              max={1}
              required
              value={weightPart}
              onChange={(e) => setWeightPart(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-500">
            Default PRD: Kehadiran `0.40`, Medsos `0.30`, Prestasi `0.20`,
            Polling `0.10`.
          </p>
          <button
            type="submit"
            disabled={savingConfig || !isWeightSumValid}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-50"
          >
            {savingConfig ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4 text-genbi-gold" />
            )}
            <span>{savingConfig ? "Menyimpan..." : "Simpan Konfigurasi"}</span>
          </button>
        </div>
      </form>

      {/* SECTION 2: CRUD TARGET MEDSOS WAJIB */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
            <Share2 className="h-4 w-4 text-genbi-blue" />
            <span>Daftar Akun Media Sosial Wajib ({targets.length})</span>
          </h2>
          {editingTargetId && (
            <button
              type="button"
              onClick={resetTargetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Batal Edit
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => void handleSaveTarget(e)}
          className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2"
        >
          {access.isPusat && !editingTargetId && (
            <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={tShared}
                onChange={(e) => setTShared(e.target.checked)}
                className="h-4 w-4 accent-bi-navy"
              />
              Berlaku bersama untuk semua kampus
            </label>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Platform *
            </label>
            <select
              value={tPlatform}
              onChange={(e) => setTPlatform(e.target.value as MedsosPlatform)}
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
              Nama Akun Resmi *
            </label>
            <input
              type="text"
              required
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              placeholder="Contoh: GenBI Komisariat"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Username / Handle *
            </label>
            <input
              type="text"
              required
              value={tHandle}
              onChange={(e) => setTHandle(e.target.value)}
              placeholder="Contoh: @genbi_kampus"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Link Profil Akun (Opsional)
            </label>
            <input
              type="url"
              value={tUrl}
              onChange={(e) => setTUrl(e.target.value)}
              placeholder="https://instagram.com/genbi_kampus"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Instruksi Interaksi Bulanan
            </label>
            <input
              type="text"
              value={tInstruction}
              onChange={(e) => setTInstruction(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={tActive}
                onChange={(e) => setTActive(e.target.checked)}
                className="h-4 w-4 accent-bi-navy"
              />
              <span>Aktif (Ditampilkan ke anggota sebagai laporan wajib)</span>
            </label>

            <button
              type="submit"
              disabled={savingTarget}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-bi-navy px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
            >
              {savingTarget ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5 text-genbi-gold" />
              )}
              <span>
                {savingTarget
                  ? "Menyimpan..."
                  : editingTargetId
                    ? "Perbarui Akun Target"
                    : "Tambah Akun Target"}
              </span>
            </button>
          </div>
        </form>

        {/* Daftar Target Medsos */}
        <div className="space-y-2.5">
          {targets.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Belum ada target akun media sosial wajib.
            </p>
          ) : (
            targets.map((item) => {
              const isBusy = busyTargetId === item.id;

              return (
                <article
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        {item.campus_id ? campusLabel(item.campus_id) : "Bersama (semua kampus)"}
                      </span>
                      <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-bi-navy">
                        {MEDSOS_PLATFORM_LABELS[item.platform] ?? item.platform}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          item.is_active
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {item.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.account_name}{" "}
                      <span className="font-semibold text-genbi-blue">
                        ({item.account_handle})
                      </span>
                    </h3>
                    {item.instruction && (
                      <p className="text-xs text-slate-600">
                        {item.instruction}
                      </p>
                    )}
                    {(() => {
                      const safeTargetUrl = toSafeHttpUrl(item.account_url);
                      if (!safeTargetUrl) return null;
                      return (
                        <a
                          href={safeTargetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-genbi-blue hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{safeTargetUrl}</span>
                        </a>
                      );
                    })()}
                  </div>

                  {canManage(access, item.campus_id) && (
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleTargetActive(item)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{item.is_active ? "Nonaktifkan" : "Aktifkan"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => startEditTarget(item)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-bi-navy hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteTarget(item)}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}

