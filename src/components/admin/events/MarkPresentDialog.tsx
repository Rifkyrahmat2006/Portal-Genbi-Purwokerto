"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { markPresent } from "@/server/actions/admin";

export type MarkedAttendance = Extract<Awaited<ReturnType<typeof markPresent>>, { ok: true }>["data"];

/**
 * Formulir alasan presensi manual. Sengaja tidak memakai window.prompt: browser dapat memblokirnya
 * tanpa tanda apa pun, sehingga tombolnya terlihat mati.
 */
export function MarkPresentDialog({
  eventId,
  member,
  onClose,
  onSaved,
}: {
  eventId: string;
  member: { user_id: string; full_name: string; nim: string };
  onClose: () => void;
  onSaved: (attendance: MarkedAttendance) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await markPresent({ eventId, userId: member.user_id, reason });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSaved(result.data);
    } catch {
      setError("Gagal menyimpan. Muat ulang halaman, lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mark-present-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="mark-present-title" className="text-base font-bold text-bi-navy">
            Tandai Hadir Manual
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Batal"
            className="-m-2 flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          <strong>{member.full_name}</strong> ({member.nim})
        </p>

        <label className="mt-4 block text-sm font-semibold text-slate-700">
          Alasan *
          <textarea
            autoFocus
            required
            minLength={5}
            maxLength={500}
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Misalnya: GPS tidak akurat"
            className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-normal focus:border-genbi-blue focus:outline-none"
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
          className="mt-4 min-h-[44px] w-full rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {busy ? "Menyimpan..." : "Tandai Hadir"}
        </button>
      </form>
    </div>
  );
}
