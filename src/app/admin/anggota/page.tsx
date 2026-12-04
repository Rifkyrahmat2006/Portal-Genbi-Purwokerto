import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { getCampusAccess } from "@/server/campus-access";
import { ownedBy } from "@/server/scope";
import { requireAdminPage } from "@/server/session";
import { AdminMembersClient } from "@/components/admin/members/AdminMembersClient";

export const metadata: Metadata = {
  title: "Data & Validasi Anggota",
};

async function AdminMembersLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireAdminPage();
  const access = await getCampusAccess(actor, (await searchParams).kampus);
  const members = await db()
    .select()
    .from(profiles)
    .where(ownedBy(profiles.campus_id, actor, access.scope ?? undefined))
    .orderBy(desc(profiles.created_at));

  return (
    <>
      {access.isPusat && <CampusFilter basePath="/admin/anggota" selected={access.scope} />}
    <AdminMembersClient
      initialMembers={members}
      currentAdminId={actor.id}
      currentAdminRole={actor.role}
      access={access}
      key={access.scope ?? "semua"}
    />
    </>
  );
}

export default function AdminAnggotaPage({ searchParams }: { searchParams: SearchParams }) {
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
      <AdminMembersLoader searchParams={searchParams} />
    </Suspense>
  );
}

