"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  GraduationCap,
  KeyRound,
  Loader2,
  Printer,
  Save,
  User,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  nimToInternalEmail,
  normalizeWhatsapp,
  validatePinOrPassword,
} from "@/lib/auth-helpers";
import { uploadProofFile } from "@/lib/image-upload";
import {
  ACCOUNT_STATUS_LABELS,
  USER_ROLE_LABELS,
  getScorePredicate,
} from "@/lib/portal-helpers";
import { toSafeErrorMessage } from "@/lib/security-helpers";
import type { Tables } from "@/types/database";

interface MemberProfileClientProps {
  initialProfile: Tables<"profiles">;
  totalScore: number;
}

export function MemberProfileClient({
  initialProfile,
  totalScore,
}: MemberProfileClientProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<Tables<"profiles">>(initialProfile);

  // Edit profil dasar
  const [whatsapp, setWhatsapp] = useState(initialProfile.whatsapp ?? "");
  const [personalEmail, setPersonalEmail] = useState(
    initialProfile.personal_email ?? ""
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Ubah PIN
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const predicate = getScorePredicate(totalScore);
  const initials = profile.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setFeedback(null);
    setUploadingAvatar(true);
    try {
      const supabase = createClient();
      const uploaded = await uploadProofFile(supabase, {
        bucket: "avatars",
        userId: profile.id,
        file,
        allowPdf: false,
      });

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(uploaded.path);

      const { data, error } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", profile.id)
        .select("*")
        .single();

      if (error) throw error;

      setProfile(data);
      setFeedback({
        type: "success",
        text: "Foto profil berhasil diperbarui.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal mengunggah foto profil."),
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveBasicProfile(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const waResult = normalizeWhatsapp(whatsapp);
    if (!waResult.valid) {
      setFeedback({
        type: "error",
        text: waResult.error ?? "Nomor WhatsApp tidak valid.",
      });
      return;
    }

    const trimmedEmail = personalEmail.trim();
    if (
      trimmedEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
    ) {
      setFeedback({
        type: "error",
        text: "Format email pribadi tidak valid.",
      });
      return;
    }

    setSavingProfile(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("profiles")
        .update({
          whatsapp: waResult.value,
          personal_email: trimmedEmail || null,
        })
        .eq("id", profile.id)
        .select("*")
        .single();

      if (error) throw error;
      setProfile(data);
      setWhatsapp(data.whatsapp ?? "");
      setPersonalEmail(data.personal_email ?? "");
      setFeedback({
        type: "success",
        text: "Data profil kontak berhasil diperbarui.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal memperbarui data profil."),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!currentPin) {
      setFeedback({
        type: "error",
        text: "Masukkan PIN / Password Anda saat ini terlebih dahulu.",
      });
      return;
    }

    const pinCheck = validatePinOrPassword(newPin);
    if (!pinCheck.valid) {
      setFeedback({
        type: "error",
        text: pinCheck.error ?? "PIN baru tidak valid.",
      });
      return;
    }

    if (newPin.length > 72 || /\s/.test(newPin)) {
      setFeedback({
        type: "error",
        text: "PIN / Password harus antara 6–72 karakter tanpa spasi.",
      });
      return;
    }

    if (newPin === currentPin) {
      setFeedback({
        type: "error",
        text: "PIN / Password baru harus berbeda dengan PIN saat ini.",
      });
      return;
    }

    if (newPin !== confirmPin) {
      setFeedback({
        type: "error",
        text: "Konfirmasi PIN baru tidak cocok.",
      });
      return;
    }

    setSavingPin(true);
    try {
      const supabase = createClient();
      const internalEmail = nimToInternalEmail(profile.nim);

      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: internalEmail,
        password: currentPin,
      });

      if (verifyError) {
        setFeedback({
          type: "error",
          text: "PIN / Password saat ini tidak sesuai.",
        });
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPin,
      });

      if (updateError) {
        throw updateError;
      }

      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      setFeedback({
        type: "success",
        text: "PIN / Password berhasil diperbarui. Gunakan PIN baru saat login berikutnya.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Terjadi kesalahan saat mengubah PIN."),
      });
    } finally {
      setSavingPin(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Profil & Avatar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              {profile.avatar_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={profile.avatar_url}
                  alt={profile.full_name}
                  className="h-20 w-20 rounded-2xl object-cover ring-2 ring-genbi-gold/80"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-bi-navy to-genbi-blue text-xl font-extrabold text-white ring-2 ring-genbi-gold/80">
                  {initials || "GB"}
                </div>
              )}

              <label
                htmlFor="avatar-upload-input"
                title="Ubah foto profil"
                className="absolute -right-1.5 -bottom-1.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white bg-bi-navy text-white shadow-md hover:bg-genbi-blue"
              >
                {uploadingAvatar ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4 text-genbi-gold" />
                )}
              </label>
              <input
                id="avatar-upload-input"
                type="file"
                accept="image/*"
                disabled={uploadingAvatar}
                onChange={(e) => void handleAvatarUpload(e)}
                className="sr-only"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  {ACCOUNT_STATUS_LABELS[profile.status]}
                </span>
                <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                  {USER_ROLE_LABELS[profile.role]}
                </span>
              </div>
              <h1 className="mt-1.5 truncate text-xl font-bold text-bi-navy">
                {profile.full_name}
              </h1>
              <p className="font-mono text-xs font-semibold text-slate-600">
                NIM {profile.nim} · GenBI Angkatan {profile.batch_year}
              </p>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                <GraduationCap className="h-3.5 w-3.5 shrink-0 text-genbi-blue" />
                <span>
                  {profile.faculty_name} — {profile.degree}{" "}
                  {profile.prodi_name}
                </span>
              </p>
              <p className="mt-0.5 text-xs font-semibold text-genbi-blue">
                Divisi {profile.division}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Kartu Rapor Evaluasi PDF */}
      <section className="rounded-2xl border border-blue-200 bg-gradient-to-r from-bi-navy to-genbi-blue p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-genbi-gold">
              <FileText className="h-4 w-4" />
              <span>Rapor Evaluasi Keaktifan Resmi</span>
            </div>
            <h2 className="mt-1 text-lg font-bold">
              Skor Anda: {totalScore.toFixed(1)} / 100 — {predicate.label}
            </h2>
            <p className="mt-1 text-xs text-blue-100">
              Cetak atau simpan rapor resmi GenBI Komisariat UMP dalam format A4
              PDF dengan rincian kehadiran, medsos, prestasi, dan pengesahan.
            </p>
          </div>

          <Link
            href={`/rapor/${profile.id}`}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-genbi-gold px-5 py-2.5 text-sm font-bold text-bi-navy shadow-sm transition-colors hover:bg-amber-400"
          >
            <Printer className="h-4 w-4" />
            <span>Buka &amp; Cetak Rapor PDF</span>
          </Link>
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

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Form Edit Kontak */}
        <form
          onSubmit={(e) => void handleSaveBasicProfile(e)}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
            <User className="h-4 w-4 text-genbi-blue" />
            <span>Edit Data Kontak</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Data akademik (NIM, Fakultas, Prodi, Divisi) dikelola oleh admin
            jika memerlukan perubahan.
          </p>

          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="profile-whatsapp"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Nomor WhatsApp Aktif *
              </label>
              <input
                id="profile-whatsapp"
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="081234567890"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Email Pribadi (Opsional)
              </label>
              <input
                id="profile-email"
                type="email"
                value={personalEmail}
                onChange={(e) => setPersonalEmail(e.target.value)}
                placeholder="nama@email.com"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
              />
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-bi-navy px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{savingProfile ? "Menyimpan..." : "Simpan Profil"}</span>
            </button>
          </div>
        </form>

        {/* Form Ubah PIN */}
        <form
          onSubmit={(e) => void handleChangePin(e)}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
            <KeyRound className="h-4 w-4 text-genbi-gold" />
            <span>Ubah PIN / Password Login</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Masukkan PIN saat ini dan PIN baru (minimal 6 karakter/digit).
          </p>

          <div className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="current-pin"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                PIN / Password Saat Ini *
              </label>
              <input
                id="current-pin"
                type="password"
                autoComplete="current-password"
                required
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
              />
            </div>

            <div>
              <label
                htmlFor="new-pin"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                PIN / Password Baru *
              </label>
              <input
                id="new-pin"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                maxLength={72}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
              />
            </div>

            <div>
              <label
                htmlFor="confirm-pin"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Ulangi PIN / Password Baru *
              </label>
              <input
                id="confirm-pin"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                maxLength={72}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
              />
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={savingPin}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-bi-navy bg-white px-5 py-2.5 text-sm font-semibold text-bi-navy transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              {savingPin ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              <span>{savingPin ? "Memperbarui..." : "Perbarui PIN"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

