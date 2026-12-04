"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";
import { setCampusEmail } from "@/server/actions/auth";

/** Pengingat untuk akun yang dibuat sebelum email kampus diwajibkan. */
export function CampusEmailPrompt({ userId }: { userId: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const result = await setCampusEmail(userId, email);
      if (result.ok) router.refresh();
      else setError(result.error);
    } catch {
      setError("Terjadi gangguan jaringan. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
        <Mail className="h-4 w-4 shrink-0" />
        Lengkapi email kampus Anda
      </p>
      <p className="mt-1 text-xs text-amber-900">Email kampus wajib diisi dan hanya bisa diisi sekali.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Email kampus"
          placeholder="Email mahasiswa dari kampus"
          className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3.5 text-sm text-slate-900 focus:border-genbi-blue focus:outline-none"
        />
        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] shrink-0 rounded-xl bg-bi-navy px-5 text-sm font-semibold text-white hover:bg-genbi-blue disabled:opacity-60"
        >
          {saving ? "Menyimpan..." : "Simpan"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
