import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";
import { db } from "@/db";
import { achievements, attendances, busynessRecords, events, medsosReports, medsosTargets, profiles } from "@/db/schema";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { getCampusAccess } from "@/server/campus-access";
import { ownedBy } from "@/server/scope";
import { requireAdminPage } from "@/server/session";
import { AdminValidationClient } from "@/components/admin/validation/AdminValidationClient";

export const metadata: Metadata = {
  title: "Antrean Validasi Berkas",
};

async function AdminValidationLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireAdminPage();
  const access = await getCampusAccess(actor, (await searchParams).kampus);
  const scope = access.scope ?? undefined;
  const memberFilter = ownedBy(profiles.campus_id, actor, scope);
  // Hanya data milik anggota dalam cakupan kampus
  const ownMembers = (column: MySqlColumn) =>
    memberFilter ? inArray(column, db().select({ id: profiles.id }).from(profiles).where(memberFilter)) : undefined;

  const [profileRows, eventRows, targetRows, attendanceRows, reportRows, achievementRows, busynessRows] =
    await Promise.all([
      db().select({ id: profiles.id, nim: profiles.nim, full_name: profiles.full_name, division: profiles.division }).from(profiles).where(memberFilter),
      db().select({ id: events.id, title: events.title, location: events.location, start_time: events.start_time }).from(events),
      db()
        .select({ id: medsosTargets.id, account_name: medsosTargets.account_name, account_handle: medsosTargets.account_handle, platform: medsosTargets.platform })
        .from(medsosTargets),
      db()
        .select()
        .from(attendances)
        .where(
          and(
            or(eq(attendances.method, "manual"), eq(attendances.verification_status, "pending")),
            ownMembers(attendances.user_id)
          )
        )
        .orderBy(desc(attendances.created_at))
        .limit(200),
      db().select().from(medsosReports).where(ownMembers(medsosReports.user_id)).orderBy(desc(medsosReports.created_at)).limit(200),
      db().select().from(achievements).where(ownMembers(achievements.user_id)).orderBy(desc(achievements.created_at)).limit(200),
      db().select().from(busynessRecords).where(ownMembers(busynessRecords.user_id)).orderBy(desc(busynessRecords.created_at)).limit(200),
    ]);

  return (
    <>
      {access.isPusat && <CampusFilter basePath="/admin/validasi" selected={access.scope} />}
    <AdminValidationClient
      profiles={profileRows}
      events={eventRows}
      medsosTargets={targetRows}
      initialAttendances={attendanceRows}
      initialMedsosReports={reportRows}
      initialAchievements={achievementRows}
      initialBusyness={busynessRows}
      key={access.scope ?? "semua"}
    />
    </>
  );
}

export default function AdminValidasiPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-12 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AdminValidationLoader searchParams={searchParams} />
    </Suspense>
  );
}

