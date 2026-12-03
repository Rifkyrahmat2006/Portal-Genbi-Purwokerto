import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminEventsClient } from "@/components/admin/events/AdminEventsClient";

export const metadata: Metadata = {
  title: "Kegiatan & QR Absensi",
};

async function AdminEventsLoader() {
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
    myProfile.status === "pending" ||
    myProfile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  if (
    myProfile.status !== "active" ||
    (myProfile.role !== "admin" && myProfile.role !== "super_admin")
  ) {
    redirect("/dashboard");
  }

  const { data: events } = await supabase
    .from("events")
    .select("*")
    .order("start_time", { ascending: false });

  return (
    <AdminEventsClient
      initialEvents={events ?? []}
      currentUserId={user.id}
    />
  );
}

export default function AdminKegiatanPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-14 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AdminEventsLoader />
    </Suspense>
  );
}

