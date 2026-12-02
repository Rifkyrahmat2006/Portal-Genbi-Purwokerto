import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminSettingsClient } from "@/components/admin/settings/AdminSettingsClient";

export const metadata: Metadata = {
  title: "Pengaturan Super Admin",
};

async function AdminSettingsLoader() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !myProfile ||
    myProfile.status !== "active" ||
    myProfile.role !== "super_admin"
  ) {
    redirect("/admin");
  }

  const [configsRes, targetsRes] = await Promise.all([
    supabase
      .from("scoring_configs")
      .select("*")
      .order("is_active", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("medsos_targets")
      .select("*")
      .order("created_at", { ascending: true }),
  ]);

  return (
    <AdminSettingsClient
      initialConfig={configsRes.data?.[0] ?? null}
      initialTargets={targetsRes.data ?? []}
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

