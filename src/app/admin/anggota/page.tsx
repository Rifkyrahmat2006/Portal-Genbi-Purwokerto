import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminMembersClient } from "@/components/admin/members/AdminMembersClient";

export const metadata: Metadata = {
  title: "Data & Validasi Anggota",
};

async function AdminMembersLoader() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: myProfile }, { data: members }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, role, status")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  if (
    !myProfile ||
    myProfile.status !== "active" ||
    (myProfile.role !== "admin" && myProfile.role !== "super_admin")
  ) {
    redirect("/dashboard");
  }

  return (
    <AdminMembersClient
      initialMembers={members ?? []}
      currentAdminId={user.id}
      currentAdminRole={myProfile.role}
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

