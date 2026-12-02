import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getWibTodayDate } from "@/lib/portal-helpers";
import { MemberTrackingClient } from "@/components/tracking/MemberTrackingClient";

export const metadata: Metadata = {
  title: "Prestasi & Kesibukan",
};

async function TrackingContentLoader() {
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

  const todayWib = getWibTodayDate();

  const [achievementsRes, busynessRes] = await Promise.all([
    supabase
      .from("achievements")
      .select("*")
      .eq("user_id", user.id)
      .order("event_date", { ascending: false }),
    supabase
      .from("busyness_records")
      .select("*")
      .eq("user_id", user.id)
      .order("start_date", { ascending: false }),
  ]);

  return (
    <MemberTrackingClient
      userId={user.id}
      isInactive={profile.status === "inactive"}
      todayWib={todayWib}
      initialAchievements={achievementsRes.data ?? []}
      initialBusyness={busynessRes.data ?? []}
    />
  );
}

export default function MemberTrackingPage() {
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
      <TrackingContentLoader />
    </Suspense>
  );
}

