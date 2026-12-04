import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminPage } from "@/server/session";
import {
  AdminNavShell,
  type AdminNavProfile,
} from "@/components/admin/AdminNavShell";

function AdminLayoutSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] md:flex">
      <div className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-5 md:block">
        <div className="h-10 w-40 animate-pulse rounded-xl bg-slate-200" />
        <div className="mt-6 space-y-3">
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
      <div className="flex-1 p-6 md:p-8">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </div>
    </div>
  );
}

async function AdminLayoutLoader({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const profile = await requireAdminPage();

  const navProfile: AdminNavProfile = {
    id: profile.id,
    nim: profile.nim,
    full_name: profile.full_name,
    division: profile.division,
    role: profile.role,
    campus_id: profile.campus_id,
  };

  return <AdminNavShell profile={navProfile}>{children}</AdminNavShell>;
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AdminLayoutSkeleton />}>
      <AdminLayoutLoader>{children}</AdminLayoutLoader>
    </Suspense>
  );
}

