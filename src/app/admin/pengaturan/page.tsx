import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { medsosTargets, scoringConfigs } from "@/db/schema";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { getCampusAccess } from "@/server/campus-access";
import { ownedOrJoint } from "@/server/scope";
import { requireSuperAdminPage } from "@/server/session";
import { AdminSettingsClient } from "@/components/admin/settings/AdminSettingsClient";

export const metadata: Metadata = {
  title: "Pengaturan Super Admin",
};

async function AdminSettingsLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireSuperAdminPage();
  const requested = (await searchParams).kampus;
  const access = await getCampusAccess(actor, requested);
  // Pengaturan selalu untuk satu kampus
  const campusId = access.scope ?? "ump";

  const [configRows, targetRows] = await Promise.all([
    db().select().from(scoringConfigs).where(eq(scoringConfigs.campus_id, campusId)).orderBy(desc(scoringConfigs.is_active), desc(scoringConfigs.created_at)),
    db().select().from(medsosTargets).where(ownedOrJoint(medsosTargets.campus_id, actor, campusId)).orderBy(asc(medsosTargets.created_at)),
  ]);

  return (
    <>
      {access.isPusat && <CampusFilter basePath="/admin/pengaturan" selected={campusId} allLabel={null} />}
    <AdminSettingsClient
      initialConfig={configRows[0] ?? null}
      initialTargets={targetRows}
      access={access}
      campusId={campusId}
      key={campusId}
    />
    </>
  );
}

export default function AdminPengaturanPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AdminSettingsLoader searchParams={searchParams} />
    </Suspense>
  );
}

