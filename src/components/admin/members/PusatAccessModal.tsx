"use client";

import { useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { CAMPUSES } from "@/lib/campuses";
import { grantPusat, revokePusat } from "@/server/actions/auth";
import type { Tables } from "@/types/database";

const fieldClass =
  "mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-normal focus:border-genbi-blue focus:outline-none";

/** Mengangkat atau mencabut akun pusat, dikonfirmasi dengan PIN akun yang sedang masuk. */
export function PusatAccessModal({
  member,
  onClose,
  onSaved,
}: {
  member: Tables<"profiles">;
  onClose: () => void;
  onSaved: (member: Tables<"profiles">, message: string) => void;
}) {
  const revoking = member.campus_id === null;
  const [campusId, setCampusId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = revoking
        ? await revokePusat({ memberId: member.id, campusId, currentPin: pin })
        : await grantPusat({ memberId: member.id, currentPin: pin });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(
        result.data,
        revoking ? `Akses pusat ${member.full_name} dicabut.` : `${member.full_name} sekarang akun pusat.`
      );
    } catch {
      setError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pusat-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="pusat-title" className="flex items-center gap-2 text-base font-bold text-bi-navy">
            <ShieldCheck className="h-5 w-5 text-genbi-gold" />
            {revoking ? "Cabut Akses Pusat" : "Jadikan Akun Pusat"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="-m-2 flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-sm text-slate-600">
          <strong>{member.full_name}</strong> ({member.nim})
        </p>
        <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
          {revoking
            ? "Akun ini menjadi anggota biasa di kampus yang dipilih."
            : "Akun pusat mengelola ketiga kampus, setara dengan akun Anda (termasuk bisa mencabut akses Anda), dan tidak lagi ikut dinilai di skor atau leaderboard."}
        </p>

        {revoking && (
          <label className="mt-4 block text-sm font-semibold text-slate-700">
            Pindahkan ke kampus *
            <select required value={campusId} onChange={(e) => setCampusId(e.target.value)} className={fieldClass}>
              <option value="">Pilih kampus</option>
              {CAMPUSES.map((campus) => (
                <option key={campus.id} value={campus.id}>
                  {campus.shortName}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="mt-4 block text-sm font-semibold text-slate-700">
          PIN / Password Anda *
          <input
            type="password"
            autoComplete="current-password"
            required
            maxLength={72}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className={fieldClass}
          />
        </label>

        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-5 min-h-[44px] w-full rounded-xl bg-bi-navy px-5 text-sm font-semibold text-white hover:bg-genbi-blue disabled:opacity-60"
        >
          {busy ? "Menyimpan..." : revoking ? "Cabut Akses Pusat" : "Jadikan Pusat"}
        </button>
      </form>
    </div>
  );
}
