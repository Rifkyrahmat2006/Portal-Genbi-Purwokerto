// Pesan hasil alur Google. URL hanya membawa kodenya, sehingga teks tidak bisa disisipkan dari luar.
export const GOOGLE_NOTICES = {
  tertaut: { ok: true, text: "Akun Google berhasil dihubungkan. Anda bisa masuk dengan Google." },
  "belum-tertaut": {
    ok: false,
    text: "Akun Google ini belum dihubungkan. Masuk dengan PIN dulu, lalu hubungkan lewat menu Profil.",
  },
  "email-beda": { ok: false, text: "Email akun Google harus sama dengan email kampus di profil Anda." },
  "belum-terverifikasi": { ok: false, text: "Email akun Google tersebut belum terverifikasi." },
  "sudah-dipakai": { ok: false, text: "Akun Google ini sudah dihubungkan ke akun portal lain." },
  "tidak-aktif": { ok: false, text: "Hanya akun aktif yang dapat menghubungkan Google." },
  dibatalkan: { ok: false, text: "Proses masuk dengan Google dibatalkan." },
  gagal: { ok: false, text: "Masuk dengan Google gagal. Silakan coba lagi." },
} as const;

export type GoogleNotice = keyof typeof GOOGLE_NOTICES;

export const getGoogleNotice = (code: string | string[] | undefined) =>
  typeof code === "string" && Object.hasOwn(GOOGLE_NOTICES, code) ? GOOGLE_NOTICES[code as GoogleNotice] : null;
