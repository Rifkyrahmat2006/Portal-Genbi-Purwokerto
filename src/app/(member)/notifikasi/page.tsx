import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { listNotifications } from "@/server/services/notifications";
import { requireMember } from "@/server/session";

export const metadata: Metadata = {
  title: "Notifikasi",
};

async function NotificationLoader() {
  await connection();
  const actor = await requireMember();
  const items = (await listNotifications(actor)).map(({ id, title, body, url, read_at, created_at }) => ({
    id,
    title,
    body,
    url,
    read_at,
    created_at,
  }));
  return <NotificationCenter key={items[0]?.id ?? "kosong"} initialItems={items} />;
}

export default function NotificationPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />}>
      <NotificationLoader />
    </Suspense>
  );
}
