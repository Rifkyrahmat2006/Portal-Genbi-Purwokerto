import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { attendances, eventTargets, events } from "@/db/schema";
import { visibleTo } from "@/server/scope";
import { requireMember } from "@/server/session";
import { MemberAbsensiClient } from "@/components/attendance/MemberAbsensiClient";
import type { AttendanceHistoryItem } from "@/components/attendance/AttendanceHistoryList";
import type { SelfieEligibleEvent } from "@/components/attendance/SelfieAttendanceTab";

export const metadata: Metadata = {
  title: "Absensi Kegiatan",
};

async function AbsensiContentLoader() {
  await connection();
  const actor = await requireMember();

  const [attendanceRows, eventRows, specificTargets] = await Promise.all([
    db()
      .select({ attendance: attendances, event: events })
      .from(attendances)
      .leftJoin(events, eq(events.id, attendances.event_id))
      .where(eq(attendances.user_id, actor.id))
      .orderBy(desc(attendances.checked_in_at)),
    actor.status === "active"
      ? db().select().from(events).where(visibleTo(events.campus_id, actor)).orderBy(desc(events.start_time)).limit(50)
      : [],
    db().select().from(eventTargets).where(eq(eventTargets.user_id, actor.id)),
  ]);

  const initialHistory: AttendanceHistoryItem[] = attendanceRows.map(
    ({ attendance: row, event }) => ({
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
      event: event && {
        id: event.id,
        title: event.title,
        category: event.category,
        location: event.location,
        latitude: event.latitude,
        longitude: event.longitude,
        start_time: event.start_time,
        end_time: event.end_time,
      },
    })
  );

  const specificIds = new Set(
    specificTargets.map((item) => item.event_id)
  );

  const eligibleEvents: SelfieEligibleEvent[] = eventRows
    .filter((ev) => {
      if (ev.target_type === "all") return true;
      if (ev.target_type === "division") {
        return (ev.target_divisions ?? []).includes(actor.division);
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
      userId={actor.id}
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
