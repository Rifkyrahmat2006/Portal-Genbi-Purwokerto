import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { announcements, pollOptions, pollVotes, polls } from "@/db/schema";
import { CampusFilter, type SearchParams } from "@/components/shared/CampusFilter";
import { getCampusAccess } from "@/server/campus-access";
import { ownedOrJoint } from "@/server/scope";
import { requireAdminPage } from "@/server/session";
import { AdminInteractionsClient } from "@/components/admin/interactions/AdminInteractionsClient";

export const metadata: Metadata = {
  title: "Pengumuman & Polling",
};

async function AdminInteractionsLoader({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requireAdminPage();
  const access = await getCampusAccess(actor, (await searchParams).kampus);
  const scope = access.scope ?? undefined;
  const nowIso = new Date().toISOString();

  const [announcementRows, pollRows, optionRows, voteRows] = await Promise.all([
    db()
      .select()
      .from(announcements)
      .where(ownedOrJoint(announcements.campus_id, actor, scope))
      .orderBy(desc(announcements.is_pinned), desc(announcements.created_at)),
    db().select().from(polls).where(ownedOrJoint(polls.campus_id, actor, scope)).orderBy(desc(polls.created_at)),
    db().select().from(pollOptions).orderBy(asc(pollOptions.sort_order)),
    db()
      .select({ id: pollVotes.id, poll_id: pollVotes.poll_id, option_id: pollVotes.option_id, user_id: pollVotes.user_id })
      .from(pollVotes),
  ]);

  return (
    <>
      {access.isPusat && <CampusFilter basePath="/admin/interaksi" selected={access.scope} />}
    <AdminInteractionsClient
      nowIso={nowIso}
      initialAnnouncements={announcementRows}
      initialPolls={pollRows}
      initialOptions={optionRows}
      initialVotes={voteRows}
      access={access}
      key={access.scope ?? "semua"}
    />
    </>
  );
}

export default function AdminInteraksiPage({ searchParams }: { searchParams: SearchParams }) {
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
      <AdminInteractionsLoader searchParams={searchParams} />
    </Suspense>
  );
}

