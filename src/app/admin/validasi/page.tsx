import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { AdminValidationClient } from "@/components/admin/validation/AdminValidationClient";

export const metadata: Metadata = {
  title: "Antrean Validasi Berkas",
};

async function AdminValidationLoader() {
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

  const [
    profilesRes,
    eventsRes,
    medsosTargetsRes,
    attendancesRes,
    medsosReportsRes,
    achievementsRes,
    busynessRes,
  ] = await Promise.all([
    supabase.from("profiles").select("id, nim, full_name, division"),
    supabase.from("events").select("id, title, location, start_time"),
    supabase
      .from("medsos_targets")
      .select("id, account_name, account_handle, platform"),
    supabase
      .from("attendances")
      .select("*")
      .or("method.eq.manual,verification_status.eq.pending")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("medsos_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("achievements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("busyness_records")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  return (
    <AdminValidationClient
      currentAdminId={user.id}
      profiles={profilesRes.data ?? []}
      events={eventsRes.data ?? []}
      medsosTargets={medsosTargetsRes.data ?? []}
      initialAttendances={attendancesRes.data ?? []}
      initialMedsosReports={medsosReportsRes.data ?? []}
      initialAchievements={achievementsRes.data ?? []}
      initialBusyness={busynessRes.data ?? []}
    />
  );
}

export default function AdminValidasiPage() {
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
      <AdminValidationLoader />
    </Suspense>
  );
}

