import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminInteractionsClient } from "@/components/admin/interactions/AdminInteractionsClient";

export const metadata: Metadata = {
  title: "Pengumuman & Polling",
};

async function AdminInteractionsLoader() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("id, role, status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !myProfile ||
    myProfile.status !== "active" ||
    (myProfile.role !== "admin" && myProfile.role !== "super_admin")
  ) {
    redirect("/dashboard");
  }

  const nowIso = new Date().toISOString();

  const [announcementsRes, pollsRes, optionsRes, votesRes] = await Promise.all([
    supabase
      .from("announcements")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("polls")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("poll_options")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("poll_votes")
      .select("id, poll_id, option_id, user_id"),
  ]);

  return (
    <AdminInteractionsClient
      currentAdminId={user.id}
      nowIso={nowIso}
      initialAnnouncements={announcementsRes.data ?? []}
      initialPolls={pollsRes.data ?? []}
      initialOptions={optionsRes.data ?? []}
      initialVotes={votesRes.data ?? []}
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

