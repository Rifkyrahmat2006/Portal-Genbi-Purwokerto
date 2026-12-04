import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getActiveScoringConfig, getMemberScores } from "@/server/services/scores";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { getCampusAccess } from "@/server/campus-access";
import { requireAdminPage } from "@/server/session";
import { AdminRaporClient } from "@/components/admin/rapor/AdminRaporClient";

export const metadata: Metadata = {
  title: "Rekap & Rapor Evaluasi",
};

async function AdminRaporLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireAdminPage();
  const access = await getCampusAccess(actor, (await searchParams).kampus);
  const [scores, config] = await Promise.all([
    getMemberScores(access.scope),
    getActiveScoringConfig(access.scope),
  ]);

  return (
    <>
      {access.isPusat && <CampusFilter basePath="/admin/rapor" selected={access.scope} />}
    <AdminRaporClient
      scores={scores}
      periodName={config?.period_name ?? "2026/2027"}
      divisions={access.divisionsByCampus[access.scope ?? ""]}
      key={access.scope ?? "semua"}
    />
    </>
  );
}

export default function AdminRaporPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-14 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AdminRaporLoader searchParams={searchParams} />
    </Suspense>
  );
}

