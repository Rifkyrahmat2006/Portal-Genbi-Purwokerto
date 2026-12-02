import Link from "next/link";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import type {
  AttendanceStatus,
  EventCategory,
  VerificationStatus,
} from "@/types/database";

export interface UpcomingEventItem {
  id: string;
  title: string;
  category: EventCategory;
  location: string;
  start_time: string;
  end_time: string;
  is_mandatory: boolean;
  attendance?: {
    status: AttendanceStatus;
    verification_status: VerificationStatus;
  } | null;
}

interface UpcomingEventsCardProps {
  events: UpcomingEventItem[];
}

const CATEGORY_LABELS: Record<EventCategory, string> = {
  rapat: "Rapat",
  proker: "Program Kerja",
  kegiatan_bi: "Kegiatan BI",
  nasional: "Nasional",
  lainnya: "Lainnya",
};

function getDateParts(isoString: string) {
  const date = new Date(isoString);
  const day = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
  const month = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
  const time = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
  return { day, month, time };
}

function getAttendanceBadge(
  attendance: UpcomingEventItem["attendance"]
): { label: string; className: string } | null {
  if (!attendance) return null;
  if (attendance.verification_status === "pending") {
    return {
      label: "Menunggu Verifikasi",
      className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
    };
  }
  if (attendance.verification_status === "rejected") {
    return {
      label: "Absensi Ditolak",
      className: "bg-red-50 text-red-700 ring-1 ring-red-200",
    };
  }
  if (attendance.status === "hadir") {
    return {
      label: "Sudah Hadir",
      className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    };
  }
  return {
    label: attendance.status.toUpperCase(),
    className: "bg-slate-100 text-slate-700",
  };
}

export function UpcomingEventsCard({ events }: UpcomingEventsCardProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-genbi-blue" />
          <h2 className="text-base font-bold text-bi-navy">
            Agenda Kegiatan Terdekat
          </h2>
        </div>
        <Link
          href="/absensi"
          className="text-xs font-semibold text-genbi-blue hover:text-bi-navy hover:underline"
        >
          Lihat Semua
        </Link>
      </div>

      {events.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-sm text-slate-500">
          Belum ada agenda kegiatan mendatang dalam waktu dekat.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {events.map((event) => {
            const start = getDateParts(event.start_time);
            const end = getDateParts(event.end_time);
            const badge = getAttendanceBadge(event.attendance);

            return (
              <div
                key={event.id}
                className="flex gap-3.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
              >
                <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-bi-navy text-white">
                  <span className="text-lg font-extrabold leading-none">
                    {start.day}
                  </span>
                  <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-genbi-gold">
                    {start.month}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-genbi-blue">
                      {CATEGORY_LABELS[event.category]}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        event.is_mandatory
                          ? "bg-amber-50 text-amber-800"
                          : "bg-slate-200/70 text-slate-600"
                      }`}
                    >
                      {event.is_mandatory ? "Wajib" : "Opsional"}
                    </span>
                    {badge && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-1.5 truncate text-sm font-bold text-slate-900">
                    {event.title}
                  </h3>

                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {start.time} – {end.time} WIB
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{event.location}</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

