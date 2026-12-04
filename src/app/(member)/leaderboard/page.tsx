import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getActiveScoringConfig, getMemberScores } from "@/server/services/scores";
import { requireMember } from "@/server/session";
import { MemberLeaderboardClient } from "@/components/leaderboard/MemberLeaderboardClient";

export const metadata: Metadata = {
  title: "Leaderboard Keaktifan",
};

async function LeaderboardLoader() {
  await connection();
  const actor = await requireMember();

  const [scores, config] = await Promise.all([
    actor.status === "active" ? getMemberScores() : [],
    getActiveScoringConfig(),
  ]);

  return (
    <MemberLeaderboardClient
      currentUserId={actor.id}
      currentUserDivision={actor.division}
      periodName={config?.period_name ?? "2026/2027"}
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

