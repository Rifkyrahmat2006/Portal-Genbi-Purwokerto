import Link from "next/link";
import { CalendarCheck2, Camera, CheckCircle2, Share2 } from "lucide-react";

export interface TodayUnattendedEvent {
  id: string;
  title: string;
  location: string;
  start_time: string;
  end_time: string;
  /** Sudah dimulai; selain itu baru akan dibuka hari ini. */
  is_open: boolean;
}

export interface MedsosMonthlyStatus {
  periodMonthLabel: string;
  totalTargets: number;
  submittedCount: number;
  rejectedCount: number;
  missingAccountNames?: string[];
}

interface PriorityTasksCardProps {
  todayEvents: TodayUnattendedEvent[];
  medsosStatus: MedsosMonthlyStatus;
}

function formatWibTime(isoString: string) {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(isoString));
}

export function PriorityTasksCard({
  todayEvents,
  medsosStatus,
}: PriorityTasksCardProps) {
  const remainingMedsos = Math.max(
    0,
    medsosStatus.totalTargets - medsosStatus.submittedCount
  );
  const medsosIncomplete =
    medsosStatus.totalTargets > 0 && remainingMedsos > 0;
  const hasRejectedMedsos = medsosStatus.rejectedCount > 0;
  const firstEvent = todayEvents[0];

  const missingNamesText =
    medsosStatus.missingAccountNames &&
    medsosStatus.missingAccountNames.length > 0
      ? medsosStatus.missingAccountNames.slice(0, 2).join(", ") +
        (medsosStatus.missingAccountNames.length > 2
          ? ` (+${medsosStatus.missingAccountNames.length - 2} lainnya)`
          : "")
      : `${medsosStatus.submittedCount} dari ${medsosStatus.totalTargets} akun wajib telah dilaporkan`;

  return (
    <section
      aria-label="Tugas Prioritas"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      {/* Kartu Kiri: Absensi Hari Ini */}
      {firstEvent ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200/80 bg-[#FFFBEB] p-4 shadow-xs sm:px-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Camera className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                {firstEvent.is_open ? "ABSENSI SEDANG DIBUKA" : `ABSENSI DIBUKA PUKUL ${formatWibTime(firstEvent.start_time)}`}
                {todayEvents.length > 1
                  ? ` (+${todayEvents.length - 1} LAINNYA)`
                  : ""}
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                {firstEvent.title}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-600">
                {firstEvent.location} • {formatWibTime(firstEvent.start_time)} -{" "}
                {formatWibTime(firstEvent.end_time)} WIB
              </p>
            </div>
          </div>

          <Link
            href={`/absensi?mode=selfie&event=${firstEvent.id}`}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-bi-navy px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-genbi-blue"
          >
            {firstEvent.is_open ? "Absen Selfie" : "Lihat"}
          </Link>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:px-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CalendarCheck2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                ABSENSI HARI INI
              </p>
              <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                Tidak Ada Absensi Tertunda
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                Tidak ada absensi yang sedang atau akan dibuka hari ini.
              </p>
            </div>
          </div>

          <Link
            href="/absensi"
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-bi-navy transition-colors hover:bg-slate-100"
          >
            Riwayat
          </Link>
        </div>
      )}

      {/* Kartu Kanan: Laporan Medsos Bulan Berjalan */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:px-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              medsosIncomplete || hasRejectedMedsos
                ? "bg-blue-50 text-genbi-blue"
                : "bg-emerald-50 text-emerald-600"
            }`}
          >
            {medsosIncomplete || hasRejectedMedsos ? (
              <Share2 className="h-5 w-5" />
            ) : (
              <CheckCircle2 className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-genbi-blue">
              LAPORAN MEDSOS {medsosStatus.periodMonthLabel}
            </p>
            <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
              {medsosIncomplete
                ? `${remainingMedsos} Akun Wajib Belum Dilaporkan`
                : hasRejectedMedsos
                  ? `${medsosStatus.rejectedCount} Laporan Perlu Unggah Ulang`
                  : "Semua Akun Wajib Sudah Dilaporkan"}
            </p>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {medsosIncomplete
                ? missingNamesText
                : hasRejectedMedsos
                  ? "Perbaiki unggahan yang ditolak admin pada menu Laporan."
                  : `${medsosStatus.submittedCount} / ${medsosStatus.totalTargets} target terpenuhi bulan ini.`}
            </p>
          </div>
        </div>

        <Link
          href="/medsos"
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-bi-navy shadow-2xs transition-colors hover:bg-slate-50"
        >
          {medsosIncomplete || hasRejectedMedsos ? "Lengkapi" : "Lihat"}
        </Link>
      </div>
    </section>
  );
}
