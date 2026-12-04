import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { achievements, attendances, busynessRecords, events, medsosReports, medsosTargets, profiles } from "@/db/schema";
import { requireAdminPage } from "@/server/session";
import { AdminValidationClient } from "@/components/admin/validation/AdminValidationClient";

export const metadata: Metadata = {
  title: "Antrean Validasi Berkas",
};

async function AdminValidationLoader() {
  await connection();
  await requireAdminPage();

  const [profileRows, eventRows, targetRows, attendanceRows, reportRows, achievementRows, busynessRows] =
    await Promise.all([
      db().select({ id: profiles.id, nim: profiles.nim, full_name: profiles.full_name, division: profiles.division }).from(profiles),
      db().select({ id: events.id, title: events.title, location: events.location, start_time: events.start_time }).from(events),
      db()
        .select({ id: medsosTargets.id, account_name: medsosTargets.account_name, account_handle: medsosTargets.account_handle, platform: medsosTargets.platform })
        .from(medsosTargets),
      db()
        .select()
        .from(attendances)
        .where(or(eq(attendances.method, "manual"), eq(attendances.verification_status, "pending")))
        .orderBy(desc(attendances.created_at))
        .limit(200),
      db().select().from(medsosReports).orderBy(desc(medsosReports.created_at)).limit(200),
      db().select().from(achievements).orderBy(desc(achievements.created_at)).limit(200),
      db().select().from(busynessRecords).orderBy(desc(busynessRecords.created_at)).limit(200),
    ]);

  return (
    <AdminValidationClient
      profiles={profileRows}
      events={eventRows}
      medsosTargets={targetRows}
      initialAttendances={attendanceRows}
      initialMedsosReports={reportRows}
      initialAchievements={achievementRows}
      initialBusyness={busynessRows}
    />
  );
}

export default function AdminValidasiPage() {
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
      <AdminValidationLoader />
    </Suspense>
  );
}

