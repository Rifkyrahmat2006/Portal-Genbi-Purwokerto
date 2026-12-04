import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { requireAdminPage } from "@/server/session";
import { AdminMembersClient } from "@/components/admin/members/AdminMembersClient";

export const metadata: Metadata = {
  title: "Data & Validasi Anggota",
};

async function AdminMembersLoader() {
  await connection();
  const actor = await requireAdminPage();
  const members = await db().select().from(profiles).orderBy(desc(profiles.created_at));

  return (
    <AdminMembersClient
      initialMembers={members}
      currentAdminId={actor.id}
      currentAdminRole={actor.role}
    />
  );
}

export default function AdminAnggotaPage() {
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
      <AdminMembersLoader />
    </Suspense>
  );
}

