import { ExternalLink, Megaphone, Pin } from "lucide-react";
import { toSafeHttpUrl } from "@/lib/security-helpers";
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
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-genbi-blue" />
          <h2 className="text-base font-bold text-bi-navy">Papan Pengumuman</h2>
        </div>
        <span className="text-xs font-medium text-slate-400">Terbaru</span>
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
                  ? "border-blue-200 bg-blue-50/40"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="flex items-start gap-1.5 text-sm font-bold text-slate-900">
                  {item.is_pinned && (
                    <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 rotate-45 text-rose-500" />
                  )}
                  <span>{item.title}</span>
                </h3>
                <time className="shrink-0 text-[11px] font-medium text-slate-400">
                  {formatDateId(item.created_at)}
                </time>
              </div>

              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                {item.content}
              </p>

              {(item.target_type === "division" ||
                toSafeHttpUrl(item.attachment_url)) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  {item.target_type === "division" && (
                    <span className="rounded-full bg-bi-navy/10 px-2 py-0.5 text-[10px] font-semibold text-bi-navy">
                      {(item.target_divisions ?? []).join(", ") || "Divisi"}
                    </span>
                  )}
                  {(() => {
                    const safeUrl = toSafeHttpUrl(item.attachment_url);
                    if (!safeUrl) return null;
                    return (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-genbi-blue hover:text-bi-navy hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Lihat Lampiran</span>
                      </a>
                    );
                  })()}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
