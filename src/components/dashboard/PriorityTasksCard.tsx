import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  Share2,
} from "lucide-react";

export interface TodayUnattendedEvent {
  id: string;
  title: string;
  location: string;
  start_time: string;
  end_time: string;
}

export interface MedsosMonthlyStatus {
  periodMonthLabel: string;
  totalTargets: number;
  submittedCount: number;
  rejectedCount: number;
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
  const medsosIncomplete =
    medsosStatus.totalTargets > 0 &&
    medsosStatus.submittedCount < medsosStatus.totalTargets;
  const hasRejectedMedsos = medsosStatus.rejectedCount > 0;
  const hasAnyTask =
    todayEvents.length > 0 || medsosIncomplete || hasRejectedMedsos;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-genbi-blue" />
          <h2 className="text-base font-bold text-bi-navy">Tugas Prioritas</h2>
        </div>
        {hasAnyTask ? (
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
            Perlu Tindakan
          </span>
        ) : (
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            Lengkap
          </span>
        )}
      </div>

      {!hasAnyTask ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <p>
            Tidak ada absensi kegiatan hari ini yang tertunda, dan seluruh target
            laporan medsos wajib bulan {medsosStatus.periodMonthLabel} sudah
            lengkap.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {todayEvents.map((event) => (
            <div
              key={event.id}
              className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                  Kegiatan Hari Ini · Belum Absen
                </p>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                  {event.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {formatWibTime(event.start_time)} –{" "}
                  {formatWibTime(event.end_time)} WIB · {event.location}
                </p>
              </div>
              <Link
                href={`/absensi?mode=selfie&event=${event.id}`}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-genbi-blue"
              >
                <Camera className="h-4 w-4 text-genbi-gold" />
                <span>Absen Selfie</span>
              </Link>
            </div>
          ))}

          {(medsosIncomplete || hasRejectedMedsos) && (
            <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-genbi-blue" />
                <div>
                  <p className="text-sm font-bold text-bi-navy">
                    Laporan Medsos Wajib ({medsosStatus.periodMonthLabel})
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {medsosStatus.submittedCount} dari{" "}
                    {medsosStatus.totalTargets} akun wajib telah dilaporkan.
                    {hasRejectedMedsos
                      ? ` Terdapat ${medsosStatus.rejectedCount} laporan ditolak yang perlu diperbaiki.`
                      : ""}
                  </p>
                </div>
              </div>
              <Link
                href="/medsos"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-genbi-blue px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-bi-navy"
              >
                <Share2 className="h-4 w-4" />
                <span>Lengkapi Laporan</span>
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

