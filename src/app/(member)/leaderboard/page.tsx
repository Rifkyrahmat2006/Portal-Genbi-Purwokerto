import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getActiveScoringConfig, getMemberScores } from "@/server/services/scores";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { getCampus } from "@/lib/campuses";
import { isPusat } from "@/server/guard";
import { adminScope } from "@/server/scope";
import { getDivisionNames } from "@/server/services/campus";
import { requireMember } from "@/server/session";
import { MemberLeaderboardClient } from "@/components/leaderboard/MemberLeaderboardClient";

export const metadata: Metadata = {
  title: "Leaderboard Keaktifan",
};

async function LeaderboardLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireMember();
  // Anggota melihat kampusnya; akun pusat bisa memilih kampus
  const requested = (await searchParams).kampus;
  const scope = isPusat(actor) ? adminScope(actor, requested) : actor.campus_id;
  const divisionNames = await getDivisionNames(scope);

  const [scores, config] = await Promise.all([
    actor.status === "active" ? getMemberScores(scope) : [],
    getActiveScoringConfig(scope ?? null),
  ]);

  return (
    <>
      {isPusat(actor) && <CampusFilter basePath="/leaderboard" selected={scope} />}
      <MemberLeaderboardClient
      key={scope ?? "semua"}
      divisions={divisionNames}
      campusName={getCampus(scope)?.shortName ?? "Purwokerto"}
      currentUserId={actor.id}
      currentUserDivision={actor.division}
      periodName={config?.period_name ?? "2026/2027"}
      scores={scores}
    />
    </>
  );
}

export default function MemberLeaderboardPage({ searchParams }: { searchParams: SearchParams }) {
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
      <LeaderboardLoader searchParams={searchParams} />
    </Suspense>
  );
}

