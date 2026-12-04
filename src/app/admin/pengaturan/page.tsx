import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { medsosTargets, scoringConfigs } from "@/db/schema";
import { requireSuperAdminPage } from "@/server/session";
import { AdminSettingsClient } from "@/components/admin/settings/AdminSettingsClient";

export const metadata: Metadata = {
  title: "Pengaturan Super Admin",
};

async function AdminSettingsLoader() {
  await connection();
  await requireSuperAdminPage();

  const [configRows, targetRows] = await Promise.all([
    db().select().from(scoringConfigs).orderBy(desc(scoringConfigs.is_active), desc(scoringConfigs.created_at)),
    db().select().from(medsosTargets).orderBy(asc(medsosTargets.created_at)),
  ]);

  return (
    <AdminSettingsClient
      initialConfig={configRows[0] ?? null}
      initialTargets={targetRows}
    />
  );
}

export default function AdminPengaturanPage() {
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
      <AdminSettingsLoader />
    </Suspense>
  );
}

