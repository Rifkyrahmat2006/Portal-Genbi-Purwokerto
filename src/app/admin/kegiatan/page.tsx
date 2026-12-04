import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";
import { requireAdminPage } from "@/server/session";
import { AdminEventsClient } from "@/components/admin/events/AdminEventsClient";

export const metadata: Metadata = {
  title: "Kegiatan & QR Absensi",
};

async function AdminEventsLoader() {
  await connection();
  await requireAdminPage();
  const eventRows = await db().select().from(events).orderBy(desc(events.start_time));

  return (
    <AdminEventsClient
      initialEvents={eventRows}
    />
  );
}

export default function AdminKegiatanPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-14 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AdminEventsLoader />
    </Suspense>
  );
}

