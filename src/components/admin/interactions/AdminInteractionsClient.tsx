"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  Megaphone,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
  Unlock,
  Vote,
} from "lucide-react";
import { unwrap } from "@/lib/action-result";
import { createPoll,
  deleteAnnouncement,
  deletePoll,
  saveAnnouncement,
  setAnnouncementPinned,
  setPollActive } from "@/server/actions/admin";
import { canManage, type CampusAccess } from "@/lib/campus-access";
import { CampusBadge, CampusSelect } from "@/components/shared/CampusSelect";
import {
  formatWibDateTime,
  fromJakartaDatetimeLocal,
  toJakartaDatetimeLocal,
} from "@/lib/event-helpers";
import { toSafeErrorMessage, toSafeHttpUrl } from "@/lib/security-helpers";
import type { AudienceTargetType, Tables } from "@/types/database";

type VoteMini = Pick<
  Tables<"poll_votes">,
  "id" | "poll_id" | "option_id" | "user_id"
>;

interface AdminInteractionsClientProps {
  nowIso: string;
  initialAnnouncements: Tables<"announcements">[];
  initialPolls: Tables<"polls">[];
  initialOptions: Tables<"poll_options">[];
  initialVotes: VoteMini[];
  access: CampusAccess;
}

export function AdminInteractionsClient({
  nowIso,
  initialAnnouncements,
  initialPolls,
  initialOptions,
  initialVotes,
  access,
}: AdminInteractionsClientProps) {
  const [annCampus, setAnnCampus] = useState<string>("");
  const [pollCampus, setPollCampus] = useState<string>("");
  // Pilihan kampus hanya ditampilkan saat pusat melihat "Semua Kampus"
  const chooseCampus = access.isPusat && !access.scope;
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"pengumuman" | "polling">(
    "pengumuman"
  );

  const [announcements, setAnnouncements] =
    useState<Tables<"announcements">[]>(initialAnnouncements);
  const [polls, setPolls] = useState<Tables<"polls">[]>(initialPolls);
  const [options, setOptions] = useState<Tables<"poll_options">[]>(initialOptions);
  const [votes, setVotes] = useState<VoteMini[]>(initialVotes);

  // State Form Pengumuman
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");
  const [annPinned, setAnnPinned] = useState(false);
  const [annTargetType, setAnnTargetType] =
    useState<AudienceTargetType>("all");
  const [annDivisions, setAnnDivisions] = useState<string[]>([]);
  const [annAttachmentUrl, setAnnAttachmentUrl] = useState("");
  const [annExpiresAt, setAnnExpiresAt] = useState("");
  const [annSaving, setAnnSaving] = useState(false);

  // State Form Polling
  const [pollTitle, setPollTitle] = useState("");
  const [pollDescription, setPollDescription] = useState("");
  const [pollTargetType, setPollTargetType] =
    useState<AudienceTargetType>("all");
  const [pollDivisions, setPollDivisions] = useState<string[]>([]);
  const [pollAnonymous, setPollAnonymous] = useState(false);
  const [pollClosesAt, setPollClosesAt] = useState("");
  const [pollOptionsInput, setPollOptionsInput] = useState<string[]>(["", ""]);
  const [pollSaving, setPollSaving] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const optionsByPoll = useMemo(() => {
    const map = new Map<string, Tables<"poll_options">[]>();
    for (const opt of options) {
      const list = map.get(opt.poll_id) ?? [];
      list.push(opt);
      map.set(opt.poll_id, list);
    }
    return map;
  }, [options]);

  function toggleDivision(
    list: string[],
    setter: (next: string[]) => void,
    divName: string
  ) {
    if (list.includes(divName)) {
      setter(list.filter((d) => d !== divName));
    } else {
      setter([...list, divName]);
    }
  }

  const annTarget = editingAnnId ? annCampus : (access.scope ?? annCampus);
  const pollTarget = access.scope ?? pollCampus;

  function resetAnnForm() {
    setAnnCampus("");
    setEditingAnnId(null);
    setAnnTitle("");
    setAnnContent("");
    setAnnPinned(false);
    setAnnTargetType("all");
    setAnnDivisions([]);
    setAnnAttachmentUrl("");
    setAnnExpiresAt("");
  }

  function startEditAnn(item: Tables<"announcements">) {
    setEditingAnnId(item.id);
    setAnnCampus(item.campus_id ?? "");
    setAnnTitle(item.title);
    setAnnContent(item.content);
    setAnnPinned(item.is_pinned);
    setAnnTargetType(item.target_type);
    setAnnDivisions(item.target_divisions ?? []);
    setAnnAttachmentUrl(item.attachment_url ?? "");
    setAnnExpiresAt(toJakartaDatetimeLocal(item.expires_at));
    setFeedback(null);
  }

  async function handleSaveAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!annTitle.trim() || !annContent.trim()) {
      setFeedback({
        type: "error",
        text: "Judul dan isi pengumuman wajib diisi.",
      });
      return;
    }

    if (annTargetType === "division" && annDivisions.length === 0) {
      setFeedback({
        type: "error",
        text: "Pilih minimal 1 divisi tujuan untuk pengumuman khusus divisi.",
      });
      return;
    }

    setAnnSaving(true);
    try {
      const payload = {
        campus_id: annTarget || null,
        title: annTitle.trim(),
        content: annContent.trim(),
        is_pinned: annPinned,
        target_type: annTargetType,
        target_divisions: annTargetType === "division" ? annDivisions : [],
        attachment_url: annAttachmentUrl.trim() || null,
        expires_at: annExpiresAt
          ? fromJakartaDatetimeLocal(annExpiresAt)
          : null,
      };

      const data = await unwrap(saveAnnouncement(editingAnnId, payload));

      if (editingAnnId) {
        setAnnouncements((prev) =>
          prev
            .map((a) => (a.id === data.id ? data : a))
            .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
        );
        setFeedback({
          type: "success",
          text: "Pengumuman berhasil diperbarui.",
        });
      } else {
        setAnnouncements((prev) =>
          [data, ...prev].sort(
            (a, b) => Number(b.is_pinned) - Number(a.is_pinned)
          )
        );
        setFeedback({
          type: "success",
          text: "Pengumuman baru berhasil dipublikasikan.",
        });
      }

      resetAnnForm();
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal menyimpan pengumuman."),
      });
    } finally {
      setAnnSaving(false);
    }
  }

  async function handleTogglePin(item: Tables<"announcements">) {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const data = await unwrap(
        setAnnouncementPinned(item.id, !item.is_pinned)
      );

      setAnnouncements((prev) =>
        prev
          .map((a) => (a.id === data.id ? data : a))
          .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
      );
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(
          err,
          "Gagal mengubah status sematkan pengumuman."
        ),
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteAnnouncement(item: Tables<"announcements">) {
    setBusyId(item.id);
    setFeedback(null);
    try {
      await unwrap(deleteAnnouncement(item.id));
      setAnnouncements((prev) => prev.filter((a) => a.id !== item.id));
      if (editingAnnId === item.id) resetAnnForm();
      setFeedback({ type: "success", text: "Pengumuman berhasil dihapus." });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal menghapus pengumuman."),
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreatePoll(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const cleanedOptions = pollOptionsInput
      .map((text) => text.trim())
      .filter((text) => text.length > 0);

    if (!pollTitle.trim()) {
      setFeedback({
        type: "error",
        text: "Pertanyaan / judul polling wajib diisi.",
      });
      return;
    }

    if (cleanedOptions.length < 2) {
      setFeedback({
        type: "error",
        text: "Polling harus memiliki minimal 2 opsi pilihan yang terisi.",
      });
      return;
    }

    if (pollTargetType === "division" && pollDivisions.length === 0) {
      setFeedback({
        type: "error",
        text: "Pilih minimal 1 divisi tujuan untuk polling khusus divisi.",
      });
      return;
    }

    setPollSaving(true);
    try {
      const { poll: createdPoll, options: insertedOptions } = await unwrap(
        createPoll({
          campus_id: pollTarget || null,
          title: pollTitle.trim(),
          description: pollDescription.trim(),
          target_type: pollTargetType,
          target_divisions: pollTargetType === "division" ? pollDivisions : [],
          is_anonymous: pollAnonymous,
          closes_at: pollClosesAt
            ? fromJakartaDatetimeLocal(pollClosesAt)
            : null,
          options: cleanedOptions,
        })
      );

      setPolls((prev) => [createdPoll, ...prev]);
      setOptions((prev) => [...prev, ...insertedOptions]);

      setPollTitle("");
      setPollDescription("");
      setPollTargetType("all");
      setPollDivisions([]);
      setPollAnonymous(false);
      setPollClosesAt("");
      setPollOptionsInput(["", ""]);

      setFeedback({
        type: "success",
        text: "Polling baru berhasil diterbitkan ke dashboard anggota.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal membuat polling."),
      });
    } finally {
      setPollSaving(false);
    }
  }

  async function handleTogglePollActive(poll: Tables<"polls">) {
    setBusyId(poll.id);
    setFeedback(null);
    try {
      const data = await unwrap(setPollActive(poll.id, !poll.is_active));

      setPolls((prev) => prev.map((p) => (p.id === data.id ? data : p)));
      setFeedback({
        type: "success",
        text: data.is_active
          ? "Polling dibuka kembali."
          : "Polling telah ditutup.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal mengubah status polling."),
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeletePoll(poll: Tables<"polls">) {
    setBusyId(poll.id);
    setFeedback(null);
    try {
      await unwrap(deletePoll(poll.id));

      setPolls((prev) => prev.filter((p) => p.id !== poll.id));
      setOptions((prev) => prev.filter((o) => o.poll_id !== poll.id));
      setVotes((prev) => prev.filter((v) => v.poll_id !== poll.id));
      setFeedback({ type: "success", text: "Polling berhasil dihapus." });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal menghapus polling."),
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-genbi-blue">
          <Megaphone className="h-3.5 w-3.5" />
          <span>Komunikasi &amp; Partisipasi</span>
        </div>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
          Kelola Pengumuman &amp; Polling
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Publikasikan informasi resmi untuk semua atau divisi tertentu serta
          buat polling interaktif untuk menjaring suara anggota.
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

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("pengumuman")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "pengumuman"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Megaphone className="h-4 w-4 shrink-0" />
          <span>Pengumuman ({announcements.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("polling")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "polling"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Vote className="h-4 w-4 shrink-0" />
          <span>Polling / Voting ({polls.length})</span>
        </button>
      </div>

      {/* TAB PENGUMUMAN */}
      {activeTab === "pengumuman" && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleSaveAnnouncement(e)}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            {chooseCampus && (
              <div className="mb-4">
                <CampusSelect
                  value={annCampus}
                  disabled={Boolean(editingAnnId)}
                  onChange={(next) => {
                    setAnnCampus(next);
                    setAnnDivisions([]);
                  }}
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
                <Plus className="h-4 w-4 text-genbi-blue" />
                <span>
                  {editingAnnId
                    ? "Edit Pengumuman"
                    : "Buat Pengumuman Baru"}
                </span>
              </h2>
              {editingAnnId && (
                <button
                  type="button"
                  onClick={resetAnnForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Judul Pengumuman *
                </label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Contoh: Jadwal Rapat Koordinasi Komisariat"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Isi Pengumuman *
                </label>
                <textarea
                  rows={4}
                  required
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  placeholder="Tuliskan informasi lengkap pengumuman di sini..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-genbi-blue"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Link Lampiran / Dokumen (Opsional)
                  </label>
                  <input
                    type="url"
                    value={annAttachmentUrl}
                    onChange={(e) => setAnnAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Batas Waktu Tayang WIB (Opsional)
                  </label>
                  <input
                    type="datetime-local"
                    value={annExpiresAt}
                    onChange={(e) => setAnnExpiresAt(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-4">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="radio"
                        name="annTargetType"
                        checked={annTargetType === "all"}
                        onChange={() => setAnnTargetType("all")}
                        className="h-4 w-4 accent-bi-navy"
                      />
                      <span>Semua Anggota</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="radio"
                        name="annTargetType"
                        checked={annTargetType === "division"}
                        onChange={() => setAnnTargetType("division")}
                        className="h-4 w-4 accent-bi-navy"
                      />
                      <span>Divisi Tertentu</span>
                    </label>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
                    <input
                      type="checkbox"
                      checked={annPinned}
                      onChange={(e) => setAnnPinned(e.target.checked)}
                      className="h-4 w-4 accent-amber-600"
                    />
                    <Pin className="h-3.5 w-3.5 text-genbi-gold" />
                    <span>Sematkan di Atas (Pin)</span>
                  </label>
                </div>

                {annTargetType === "division" && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {access.divisionsByCampus[annTarget].map((name) => {
                      const checked = annDivisions.includes(name);
                      return (
                        <label
                          key={name}
                          className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            checked
                              ? "border-bi-navy bg-bi-navy text-white"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleDivision(
                                annDivisions,
                                setAnnDivisions,
                                name
                              )
                            }
                            className="sr-only"
                          />
                          <span>{name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={annSaving}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
                >
                  {annSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {annSaving
                      ? "Menyimpan..."
                      : editingAnnId
                        ? "Perbarui Pengumuman"
                        : "Publikasikan Pengumuman"}
                  </span>
                </button>
              </div>
            </div>
          </form>

          {/* Daftar Pengumuman */}
          <section className="space-y-3">
            {announcements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Belum ada pengumuman yang dibuat.
              </div>
            ) : (
              announcements.map((item) => {
                const isExpired = Boolean(
                  item.expires_at && item.expires_at <= nowIso
                );
                const isBusy = busyId === item.id;

                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl border bg-white p-5 shadow-sm ${
                      item.is_pinned
                        ? "border-genbi-gold/70 ring-1 ring-genbi-gold/30"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CampusBadge campusId={item.campus_id} />
                          {item.is_pinned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-genbi-gold px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                              <Pin className="h-3 w-3" />
                              Disematkan
                            </span>
                          )}
                          <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-semibold text-bi-navy">
                            {item.target_type === "all"
                              ? "Semua Anggota"
                              : (item.target_divisions ?? []).join(", ") ||
                                "Divisi"}
                          </span>
                          {isExpired && (
                            <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                              Kedaluwarsa
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-slate-900">
                          {item.title}
                        </h3>
                        <p className="whitespace-pre-line text-sm text-slate-600">
                          {item.content}
                        </p>

                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                          <span>Dibuat {formatWibDateTime(item.created_at)}</span>
                          {item.expires_at && (
                            <span>
                              Berakhir {formatWibDateTime(item.expires_at)}
                            </span>
                          )}
                          {(() => {
                            const safeAttachment = toSafeHttpUrl(
                              item.attachment_url
                            );
                            if (!safeAttachment) return null;
                            return (
                              <a
                                href={safeAttachment}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-genbi-blue hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Lampiran</span>
                              </a>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        {canManage(access, item.campus_id) && (
                          <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTogglePin(item)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {item.is_pinned ? (
                            <>
                              <PinOff className="h-3.5 w-3.5 text-amber-600" />
                              <span>Lepas Pin</span>
                            </>
                          ) : (
                            <>
                              <Pin className="h-3.5 w-3.5 text-genbi-gold" />
                              <span>Sematkan</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEditAnn(item)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-bi-navy hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteAnnouncement(item)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* TAB POLLING */}
      {activeTab === "polling" && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleCreatePoll(e)}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            {chooseCampus && (
              <div className="mb-4">
                <CampusSelect
                  value={pollCampus}
                  onChange={(next) => {
                    setPollCampus(next);
                    setPollDivisions([]);
                  }}
                />
              </div>
            )}
            <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
              <Plus className="h-4 w-4 text-genbi-blue" />
              <span>Buat Polling / Voting Baru</span>
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Pertanyaan / Judul Polling *
                </label>
                <input
                  type="text"
                  required
                  value={pollTitle}
                  onChange={(e) => setPollTitle(e.target.value)}
                  placeholder="Contoh: Pemilihan Jadwal Rapat Pleno"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Deskripsi / Konteks (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={pollDescription}
                  onChange={(e) => setPollDescription(e.target.value)}
                  placeholder="Tambahkan keterangan singkat mengenai tujuan polling..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-genbi-blue"
                />
              </div>

              {/* Opsi Dinamis Minimal 2 */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-bi-navy">
                    Opsi Pilihan (Minimal 2) *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPollOptionsInput((prev) => [...prev, ""])
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-bi-navy px-3 py-1 text-xs font-semibold text-white hover:bg-genbi-blue"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Opsi</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {pollOptionsInput.map((val, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 text-center text-xs font-bold text-slate-500">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        required
                        value={val}
                        onChange={(e) => {
                          const next = [...pollOptionsInput];
                          next[idx] = e.target.value;
                          setPollOptionsInput(next);
                        }}
                        placeholder={`Pilihan ${idx + 1}`}
                        className="min-h-[42px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                      />
                      <button
                        type="button"
                        disabled={pollOptionsInput.length <= 2}
                        onClick={() =>
                          setPollOptionsInput((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label={`Hapus pilihan ${idx + 1}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Batas Waktu Tutup WIB (Opsional)
                  </label>
                  <input
                    type="datetime-local"
                    value={pollClosesAt}
                    onChange={(e) => setPollClosesAt(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                  />
                </div>

                <div className="flex items-end">
                  <label className="inline-flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={pollAnonymous}
                      onChange={(e) => setPollAnonymous(e.target.checked)}
                      className="h-4 w-4 accent-bi-navy"
                    />
                    <span>Mode Voting Anonim</span>
                  </label>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center gap-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="radio"
                      name="pollTargetType"
                      checked={pollTargetType === "all"}
                      onChange={() => setPollTargetType("all")}
                      className="h-4 w-4 accent-bi-navy"
                    />
                    <span>Semua Anggota</span>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="radio"
                      name="pollTargetType"
                      checked={pollTargetType === "division"}
                      onChange={() => setPollTargetType("division")}
                      className="h-4 w-4 accent-bi-navy"
                    />
                    <span>Divisi Tertentu</span>
                  </label>
                </div>

                {pollTargetType === "division" && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {access.divisionsByCampus[pollTarget].map((name) => {
                      const checked = pollDivisions.includes(name);
                      return (
                        <label
                          key={name}
                          className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            checked
                              ? "border-bi-navy bg-bi-navy text-white"
                              : "border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleDivision(
                                pollDivisions,
                                setPollDivisions,
                                name
                              )
                            }
                            className="sr-only"
                          />
                          <span>{name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={pollSaving}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
                >
                  {pollSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {pollSaving ? "Menerbitkan..." : "Terbitkan Polling"}
                  </span>
                </button>
              </div>
            </div>
          </form>

          {/* Daftar Polling & Rekap Suara */}
          <section className="space-y-3">
            {polls.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Belum ada polling yang dibuat.
              </div>
            ) : (
              polls.map((poll) => {
                const pollOpts = optionsByPoll.get(poll.id) ?? [];
                const pollVotes = votes.filter((v) => v.poll_id === poll.id);
                const totalVotes = pollVotes.length;
                const isClosedByTime = Boolean(
                  poll.closes_at && poll.closes_at <= nowIso
                );
                const isOpen = poll.is_active && !isClosedByTime;
                const isBusy = busyId === poll.id;

                return (
                  <article
                    key={poll.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CampusBadge campusId={poll.campus_id} />
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              isOpen
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {isOpen ? "Aktif" : "Ditutup"}
                          </span>
                          {poll.is_anonymous && (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                              Anonim
                            </span>
                          )}
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-genbi-blue">
                            {totalVotes} total suara
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900">
                          {poll.title}
                        </h3>
                        {poll.description && (
                          <p className="text-xs text-slate-600">
                            {poll.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        {canManage(access, poll.campus_id) && (
                          <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTogglePollActive(poll)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-bi-navy hover:bg-slate-100"
                        >
                          {poll.is_active ? (
                            <>
                              <Lock className="h-3.5 w-3.5 text-amber-600" />
                              <span>Tutup Polling</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Buka Kembali</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeletePoll(poll)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 space-y-2">
                      {pollOpts.map((opt) => {
                        const optVotes = pollVotes.filter(
                          (v) => v.option_id === opt.id
                        ).length;
                        const pct =
                          totalVotes > 0
                            ? Math.round((optVotes / totalVotes) * 100)
                            : 0;

                        return (
                          <div
                            key={opt.id}
                            className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-genbi-blue/15 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                            <div className="relative flex items-center justify-between gap-2 text-xs sm:text-sm">
                              <span className="font-semibold text-slate-800">
                                {opt.option_text}
                              </span>
                              <span className="shrink-0 font-bold text-bi-navy">
                                {pct}% ({optVotes})
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                      <span>Dibuat {formatWibDateTime(poll.created_at)}</span>
                      {poll.closes_at && (
                        <span>Ditutup {formatWibDateTime(poll.closes_at)}</span>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}

