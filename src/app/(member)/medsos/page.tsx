import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getWibPeriodMonth } from "@/lib/portal-helpers";
import { MemberMedsosClient } from "@/components/medsos/MemberMedsosClient";

export const metadata: Metadata = {
  title: "Laporan Media Sosial",
};

async function MedsosContentLoader() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    profile.status === "pending" ||
    profile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  const defaultPeriodMonth = getWibPeriodMonth();

  const [targetsRes, reportsRes] = await Promise.all([
    supabase
      .from("medsos_targets")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    supabase
      .from("medsos_reports")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  return (
    <MemberMedsosClient
      userId={user.id}
      isInactive={profile.status === "inactive"}
      defaultPeriodMonth={defaultPeriodMonth}
      targets={targetsRes.data ?? []}
      initialReports={reportsRes.data ?? []}
    />
  );
}

export default function MemberMedsosPage() {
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
      <MedsosContentLoader />
    </Suspense>
  );
}

