import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { medsosReports, medsosTargets } from "@/db/schema";
import { requireMember } from "@/server/session";
import { getWibPeriodMonth } from "@/lib/portal-helpers";
import { MemberMedsosClient } from "@/components/medsos/MemberMedsosClient";

export const metadata: Metadata = {
  title: "Laporan Media Sosial",
};

async function MedsosContentLoader() {
  await connection();
  const actor = await requireMember();
  const defaultPeriodMonth = getWibPeriodMonth();

  const [targetRows, reportRows] = await Promise.all([
    actor.status === "active"
      ? db().select().from(medsosTargets).where(eq(medsosTargets.is_active, true)).orderBy(asc(medsosTargets.created_at))
      : [],
    db().select().from(medsosReports).where(eq(medsosReports.user_id, actor.id)).orderBy(desc(medsosReports.created_at)).limit(200),
  ]);

  return (
    <MemberMedsosClient
      userId={actor.id}
      isInactive={actor.status === "inactive"}
      defaultPeriodMonth={defaultPeriodMonth}
      targets={targetRows}
      initialReports={reportRows}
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

