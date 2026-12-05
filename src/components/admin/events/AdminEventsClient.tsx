"use client";

import { useMemo, useState } from "react";
import {
  CalendarPlus,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  MapPin,
  Search,
  Trash2,
} from "lucide-react";
import { deleteEvent } from "@/server/actions/admin";
import {
  EVENT_CATEGORIES,
  EVENT_CATEGORY_LABELS,
  formatWibDateRange,
} from "@/lib/event-helpers";
import {
  EventFormModal,
  type AdminEventRow,
} from "@/components/admin/events/EventFormModal";
import { EventAttendanceModal } from "@/components/admin/events/EventAttendanceModal";
import { canManage, type CampusAccess } from "@/lib/campus-access";
import { CampusBadge } from "@/components/shared/CampusSelect";
import type { EventCategory } from "@/types/database";

interface AdminEventsClientProps {
  initialEvents: AdminEventRow[];
  access: CampusAccess;
}

export function AdminEventsClient({
  initialEvents,
  access,
}: AdminEventsClientProps) {
  const [events, setEvents] = useState<AdminEventRow[]>(initialEvents);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | EventCategory>(
    "all"
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AdminEventRow | null>(null);
  const [attendanceEvent, setAttendanceEvent] = useState<AdminEventRow | null>(
    null
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const matchesCat =
        categoryFilter === "all" || ev.category === categoryFilter;
      const matchesQuery =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [categoryFilter, events, searchQuery]);

  function handleSaved(saved: AdminEventRow, isEdit: boolean) {
    setEvents((prev) => {
      if (isEdit) {
        return prev.map((ev) => (ev.id === saved.id ? saved : ev));
      }
      return [saved, ...prev];
    });
    setFormOpen(false);
    setEditingEvent(null);
  }

  async function handleDelete(eventItem: AdminEventRow) {
    const confirmed = window.confirm(
      `Hapus kegiatan "${eventItem.title}"? Seluruh data absensi terkait kegiatan ini juga akan terhapus.`
    );
    if (!confirmed) return;

    setDeletingId(eventItem.id);
    try {
      const result = await deleteEvent(eventItem.id);
      if (result.ok) {
        setEvents((prev) => prev.filter((ev) => ev.id !== eventItem.id));
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-bi-navy">
            Manajemen Kegiatan &amp; Lokasi Absensi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola agenda kegiatan GenBI UMP, koordinat geofencing GPS untuk
            absensi selfie, dan unduh rekap kehadiran Excel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEvent(null);
            setFormOpen(true);
          }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-genbi-blue"
        >
          <CalendarPlus className="h-4 w-4 text-genbi-gold" />
          <span>Buat Kegiatan</span>
        </button>
      </div>

      {/* Filter & Pencarian */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul kegiatan atau lokasi..."
            className="block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm focus:border-genbi-blue focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as "all" | EventCategory)
          }
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none sm:w-52"
        >
          <option value="all">Semua Kategori</option>
          {EVENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {EVENT_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
      </div>

      {/* Daftar Kegiatan */}
      {filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada kegiatan yang sesuai. Klik <strong>Buat Kegiatan</strong>{" "}
          untuk menambahkan agenda baru.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredEvents.map((ev) => {
            const hasCoords = ev.latitude != null && ev.longitude != null;

            return (
              <article
                key={ev.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CampusBadge campusId={ev.campus_id} />
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-genbi-blue">
                        {EVENT_CATEGORY_LABELS[ev.category]}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          ev.is_mandatory
                            ? "bg-amber-50 text-amber-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {ev.is_mandatory ? "Wajib" : "Opsional"}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {ev.target_type === "all"
                          ? "Semua Anggota"
                          : ev.target_type === "division"
                            ? `Divisi: ${(ev.target_divisions ?? []).join(", ")}`
                            : "Peserta Spesifik"}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          hasCoords
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {hasCoords
                          ? `GPS Radius ${ev.radius_meters} m`
                          : "Koordinat GPS Belum Diatur"}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-bi-navy">
                      {ev.title}
                    </h2>

                    <p className="text-xs font-medium text-slate-600 sm:text-sm">
                      {formatWibDateRange(ev.start_time, ev.end_time)}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>{ev.location}</span>
                      </span>
                      {hasCoords && (
                        <a
                          href={`https://maps.google.com/?q=${ev.latitude},${ev.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-genbi-blue hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>
                            {ev.latitude?.toFixed(5)}, {ev.longitude?.toFixed(5)}
                          </span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAttendanceEvent(ev)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      <span>Kehadiran &amp; Excel</span>
                    </button>

                    {canManage(access, ev.campus_id) && (
                      <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEvent(ev);
                        setFormOpen(true);
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-4 w-4" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDelete(ev)}
                      disabled={deletingId === ev.id}
                      aria-label={`Hapus ${ev.title}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Hapus</span>
                    </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {formOpen && (
        <EventFormModal
          initialEvent={editingEvent}
          access={access}
          onClose={() => {
            setFormOpen(false);
            setEditingEvent(null);
          }}
          onSaved={handleSaved}
        />
      )}

      {attendanceEvent && (
        <EventAttendanceModal
          event={attendanceEvent}
          access={access}
          onClose={() => setAttendanceEvent(null)}
        />
      )}
    </div>
  );
}
