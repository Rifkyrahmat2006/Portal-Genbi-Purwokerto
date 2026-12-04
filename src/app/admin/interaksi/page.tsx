import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { announcements, pollOptions, pollVotes, polls } from "@/db/schema";
import { requireAdminPage } from "@/server/session";
import { AdminInteractionsClient } from "@/components/admin/interactions/AdminInteractionsClient";

export const metadata: Metadata = {
  title: "Pengumuman & Polling",
};

async function AdminInteractionsLoader() {
  await connection();
  await requireAdminPage();
  const nowIso = new Date().toISOString();

  const [announcementRows, pollRows, optionRows, voteRows] = await Promise.all([
    db().select().from(announcements).orderBy(desc(announcements.is_pinned), desc(announcements.created_at)),
    db().select().from(polls).orderBy(desc(polls.created_at)),
    db().select().from(pollOptions).orderBy(asc(pollOptions.sort_order)),
    db()
      .select({ id: pollVotes.id, poll_id: pollVotes.poll_id, option_id: pollVotes.option_id, user_id: pollVotes.user_id })
      .from(pollVotes),
  ]);

  return (
    <AdminInteractionsClient
      nowIso={nowIso}
      initialAnnouncements={announcementRows}
      initialPolls={pollRows}
      initialOptions={optionRows}
      initialVotes={voteRows}
    />
  );
}

export default function AdminInteraksiPage() {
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
      <AdminInteractionsLoader />
    </Suspense>
  );
}

