import { ExternalLink, Megaphone, Pin } from "lucide-react";
import type { Tables } from "@/types/database";

type AnnouncementRow = Pick<
  Tables<"announcements">,
  | "id"
  | "title"
  | "content"
  | "target_type"
  | "target_divisions"
  | "is_pinned"
  | "attachment_url"
  | "created_at"
>;

interface AnnouncementsCardProps {
  announcements: AnnouncementRow[];
}

function formatDateId(isoString: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(isoString));
}

export function AnnouncementsCard({ announcements }: AnnouncementsCardProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-genbi-blue" />
          <h2 className="text-base font-bold text-bi-navy">Papan Pengumuman</h2>
        </div>
        <span className="text-xs font-medium text-slate-500">
          {announcements.length} info aktif
        </span>
      </div>

      {announcements.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-sm text-slate-500">
          Belum ada pengumuman terbaru untuk divisi Anda.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {announcements.map((item) => (
            <article
              key={item.id}
              className={`rounded-xl border p-4 ${
                item.is_pinned
                  ? "border-genbi-gold/50 bg-amber-50/40"
                  : "border-slate-200 bg-slate-50/50"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-genbi-gold px-2 py-0.5 text-[11px] font-bold text-bi-navy">
                      <Pin className="h-3 w-3" />
                      Disematkan
                    </span>
                  )}
                  <span className="rounded-full bg-bi-navy/10 px-2 py-0.5 text-[11px] font-semibold text-bi-navy">
                    {item.target_type === "all"
                      ? "Semua Anggota"
                      : (item.target_divisions ?? []).join(", ") || "Divisi"}
                  </span>
                </div>
                <time className="text-xs text-slate-500">
                  {formatDateId(item.created_at)}
                </time>
              </div>

              <h3 className="mt-2 text-sm font-bold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {item.content}
              </p>

              {item.attachment_url && (
                <a
                  href={item.attachment_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-genbi-blue hover:text-bi-navy hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Lihat Lampiran</span>
                </a>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

