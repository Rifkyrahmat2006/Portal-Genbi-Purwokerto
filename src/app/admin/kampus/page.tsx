import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { CampusManagerClient } from "@/components/admin/campus/CampusManagerClient";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { isPusat } from "@/server/guard";
import { adminScope } from "@/server/scope";
import { getCampusRow, getCatalog } from "@/server/services/campus";
import { requireSuperAdminPage } from "@/server/session";

export const metadata: Metadata = {
  title: "Kelola Kampus",
};

async function CampusLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireSuperAdminPage();
  const campusId = adminScope(actor, (await searchParams).kampus) ?? "ump";
  const [campus, catalog] = await Promise.all([getCampusRow(campusId), getCatalog()]);
  const data = catalog.find((c) => c.id === campusId)!;

  return (
    <>
      {isPusat(actor) && <CampusFilter basePath="/admin/kampus" selected={campusId} allLabel={null} />}
      <CampusManagerClient key={campusId} campus={campus!} data={data} isPusat={isPusat(actor)} />
    </>
  );
}

export default function AdminKampusPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />}>
      <CampusLoader searchParams={searchParams} />
    </Suspense>
  );
}
