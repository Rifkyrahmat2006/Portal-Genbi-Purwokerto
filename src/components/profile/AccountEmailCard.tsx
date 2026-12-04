"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";
import { Toast } from "@/components/shared/Toast";
import { changeOwnEmail } from "@/server/actions/auth";

const inputClass =
  "min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-genbi-blue";

/** Ganti email login akun pusat, dikonfirmasi dengan PIN. */
export function AccountEmailCard({ email }: { email: string | null }) {
  const router = useRouter();
  const [nextEmail, setNextEmail] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const result = await changeOwnEmail({ email: nextEmail, currentPin: pin });
      if (!result.ok) {
        setFeedback({ type: "error", text: result.error });
        return;
      }
      setNextEmail("");
      setPin("");
      setFeedback({ type: "success", text: "Email akun diperbarui. Bila memakai Google, hubungkan lagi." });
      // Buang kode hasil Google lama dari URL agar pesannya tidak muncul lagi
      router.replace("/profil");
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Terjadi gangguan jaringan. Silakan coba lagi." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <h2 className="flex items-center gap-2 text-base font-bold text-bi-navy">
        <Mail className="h-4 w-4 text-genbi-blue" />
        <span>Email Akun</span>
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {email ? (
          <>
            Saat ini <strong className="break-all">{email}</strong>.
          </>
        ) : (
          "Email belum diisi."
        )}{" "}
        Dipakai untuk login dan menghubungkan Google.
      </p>

      {feedback && <Toast type={feedback.type} message={feedback.text} onClose={() => setFeedback(null)} />}

      <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="account-email" className="mb-1 block text-xs font-semibold text-slate-700">
            Email Baru *
          </label>
          <input
            id="account-email"
            type="email"
            autoComplete="email"
            required
            maxLength={190}
            value={nextEmail}
            onChange={(event) => setNextEmail(event.target.value)}
            placeholder="nama@email.com"
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="account-email-pin" className="mb-1 block text-xs font-semibold text-slate-700">
            PIN / Password Saat Ini *
          </label>
          <input
            id="account-email-pin"
            type="password"
            autoComplete="current-password"
            required
            maxLength={72}
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-xl bg-bi-navy px-5 text-sm font-semibold text-white shadow-sm hover:bg-genbi-blue disabled:opacity-60"
        >
          {busy ? "Menyimpan..." : "Ganti Email"}
        </button>
      </div>
    </form>
  );
}
