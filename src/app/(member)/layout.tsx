import { Suspense } from "react";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { CampusEmailPrompt } from "@/components/shared/CampusEmailPrompt";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { requireMember } from "@/server/session";
import {
  MemberNavShell,
  type MemberNavProfile,
} from "@/components/member/MemberNavShell";

function MemberLayoutSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] md:flex">
      <div className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-5 md:block">
        <div className="h-10 w-40 animate-pulse rounded-xl bg-slate-200" />
        <div className="mt-6 space-y-3">
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
      <div className="flex-1 p-4 sm:p-6 md:p-8">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </div>
    </div>
  );
}

async function MemberLayoutLoader({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const actor = await requireMember();
  const [profile] = await db().select().from(profiles).where(eq(profiles.id, actor.id)).limit(1);

  const navProfile: MemberNavProfile = {
    id: profile.id,
    nim: profile.nim,
    full_name: profile.full_name,
    prodi_name: profile.prodi_name,
    degree: profile.degree,
    division: profile.division,
    avatar_url: profile.avatar_url,
    role: profile.role,
    status: profile.status,
    campus_id: profile.campus_id,
  };

  return (
    <MemberNavShell profile={navProfile}>
      {!profile.campus_email && <CampusEmailPrompt userId={profile.id} />}
      {children}
    </MemberNavShell>
  );
}

export default function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<MemberLayoutSkeleton />}>
      <MemberLayoutLoader>{children}</MemberLayoutLoader>
    </Suspense>
  );
}

