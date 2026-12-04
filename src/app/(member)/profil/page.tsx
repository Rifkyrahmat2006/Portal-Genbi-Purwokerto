import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { getMemberScores } from "@/server/services/scores";
import { GoogleAccountCard } from "@/components/profile/GoogleAccountCard";
import type { SearchParams } from "@/components/shared/CampusFilter";
import { getGoogleNotice } from "@/lib/google-notices";
import { isPusat } from "@/server/guard";
import { googleConfig } from "@/server/google-oauth";
import { getGoogleLink } from "@/server/services/google";
import { requireMember } from "@/server/session";
import { AccountEmailCard } from "@/components/profile/AccountEmailCard";
import { MemberProfileClient } from "@/components/profile/MemberProfileClient";

export const metadata: Metadata = {
  title: "Profil & Rapor Evaluasi",
};

async function ProfileContentLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireMember();

  const [[profile], scores] = await Promise.all([
    db().select().from(profiles).where(eq(profiles.id, actor.id)).limit(1),
    actor.status === "active" ? getMemberScores(actor.campus_id) : [],
  ]);
  const scoreRow = scores.find((score) => score.user_id === actor.id);

  const googleEnabled = googleConfig() !== null;
  const link = googleEnabled ? await getGoogleLink(actor.id) : null;
  const notice = getGoogleNotice((await searchParams).google);

  return (
    <>
      {isPusat(actor) && <AccountEmailCard email={profile.campus_email} />}
      {googleEnabled && (
        <GoogleAccountCard campusEmail={profile.campus_email} linkedEmail={link?.email ?? null} notice={notice} />
      )}
      <MemberProfileClient initialProfile={profile} totalScore={scoreRow?.total_score ?? 0} />
    </>
  );
}

export default function MemberProfilPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <ProfileContentLoader searchParams={searchParams} />
    </Suspense>
  );
}

