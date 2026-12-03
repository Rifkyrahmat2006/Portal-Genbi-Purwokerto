import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MemberLeaderboardClient } from "@/components/leaderboard/MemberLeaderboardClient";

export const metadata: Metadata = {
  title: "Leaderboard Keaktifan",
};

async function LeaderboardLoader() {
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
    .select("id, status, division")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    profile.status === "pending" ||
    profile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  const [scoresRes, configRes] = await Promise.all([
    supabase.rpc("get_leaderboard_scores"),
    supabase
      .from("scoring_configs")
      .select("period_name")
      .eq("is_active", true)
      .limit(1)
      .maybeSingle(),
  ]);

  let scores = scoresRes.data ?? [];
  if (scoresRes.error) {
    const { data: fallbackScores } = await supabase
      .from("v_member_scores")
      .select("*")
      .order("total_score", { ascending: false })
      .order("full_name", { ascending: true });
    scores = fallbackScores ?? [];
  }

  return (
    <MemberLeaderboardClient
      currentUserId={user.id}
      currentUserDivision={profile.division}
      periodName={configRes.data?.period_name ?? "2026/2027"}
      scores={scores}
    />
  );
}

export default function MemberLeaderboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
            <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
            <div className="h-44 animate-pulse rounded-2xl bg-slate-200/70" />
          </div>
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <LeaderboardLoader />
    </Suspense>
  );
}

