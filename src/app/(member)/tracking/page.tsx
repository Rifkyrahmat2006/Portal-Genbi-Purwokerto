import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { achievements, busynessRecords } from "@/db/schema";
import { requireMember } from "@/server/session";
import { getWibTodayDate } from "@/lib/portal-helpers";
import { MemberTrackingClient } from "@/components/tracking/MemberTrackingClient";

export const metadata: Metadata = {
  title: "Prestasi & Kesibukan",
};

async function TrackingContentLoader() {
  await connection();
  const actor = await requireMember();
  const todayWib = getWibTodayDate();

  const [achievementRows, busynessRows] = await Promise.all([
    db().select().from(achievements).where(eq(achievements.user_id, actor.id)).orderBy(desc(achievements.event_date)),
    db().select().from(busynessRecords).where(eq(busynessRecords.user_id, actor.id)).orderBy(desc(busynessRecords.start_date)),
  ]);

  return (
    <MemberTrackingClient
      userId={actor.id}
      isInactive={actor.status === "inactive"}
      todayWib={todayWib}
      initialAchievements={achievementRows}
      initialBusyness={busynessRows}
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

