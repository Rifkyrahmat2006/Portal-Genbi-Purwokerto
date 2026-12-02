import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminRaporClient } from "@/components/admin/rapor/AdminRaporClient";

export const metadata: Metadata = {
  title: "Rekap & Rapor Evaluasi",
};

async function AdminRaporLoader() {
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
    (myProfile.role !== "admin" && myProfile.role !== "super_admin")
  ) {
    redirect("/dashboard");
  }

  const [scoresRes, configRes] = await Promise.all([
    supabase
      .from("v_member_scores")
      .select("*")
      .order("total_score", { ascending: false })
      .order("full_name", { ascending: true }),
    supabase
      .from("scoring_configs")
      .select("*")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle(),
  ]);

  return (
    <AdminRaporClient
      scores={scoresRes.data ?? []}
      periodName={configRes.data?.period_name ?? "2026/2027"}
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

