// Pengingat otomatis, dijalankan berkala oleh cron. Aman dipanggil berulang: tiap pengingat punya kunci unik.
import { and, eq, gt, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { attendances, events, eventTargets, medsosReports, medsosTargets, profiles } from "@/db/schema";
import { formatWibDateTime } from "@/lib/event-helpers";
import { audienceIds, notify } from "./notifications";

const MINUTE = 60_000;
export const OPEN_NOTICE_MINUTES = 60;
export const CLOSE_NOTICE_MINUTES = 30;
export const MEDSOS_DAYS = [25, 28];
const MEDSOS_HOUR = 9;

async function eventRecipients(event: typeof events.$inferSelect) {
  if (event.target_type !== "specific") {
    return audienceIds(event.campus_id, event.target_type, event.target_divisions);
  }
  const rows = await db().select().from(eventTargets).where(eq(eventTargets.event_id, event.id));
  return rows.map((row) => row.user_id);
}

async function withoutAttendance(eventId: string, userIds: string[]) {
  const rows = await db()
    .select({ userId: attendances.user_id })
    .from(attendances)
    .where(eq(attendances.event_id, eventId));
  const recorded = new Set(rows.map((row) => row.userId));
  return userIds.filter((id) => !recorded.has(id));
}

async function eventReminders(now: Date) {
  const iso = (minutes: number) => new Date(now.getTime() + minutes * MINUTE).toISOString();
  let sent = 0;

  const opening = await db()
    .select()
    .from(events)
    .where(and(gt(events.start_time, iso(0)), lte(events.start_time, iso(OPEN_NOTICE_MINUTES))));
  for (const event of opening) {
    sent += await notify(await withoutAttendance(event.id, await eventRecipients(event)), {
      title: "Kegiatan segera dimulai",
      body: `${event.title} mulai ${formatWibDateTime(event.start_time)} di ${event.location}.`,
      url: "/absensi",
      key: `buka:${event.id}`,
    });
  }

  const closing = await db()
    .select()
    .from(events)
    .where(
      and(lte(events.start_time, iso(0)), gt(events.end_time, iso(0)), lte(events.end_time, iso(CLOSE_NOTICE_MINUTES)))
    );
  for (const event of closing) {
    sent += await notify(await withoutAttendance(event.id, await eventRecipients(event)), {
      title: "Absensi segera ditutup",
      body: `Anda belum absen untuk ${event.title}. Ditutup ${formatWibDateTime(event.end_time)}.`,
      url: "/absensi",
      key: `tutup:${event.id}`,
    });
  }
  return sent;
}

async function medsosReminders(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
  const day = Number(parts.day);
  if (!MEDSOS_DAYS.includes(day) || Number(parts.hour) < MEDSOS_HOUR) return 0;
  const period = `${parts.year}-${parts.month}`;

  const [members, targets, reports] = await Promise.all([
    db()
      .select({ id: profiles.id, campus_id: profiles.campus_id })
      .from(profiles)
      .where(eq(profiles.status, "active")),
    db().select().from(medsosTargets).where(eq(medsosTargets.is_active, true)),
    db()
      .select({ userId: medsosReports.user_id, targetId: medsosReports.target_id })
      .from(medsosReports)
      .where(
        and(
          eq(medsosReports.period_month, period),
          eq(medsosReports.report_type, "wajib"),
          inArray(medsosReports.verification_status, ["pending", "approved"])
        )
      ),
  ]);
  const done = new Set(reports.map((row) => `${row.userId}:${row.targetId}`));

  const incomplete = members.filter(
    (member) =>
      member.campus_id !== null &&
      targets.some(
        (target) =>
          (target.campus_id === null || target.campus_id === member.campus_id) && !done.has(`${member.id}:${target.id}`)
      )
  );
  return notify(
    incomplete.map((member) => member.id),
    {
      title: "Laporan media sosial belum lengkap",
      body: "Lengkapi laporan wajib bulan ini sebelum akhir bulan.",
      url: "/medsos",
      key: `medsos:${period}:${day}`,
    }
  );
}

export async function runReminders(now = new Date()) {
  return { events: await eventReminders(now), medsos: await medsosReminders(now) };
}
