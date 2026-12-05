"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Phone,
  Search,
  Shield,
  UserCheck,
  UserX,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { unwrap } from "@/lib/action-result";
import { setCampusEmail, setMemberStatus } from "@/server/actions/auth";
import { validatePinOrPassword } from "@/lib/auth-helpers";
import type { CampusAccess } from "@/lib/campus-access";
import { CampusBadge } from "@/components/shared/CampusSelect";
import {
  ACCOUNT_STATUS_LABELS,
  USER_ROLE_LABELS,
  formatWibDateOnly,
} from "@/lib/portal-helpers";
import { SafeAppError, toSafeErrorMessage } from "@/lib/security-helpers";
import type { AccountStatus, Tables, UserRole } from "@/types/database";
import { Toast } from "@/components/shared/Toast";
import { PusatAccessModal } from "@/components/admin/members/PusatAccessModal";

interface AdminMembersClientProps {
  initialMembers: Tables<"profiles">[];
  currentAdminId: string;
  currentAdminRole: UserRole;
  access: CampusAccess;
}

function toWhatsappLink(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, "");
  if (!digits) return null;
  const intl = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
}

export function AdminMembersClient({
  initialMembers,
  currentAdminId,
  currentAdminRole,
  access,
}: AdminMembersClientProps) {
  const router = useRouter();
  const [members, setMembers] = useState<Tables<"profiles">[]>(initialMembers);
  const [activeTab, setActiveTab] = useState<"pending" | "active">(() =>
    initialMembers.some((m) => m.status === "pending") ? "pending" : "active"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "other">("active");
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<Tables<"profiles"> | null>(
    null
  );
  const [resetPinValue, setResetPinValue] = useState("");
  const [resetPinConfirm, setResetPinConfirm] = useState("");
  const [resettingPin, setResettingPin] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isSuperAdmin = currentAdminRole === "super_admin";
  // Akun Super Admin lain hanya boleh diubah pusat
  const canTouch = (member: Tables<"profiles">) => access.isPusat || member.role !== "super_admin";

  // Pusat mengganti emailnya sendiri lewat Profil (dengan PIN)
  const canChangeEmail = (member: Tables<"profiles">) =>
    canTouch(member) && !(access.isPusat && member.id === currentAdminId);

  const [pusatTarget, setPusatTarget] = useState<Tables<"profiles"> | null>(null);
  const isPusatAccount = (member: Tables<"profiles">) => member.role === "super_admin" && member.campus_id === null;

  /** Tombol angkat/cabut akun pusat; hanya untuk pusat dan bukan akun sendiri. */
  const pusatButton = (member: Tables<"profiles">) =>
    access.isPusat && member.id !== currentAdminId && (isPusatAccount(member) || member.status === "active") ? (
      <button
        type="button"
        disabled={busyMemberId === member.id}
        onClick={() => setPusatTarget(member)}
        className="min-h-[32px] text-xs font-semibold text-amber-800 hover:underline disabled:opacity-60"
      >
        {isPusatAccount(member) ? "Cabut Pusat" : "Jadikan Pusat"}
      </button>
    ) : null;

  async function handleChangeEmail(member: Tables<"profiles">) {
    const next = window.prompt(`Email kampus untuk ${member.full_name}`, member.campus_email ?? "");
    if (!next?.trim() || next.trim() === member.campus_email) return;
    setFeedback(null);
    setBusyMemberId(member.id);
    try {
      const data = await unwrap(setCampusEmail(member.id, next));
      setMembers((prev) => prev.map((m) => (m.id === data.id ? data : m)));
      setFeedback({ type: "success", text: `Email kampus ${member.full_name} diperbarui.` });
    } catch (err) {
      setFeedback({ type: "error", text: toSafeErrorMessage(err, "Gagal mengubah email kampus.") });
    } finally {
      setBusyMemberId(null);
    }
  }

  const stats = useMemo(() => {
    const pending = members.filter((m) => m.status === "pending").length;
    const active = members.filter((m) => m.status === "active").length;
    const admins = members.filter(
      (m) =>
        m.status === "active" && (m.role === "admin" || m.role === "super_admin")
    ).length;
    const other = members.filter(
      (m) => m.status === "inactive" || m.status === "rejected"
    ).length;
    return { pending, active, admins, other };
  }, [members]);

  const pendingMembers = useMemo(
    () => members.filter((m) => m.status === "pending"),
    [members]
  );

  const filteredDirectory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter === "active" && m.status !== "active") return false;
      if (
        statusFilter === "other" &&
        m.status !== "inactive" &&
        m.status !== "rejected"
      ) {
        return false;
      }
      if (divisionFilter !== "all" && m.division !== divisionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.nim.toLowerCase().includes(q) ||
        m.faculty_name.toLowerCase().includes(q) ||
        m.prodi_name.toLowerCase().includes(q) ||
        m.division.toLowerCase().includes(q)
      );
    });
  }, [members, searchQuery, divisionFilter, statusFilter]);

  async function handleUpdateStatus(
    member: Tables<"profiles">,
    nextStatus: AccountStatus
  ) {
    if (!canTouch(member)) {
      setFeedback({
        type: "error",
        text: "Admin biasa tidak diizinkan mengubah status akun Super Admin.",
      });
      return;
    }

    setFeedback(null);
    setBusyMemberId(member.id);
    try {
      const data = await unwrap(setMemberStatus(member.id, nextStatus));

      setMembers((prev) => prev.map((m) => (m.id === data.id ? data : m)));
      setFeedback({
        type: "success",
        text: `Status akun ${member.full_name} berhasil diubah menjadi ${ACCOUNT_STATUS_LABELS[nextStatus]}.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal memperbarui status keanggotaan."),
      });
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleChangeRole(
    member: Tables<"profiles">,
    nextRole: UserRole
  ) {
    if (!isSuperAdmin || member.role === nextRole) return;
    setFeedback(null);
    setBusyMemberId(member.id);
    try {
      const res = await fetch("/api/admin/members/role", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: member.id, role: nextRole }),
      });

      const json = (await res.json()) as {
        error?: string;
        member?: { id: string; role: UserRole };
      };

      if (!res.ok || !json.member) {
        throw new SafeAppError(json.error ?? "Gagal mengubah role anggota.");
      }

      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id ? { ...m, role: json.member!.role } : m
        )
      );
      setFeedback({
        type: "success",
        text: `Role ${member.full_name} berhasil diubah menjadi ${USER_ROLE_LABELS[nextRole]}.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: toSafeErrorMessage(err, "Gagal mengubah role anggota."),
      });
    } finally {
      setBusyMemberId(null);
    }
  }

  function openResetPinModal(member: Tables<"profiles">) {
    setResetTarget(member);
    setResetPinValue("");
    setResetPinConfirm("");
    setResetError(null);
  }

  function closeResetPinModal() {
    setResetTarget(null);
    setResetPinValue("");
    setResetPinConfirm("");
    setResetError(null);
  }

  async function handleSubmitResetPin(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget || !isSuperAdmin) return;
    setResetError(null);

    const pinCheck = validatePinOrPassword(resetPinValue);
    if (!pinCheck.valid) {
      setResetError(pinCheck.error ?? "PIN baru tidak valid.");
      return;
    }

    if (resetPinValue.length > 72 || /\s/.test(resetPinValue)) {
      setResetError(
        "PIN / Password harus antara 6–72 karakter dan tidak mengandung spasi."
      );
      return;
    }

    if (resetPinValue !== resetPinConfirm) {
      setResetError("Konfirmasi PIN baru tidak cocok.");
      return;
    }

    setResettingPin(true);
    try {
      const res = await fetch("/api/admin/members/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          memberId: resetTarget.id,
          newPin: resetPinValue,
        }),
      });

      const json = (await res.json()) as {
        error?: string;
        message?: string;
      };

      if (!res.ok) {
        throw new SafeAppError(
          json.error ?? "Gagal mereset PIN / Password anggota."
        );
      }

      const targetName = resetTarget.full_name;
      closeResetPinModal();
      setFeedback({
        type: "success",
        text:
          json.message ??
          `PIN / Password ${targetName} berhasil direset. Sampaikan PIN sementara secara privat agar anggota segera menggantinya.`,
      });
    } catch (err) {
      setResetError(
        toSafeErrorMessage(err, "Gagal mereset PIN / Password anggota.")
      );
    } finally {
      setResettingPin(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-genbi-blue">
              <Users className="h-3.5 w-3.5" />
              <span>Manajemen Anggota GenBI</span>
            </div>
            <h1 className="mt-2 text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
              Validasi Pendaftar &amp; Direktori Anggota
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Setujui pendaftar mahasiswa baru, cari anggota berdasarkan
              Nama/NIM/Fakultas/Divisi, serta atur peran pengurus.
            </p>
          </div>
          {isSuperAdmin && (
            <span className="inline-flex items-center gap-1.5 self-start rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 ring-1 ring-amber-200">
              <Shield className="h-4 w-4 text-genbi-gold" />
              <span>Akses Ubah Role Aktif (Super Admin)</span>
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <p className="text-[11px] font-medium text-amber-800">
              Menunggu Persetujuan
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-900">
              {stats.pending}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
            <p className="text-[11px] font-medium text-emerald-700">
              Anggota Aktif
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-900">
              {stats.active}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
            <p className="text-[11px] font-medium text-genbi-blue">
              Pengurus / Admin
            </p>
            <p className="mt-1 text-2xl font-extrabold text-bi-navy">
              {stats.admins}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-medium text-slate-600">
              Nonaktif / Ditolak
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-800">
              {stats.other}
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <Toast type={feedback.type} message={feedback.text} onClose={() => setFeedback(null)} />
      )}

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("pending")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "pending"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <UserCheck className="h-4 w-4 shrink-0" />
          <span>Menunggu Persetujuan ({stats.pending})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("active")}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
            activeTab === "active"
              ? "bg-bi-navy text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span>Daftar Anggota Aktif ({stats.active})</span>
        </button>
      </div>

      {/* TAB 1: MENUNGGU PERSETUJUAN */}
      {activeTab === "pending" && (
        <section className="space-y-3">
          {pendingMembers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada pendaftar baru yang menunggu persetujuan saat ini.
            </div>
          ) : (
            pendingMembers.map((member) => {
              const waUrl = toWhatsappLink(member.whatsapp);
              const isBusy = busyMemberId === member.id;

              return (
                <article
                  key={member.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                          Pending Aktivasi
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          NIM {member.nim}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-semibold text-genbi-blue">
                          Divisi {member.division}
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-slate-900">
                        {member.full_name}
                      </h2>
                      <p className="text-xs text-slate-600">
                        {member.faculty_name} — {member.degree}{" "}
                        {member.prodi_name} · Angkatan GenBI{" "}
                        {member.batch_year}
                      </p>
                      <p className="flex flex-wrap items-center gap-2 break-all text-xs font-medium text-slate-700">
                        {access.isPusat && <CampusBadge campusId={member.campus_id} emptyLabel="Pusat" />}
                        {member.campus_email ?? "Email kampus belum diisi"}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500">
                        <span>Mendaftar {formatWibDateOnly(member.created_at)}</span>
                        {waUrl && member.whatsapp && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>{member.whatsapp}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(member, "rejected")}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>Tolak</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStatus(member, "active")}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        <span>Setujui Anggota</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: DAFTAR ANGGOTA AKTIF */}
      {activeTab === "active" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          {/* Pencarian & Filter */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari Nama, NIM, Fakultas, Prodi, atau Divisi..."
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pr-3.5 pl-10 text-sm outline-none focus:border-genbi-blue focus:bg-white"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-genbi-blue"
              >
                <option value="all">Semua Divisi</option>
                {access.divisionsByCampus[access.scope ?? ""].map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "active" | "other")
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-genbi-blue"
              >
                <option value="active">Status: Aktif ({stats.active})</option>
                <option value="other">
                  Nonaktif / Ditolak ({stats.other})
                </option>
              </select>
            </div>
          </div>

          {filteredDirectory.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Tidak ada anggota yang sesuai dengan filter pencarian.
            </p>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="space-y-3 md:hidden">
                {filteredDirectory.map((member) => {
                  const isBusy = busyMemberId === member.id;
                  const isSelf = member.id === currentAdminId;
                  return (
                    <article
                      key={member.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {member.full_name}
                          </p>
                          <p className="font-mono text-xs text-slate-600">
                            {member.nim} · GenBI {member.batch_year}
                          </p>
                        </div>
                        <span className="rounded-full bg-bi-navy/10 px-2.5 py-0.5 text-[11px] font-bold text-bi-navy">
                          {USER_ROLE_LABELS[member.role]}
                        </span>
                      </div>

                      <p className="mt-2 text-xs text-slate-600">
                        {member.faculty_name} · {member.degree}{" "}
                        {member.prodi_name}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-genbi-blue">
                        Divisi {member.division}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {access.isPusat && <CampusBadge campusId={member.campus_id} emptyLabel="Pusat" />}
                        <span className="break-all">{member.campus_email ?? "Email kampus belum diisi"}</span>
                        {canChangeEmail(member) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleChangeEmail(member)}
                            className="min-h-[32px] font-semibold text-genbi-blue hover:underline"
                          >
                            Ubah email
                          </button>
                        )}
                        {pusatButton(member)}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                        {isSuperAdmin ? (
                          <select
                            value={member.role}
                            disabled={isBusy || isSelf || !canTouch(member) || isPusatAccount(member)}
                            onChange={(e) =>
                              void handleChangeRole(
                                member,
                                e.target.value as UserRole
                              )
                            }
                            aria-label={`Ubah role ${member.full_name}`}
                            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-bi-navy disabled:opacity-60"
                          >
                            <option value="member">Anggota</option>
                            <option value="admin">Admin / Pengurus</option>
                            {(access.isPusat || member.role === "super_admin") && (
                              <option value="super_admin">{isPusatAccount(member) ? "Pusat (Super Admin)" : "Ketua (Super Admin)"}</option>
                            )}
                          </select>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {ACCOUNT_STATUS_LABELS[member.status]}
                          </span>
                        )}

                        {!isSelf && canTouch(member) && (
                          <div className="flex flex-wrap items-center gap-2">
                            {isSuperAdmin && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openResetPinModal(member)}
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>Reset PIN</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateStatus(
                                  member,
                                  member.status === "active"
                                    ? "inactive"
                                    : "active"
                                )
                              }
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                            >
                              {member.status === "active" ? (
                                <>
                                  <UserX className="h-3.5 w-3.5 text-rose-600" />
                                  <span>Nonaktifkan</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>Aktifkan</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-3">Anggota</th>
                      <th className="px-4 py-3">Fakultas &amp; Prodi</th>
                      <th className="px-4 py-3">Divisi</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDirectory.map((member) => {
                      const isBusy = busyMemberId === member.id;
                      const isSelf = member.id === currentAdminId;
                      const waUrl = toWhatsappLink(member.whatsapp);

                      return (
                        <tr key={member.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-slate-900">
                              {member.full_name}{" "}
                              {isSelf && (
                                <span className="ml-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-genbi-blue">
                                  Anda
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-xs text-slate-500">
                              {member.nim} · GenBI {member.batch_year}
                            </p>
                            <p className="break-all text-[11px] text-slate-500">
                              {member.campus_email ?? "Email kampus belum diisi"}
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              {access.isPusat && <CampusBadge campusId={member.campus_id} emptyLabel="Pusat" />}
                              {canChangeEmail(member) && (
                                <button
                                  type="button"
                                  disabled={busyMemberId === member.id}
                                  onClick={() => void handleChangeEmail(member)}
                                  className="text-[11px] font-semibold text-genbi-blue hover:underline"
                                >
                                  Ubah email
                                </button>
                              )}
                              {pusatButton(member)}
                            </div>
                            {waUrl && member.whatsapp && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline"
                              >
                                <Phone className="h-3 w-3" />
                                <span>{member.whatsapp}</span>
                              </a>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-700">
                            <p className="font-semibold text-slate-800">
                              {member.faculty_name}
                            </p>
                            <p className="text-slate-500">
                              {member.degree} - {member.prodi_name}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-genbi-blue">
                              {member.division}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            {isSuperAdmin ? (
                              <select
                                value={member.role}
                                disabled={isBusy || isSelf || !canTouch(member) || isPusatAccount(member)}
                                onChange={(e) =>
                                  void handleChangeRole(
                                    member,
                                    e.target.value as UserRole
                                  )
                                }
                                aria-label={`Ubah role ${member.full_name}`}
                                className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-bi-navy outline-none focus:border-genbi-blue disabled:opacity-60"
                              >
                                <option value="member">Anggota</option>
                                <option value="admin">Admin / Pengurus</option>
                                {(access.isPusat || member.role === "super_admin") && (
                              <option value="super_admin">{isPusatAccount(member) ? "Pusat (Super Admin)" : "Ketua (Super Admin)"}</option>
                            )}
                              </select>
                            ) : (
                              <span
                                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                                  member.role === "super_admin"
                                    ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                                    : member.role === "admin"
                                      ? "bg-bi-navy/10 text-bi-navy"
                                      : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {USER_ROLE_LABELS[member.role]}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            {isSelf ||
                            !canTouch(member) ? (
                              <span className="text-xs text-slate-400">-</span>
                            ) : (
                              <div className="inline-flex items-center justify-end gap-2">
                                {isSuperAdmin && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openResetPinModal(member)}
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-60"
                                  >
                                    <KeyRound className="h-3.5 w-3.5" />
                                    <span>Reset PIN</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleUpdateStatus(
                                      member,
                                      member.status === "active"
                                        ? "inactive"
                                        : "active"
                                    )
                                  }
                                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                                    member.status === "active"
                                      ? "border-slate-200 bg-white text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                  }`}
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : member.status === "active" ? (
                                    <UserX className="h-3.5 w-3.5" />
                                  ) : (
                                    <UserCheck className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {member.status === "active"
                                      ? "Nonaktifkan"
                                      : "Aktifkan"}
                                  </span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {pusatTarget && (
        <PusatAccessModal
          member={pusatTarget}
          onClose={() => setPusatTarget(null)}
          onSaved={(saved, text) => {
            setMembers((prev) => prev.map((m) => (m.id === saved.id ? saved : m)));
            setPusatTarget(null);
            setFeedback({ type: "success", text });
            router.refresh();
          }}
        />
      )}

      {resetTarget && isSuperAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pin-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 ring-1 ring-amber-200">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Reset PIN / Password Anggota</span>
                </div>
                <h2
                  id="reset-pin-title"
                  className="mt-2 text-lg font-bold text-bi-navy"
                >
                  {resetTarget.full_name}
                </h2>
                <p className="font-mono text-xs text-slate-500">
                  NIM {resetTarget.nim} · Divisi {resetTarget.division}
                </p>
              </div>
              <button
                type="button"
                onClick={closeResetPinModal}
                disabled={resettingPin}
                aria-label="Tutup modal reset PIN"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              PIN baru langsung di-hash oleh sistem autentikasi dan{" "}
              <span className="font-semibold text-slate-800">
                tidak pernah disimpan sebagai teks biasa (plaintext)
              </span>
              . Sarankan anggota mengganti PIN sementara di menu Profil setelah
              login.
            </p>

            {resetError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleSubmitResetPin(e)}
              className="mt-4 space-y-3"
            >
              <div>
                <label
                  htmlFor="admin-reset-pin"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  PIN / Password Baru (6–72 karakter, tanpa spasi) *
                </label>
                <input
                  id="admin-reset-pin"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={72}
                  value={resetPinValue}
                  onChange={(e) => setResetPinValue(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-reset-pin-confirm"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Ulangi PIN / Password Baru *
                </label>
                <input
                  id="admin-reset-pin-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  maxLength={72}
                  value={resetPinConfirm}
                  onChange={(e) => setResetPinConfirm(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeResetPinModal}
                  disabled={resettingPin}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resettingPin}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-bi-navy px-4 py-2 text-xs font-semibold text-white hover:bg-genbi-blue disabled:opacity-60"
                >
                  {resettingPin ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  <span>{resettingPin ? "Mereset..." : "Simpan PIN Baru"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

