import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getActiveScoringConfig, getMemberScores } from "@/server/services/scores";
import { requireAdminPage } from "@/server/session";
import { AdminRaporClient } from "@/components/admin/rapor/AdminRaporClient";

export const metadata: Metadata = {
  title: "Rekap & Rapor Evaluasi",
};

async function AdminRaporLoader() {
  await connection();
  await requireAdminPage();
  const [scores, config] = await Promise.all([getMemberScores(), getActiveScoringConfig()]);

  return (
    <AdminRaporClient
      scores={scores}
      periodName={config?.period_name ?? "2026/2027"}
    />
  );
}

export default function AdminRaporPage() {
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
      <AdminRaporLoader />
    </Suspense>
  );
}

