import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { getCampusAccess } from "@/server/campus-access";
import { ownedOrJoint } from "@/server/scope";
import { requireAdminPage } from "@/server/session";
import { AdminEventsClient } from "@/components/admin/events/AdminEventsClient";

export const metadata: Metadata = {
  title: "Kegiatan & QR Absensi",
};

async function AdminEventsLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireAdminPage();
  const access = await getCampusAccess(actor, (await searchParams).kampus);
  const eventRows = await db()
    .select()
    .from(events)
    .where(ownedOrJoint(events.campus_id, actor, access.scope ?? undefined))
    .orderBy(desc(events.start_time));

  return (
    <>
      {access.isPusat && <CampusFilter basePath="/admin/kegiatan" selected={access.scope} />}
    <AdminEventsClient
      initialEvents={eventRows}
      access={access}
      key={access.scope ?? "semua"}
    />
    </>
  );
}

export default function AdminKegiatanPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-14 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AdminEventsLoader searchParams={searchParams} />
    </Suspense>
  );
}

