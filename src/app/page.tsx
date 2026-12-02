import { QrCode, Award, Share2, ShieldCheck } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <header className="bg-bi-navy text-white shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-genbi-blue font-bold text-white ring-2 ring-genbi-gold/80">
              GB
            </div>
            <div>
              <p className="text-base font-bold leading-tight tracking-tight">
                Portal GenBI UMP
              </p>
              <p className="text-xs text-slate-200">
                Komisariat UMP · KPwBI Purwokerto
              </p>
            </div>
          </div>
          <span className="rounded-full bg-genbi-gold px-3 py-1 text-xs font-semibold text-bi-navy">
            Tahap 1 Siap
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-8 px-4 py-10 sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-bi-navy/10 px-3 py-1 text-xs font-semibold text-bi-navy">
            <ShieldCheck className="h-4 w-4 text-genbi-blue" />
            Fondasi Sistem Informasi &amp; Absensi GenBI UMP
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-bi-navy sm:text-3xl">
            Selamat Datang di Portal GenBI UMP
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Aplikasi terpusat berbasis Progressive Web App (PWA) untuk absensi
            kegiatan, laporan media sosial bulanan, pendataan prestasi,
            kesibukan, serta rapor evaluasi keaktifan penerima Beasiswa Bank
            Indonesia Universitas Muhammadiyah Purwokerto.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <QrCode className="h-6 w-6 text-genbi-blue" />
            <h2 className="mt-3 text-base font-semibold text-bi-navy">
              Absensi QR &amp; Manual
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pindai QR kegiatan secara cepat atau ajukan bukti kehadiran/izin
              secara online.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <Share2 className="h-6 w-6 text-genbi-blue" />
            <h2 className="mt-3 text-base font-semibold text-bi-navy">
              Laporan Medsos Bulanan
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pelaporan interaksi akun resmi KPwBI Purwokerto &amp; konten
              keaktifan pribadi.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <Award className="h-6 w-6 text-genbi-gold" />
            <h2 className="mt-3 text-base font-semibold text-bi-navy">
              Tracking &amp; Rapor Skor
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pantau prestasi, kesibukan, peringkat keaktifan, dan cetak rapor
              evaluasi.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
