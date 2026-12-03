import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MemberAbsensiClient } from "@/components/attendance/MemberAbsensiClient";
import type { AttendanceHistoryItem } from "@/components/attendance/AttendanceHistoryList";
import type { SelfieEligibleEvent } from "@/components/attendance/SelfieAttendanceTab";

export const metadata: Metadata = {
  title: "Absensi Kegiatan",
};

async function AbsensiContentLoader() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, division, status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    profile.status === "pending" ||
    profile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  const [attendancesRes, eventsRes, specificTargetsRes] = await Promise.all([
    supabase
      .from("attendances")
      .select(
        "id, event_id, status, method, verification_status, checked_in_at, distance_meters, notes, admin_notes, proof_url, events(id, title, category, location, latitude, longitude, start_time, end_time)"
      )
      .eq("user_id", user.id)
      .order("checked_in_at", { ascending: false }),
    supabase
      .from("events")
      .select(
        "id, title, category, location, latitude, longitude, radius_meters, start_time, end_time, target_type, target_divisions"
      )
      .order("start_time", { ascending: false })
      .limit(50),
    supabase.from("event_targets").select("event_id").eq("user_id", user.id),
  ]);

  const initialHistory: AttendanceHistoryItem[] = (
    attendancesRes.data ?? []
  ).map((row) => {
    const joinedEvent = Array.isArray(row.events)
      ? row.events[0] ?? null
      : row.events;

    return {
      id: row.id,
      event_id: row.event_id,
      status: row.status,
      method: row.method,
      verification_status: row.verification_status,
      checked_in_at: row.checked_in_at,
      distance_meters: row.distance_meters,
      notes: row.notes,
      admin_notes: row.admin_notes,
      proof_url: row.proof_url,
      event: joinedEvent,
    };
  });

  const specificIds = new Set(
    (specificTargetsRes.data ?? []).map((item) => item.event_id)
  );

  const eligibleEvents: SelfieEligibleEvent[] = (eventsRes.data ?? [])
    .filter((ev) => {
      if (ev.target_type === "all") return true;
      if (ev.target_type === "division") {
        return (ev.target_divisions ?? []).includes(profile.division);
      }
      if (ev.target_type === "specific") {
        return specificIds.has(ev.id);
      }
      return false;
    })
    .map((ev) => ({
      id: ev.id,
      title: ev.title,
      category: ev.category,
      location: ev.location,
      latitude: ev.latitude,
      longitude: ev.longitude,
      radius_meters: ev.radius_meters,
      start_time: ev.start_time,
      end_time: ev.end_time,
    }));

  const serverNowIso = new Date().toISOString();

  return (
    <MemberAbsensiClient
      userId={user.id}
      serverNowIso={serverNowIso}
      initialHistory={initialHistory}
      eligibleEvents={eligibleEvents}
    />
  );
}

export default function MemberAbsensiPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-14 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-12 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <AbsensiContentLoader />
    </Suspense>
  );
}
