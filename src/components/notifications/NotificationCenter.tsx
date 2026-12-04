"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { PushToggle } from "@/components/notifications/PushToggle";
import { formatWibDateTime } from "@/lib/event-helpers";
import { markRead } from "@/server/actions/notifications";

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  url: string;
  read_at: string | null;
  created_at: string;
}

export function NotificationCenter({ initialItems }: { initialItems: NotificationItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const unread = items.filter((item) => !item.read_at).length;

  const readLocally = (id?: string) =>
    setItems((prev) =>
      prev.map((item) => (!id || item.id === id ? { ...item, read_at: item.read_at ?? new Date().toISOString() } : item))
    );

  async function open(item: NotificationItem) {
    readLocally(item.id);
    await markRead(item.id).catch(() => null);
    router.push(item.url);
  }

  async function readAll() {
    readLocally();
    await markRead().catch(() => null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-bi-navy">Notifikasi</h1>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => void readAll()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-bi-navy hover:bg-slate-50"
          >
            <CheckCheck className="h-4 w-4" />
            Tandai semua dibaca
          </button>
        )}
      </div>

      <PushToggle />

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada notifikasi.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => void open(item)}
                className={`block w-full rounded-2xl border p-4 text-left shadow-sm transition-colors hover:border-genbi-blue ${
                  item.read_at ? "border-slate-200 bg-white" : "border-blue-200 bg-blue-50/60"
                }`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-sm font-bold text-bi-navy">{item.title}</span>
                  {!item.read_at && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-red-600" aria-label="Belum dibaca" />}
                </span>
                <span className="mt-1 line-clamp-3 block text-sm text-slate-600">{item.body}</span>
                <span className="mt-2 block text-xs text-slate-400">{formatWibDateTime(item.created_at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
