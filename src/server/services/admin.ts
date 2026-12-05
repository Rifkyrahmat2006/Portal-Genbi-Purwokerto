import { randomUUID } from "node:crypto";
import { and, asc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  achievements,
  announcements,
  attendances,
  busynessRecords,
  eventTargets,
  events,
  medsosReports,
  medsosTargets,
  pollOptions,
  polls,
  profiles,
  scoringConfigs,
  EVENT_CATEGORIES,
  MEDSOS_PLATFORMS,
} from "@/db/schema";
import { SafeAppError } from "@/lib/security-helpers";
import { uuidStringSchema } from "@/lib/validation-schemas";
import { isDuplicateError } from "../db-errors";
import {
  assertAdmin,
  assertCampusAdmin,
  assertCampusSuperAdmin,
  assertSuperAdmin,
  canSeeCampus,
  isPusat,
  type Actor,
} from "../guard";
import { campusIdSchema } from "./campus";
import { audienceIds, notify } from "./notifications";
import { formatWibDateTime } from "@/lib/event-helpers";
import { divisions, isoTimestamp, optionalText, optionalUrl, parse, text } from "./input";

const parseId = (id: unknown) => parse(uuidStringSchema, id);

/** Kampus untuk data baru: pusat boleh memilih (null = gabungan), selain pusat selalu kampusnya. */
function resolveCampus(actor: Actor, requested: unknown): string | null {
  const campusId = isPusat(actor)
    ? parse(campusIdSchema.nullish(), requested || null) ?? null
    : actor.campus_id;
  assertCampusAdmin(actor, campusId);
  return campusId;
}

const campusOf = (input: unknown) => (input as { campus_id?: unknown } | null)?.campus_id;

async function required<T>(rows: Promise<T[]>): Promise<T> {
  const [row] = await rows;
  if (!row) throw new SafeAppError("Data tidak ditemukan.");
  return row;
}

// ---------------------------------------------------------------- Validasi

const VERIFIABLE = {
  attendances,
  medsos_reports: medsosReports,
  achievements,
  busyness_records: busynessRecords,
} as const;

const VERIFY_LABELS = {
  attendances: ["Pengajuan absensi", "/absensi"],
  medsos_reports: ["Laporan media sosial", "/medsos"],
  achievements: ["Prestasi", "/tracking"],
  busyness_records: ["Data kesibukan", "/tracking"],
} as const;

export async function verifyRecord(actor: Actor, input: unknown) {
  assertAdmin(actor);
  const data = parse(
    z.object({
      table: z.enum(["attendances", "medsos_reports", "achievements", "busyness_records"]),
      id: uuidStringSchema,
      status: z.enum(["approved", "rejected"]),
      notes: optionalText(1000),
    }),
    input
  );
  const table = VERIFIABLE[data.table];
  const record = await required(
    db()
      .select({ campus_id: profiles.campus_id, user_id: profiles.id })
      .from(table)
      .innerJoin(profiles, eq(profiles.id, table.user_id))
      .where(eq(table.id, data.id))
  );
  assertCampusAdmin(actor, record.campus_id);

  const changes = {
    verification_status: data.status,
    verified_by: actor.id,
    verified_at: new Date().toISOString(),
    admin_notes: data.notes,
  };
  await db().update(table).set(changes).where(eq(table.id, data.id));
  const [label, url] = VERIFY_LABELS[data.table];
  const outcome = data.status === "approved" ? "disetujui" : "ditolak";
  await notify([record.user_id], {
    title: `${label} ${outcome}`,
    body: data.notes ? `Catatan admin: ${data.notes}` : `${label} Anda sudah ${outcome}.`,
    url,
    key: `validasi:${data.id}:${changes.verified_at}`,
    // Yang ditolak perlu ditindaklanjuti; persetujuan cukup di lonceng
    silent: data.status === "approved",
  });
  return changes;
}

// ---------------------------------------------------------------- Kegiatan

const eventSchema = z
  .object({
    title: text("Judul kegiatan", 200),
    description: optionalText(5000),
    category: z.enum(EVENT_CATEGORIES),
    location: text("Nama lokasi", 255),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    radius_meters: z.number().int().min(10, "Radius minimal 10 meter.").max(5000, "Radius maksimal 5000 meter."),
    start_time: isoTimestamp,
    end_time: isoTimestamp,
    is_mandatory: z.boolean(),
    points_weight: z.number().int().min(1).max(1000),
    target_type: z.enum(["all", "division", "specific"]),
    target_divisions: divisions,
  })
  .refine((v) => Date.parse(v.end_time) > Date.parse(v.start_time), "Waktu selesai harus lebih akhir daripada waktu mulai.");

const readEvent = (id: string) => required(db().select().from(events).where(eq(events.id, id)));

export async function saveEvent(actor: Actor, eventId: unknown, input: unknown) {
  assertAdmin(actor);
  const data = parse(eventSchema, input);
  if (eventId) {
    const id = parseId(eventId);
    assertCampusAdmin(actor, (await readEvent(id)).campus_id);
    await db().update(events).set(data).where(eq(events.id, id));
    return readEvent(id);
  }
  const id = randomUUID();
  await db()
    .insert(events)
    .values({ ...data, id, campus_id: resolveCampus(actor, campusOf(input)), created_by: actor.id });
  const created = await readEvent(id);
  await notify(await audienceIds(created.campus_id, created.target_type, created.target_divisions, actor.id), {
    title: "Kegiatan baru",
    body: `${created.title} · ${formatWibDateTime(created.start_time)} · ${created.location}`,
    url: "/absensi",
    key: `kegiatan:${id}`,
  });
  return created;
}

export async function deleteEvent(actor: Actor, eventId: unknown) {
  assertAdmin(actor);
  const event = await readEvent(parseId(eventId));
  assertCampusAdmin(actor, event.campus_id);
  await db().delete(events).where(eq(events.id, event.id));
}

export async function getEventAttendanceData(actor: Actor, eventId: unknown) {
  assertAdmin(actor);
  const event = await readEvent(parseId(eventId));
  if (!canSeeCampus(actor, event.campus_id)) assertCampusAdmin(actor, event.campus_id);
  const id = event.id;
  // Pada kegiatan gabungan, admin kampus hanya melihat anggotanya sendiri
  const campusId = event.campus_id ?? (isPusat(actor) ? null : actor.campus_id);
  const inCampus = campusId ? eq(profiles.campus_id, campusId) : undefined;

  const [members, records, targets] = await Promise.all([
    db()
      .select({
        id: profiles.id,
        nim: profiles.nim,
        full_name: profiles.full_name,
        faculty_name: profiles.faculty_name,
        prodi_name: profiles.prodi_name,
        degree: profiles.degree,
        division: profiles.division,
      })
      .from(profiles)
      .where(and(eq(profiles.status, "active"), inCampus))
      .orderBy(asc(profiles.full_name)),
    db()
      .select({
        user_id: attendances.user_id,
        status: attendances.status,
        method: attendances.method,
        verification_status: attendances.verification_status,
        checked_in_at: attendances.checked_in_at,
        distance_meters: attendances.distance_meters,
        notes: attendances.notes,
        admin_notes: attendances.admin_notes,
        proof_url: attendances.proof_url,
      })
      .from(attendances)
      .innerJoin(profiles, eq(profiles.id, attendances.user_id))
      .where(and(eq(attendances.event_id, id), inCampus)),
    db().select({ user_id: eventTargets.user_id }).from(eventTargets).where(eq(eventTargets.event_id, id)),
  ]);
  return { members, records, targets };
}

// ---------------------------------------------------------------- Pengumuman

const announcementSchema = z.object({
  title: text("Judul pengumuman", 200),
  content: text("Isi pengumuman", 10000),
  is_pinned: z.boolean(),
  target_type: z.enum(["all", "division"]),
  target_divisions: divisions,
  attachment_url: optionalUrl,
  expires_at: isoTimestamp.nullish(),
});

const readAnnouncement = (id: string) =>
  required(db().select().from(announcements).where(eq(announcements.id, id)));

export async function saveAnnouncement(actor: Actor, announcementId: unknown, input: unknown) {
  assertAdmin(actor);
  const parsed = parse(announcementSchema, input);
  const data = { ...parsed, expires_at: parsed.expires_at ?? null };
  if (announcementId) {
    const id = parseId(announcementId);
    assertCampusAdmin(actor, (await readAnnouncement(id)).campus_id);
    await db().update(announcements).set(data).where(eq(announcements.id, id));
    return readAnnouncement(id);
  }
  const id = randomUUID();
  await db()
    .insert(announcements)
    .values({ ...data, id, campus_id: resolveCampus(actor, campusOf(input)), created_by: actor.id });
  const created = await readAnnouncement(id);
  await notify(await audienceIds(created.campus_id, created.target_type, created.target_divisions, actor.id), {
    title: `Pengumuman: ${created.title}`,
    body: created.content,
    url: "/dashboard",
    key: `pengumuman:${id}`,
  });
  return created;
}

export async function setAnnouncementPinned(actor: Actor, announcementId: unknown, pinned: unknown) {
  assertAdmin(actor);
  const id = parseId(announcementId);
  assertCampusAdmin(actor, (await readAnnouncement(id)).campus_id);
  await db().update(announcements).set({ is_pinned: parse(z.boolean(), pinned) }).where(eq(announcements.id, id));
  return readAnnouncement(id);
}

export async function deleteAnnouncement(actor: Actor, announcementId: unknown) {
  assertAdmin(actor);
  const row = await readAnnouncement(parseId(announcementId));
  assertCampusAdmin(actor, row.campus_id);
  await db().delete(announcements).where(eq(announcements.id, row.id));
}

// ---------------------------------------------------------------- Polling

const pollSchema = z.object({
  title: text("Judul polling", 200),
  description: optionalText(2000),
  target_type: z.enum(["all", "division"]),
  target_divisions: divisions,
  is_anonymous: z.boolean(),
  closes_at: isoTimestamp.nullish(),
  options: z.array(text("Opsi", 255)).min(2, "Polling harus memiliki minimal 2 opsi.").max(20),
});

const readPoll = (id: string) => required(db().select().from(polls).where(eq(polls.id, id)));

export async function createPoll(actor: Actor, input: unknown) {
  assertAdmin(actor);
  const { options, closes_at, ...fields } = parse(pollSchema, input);
  const id = randomUUID();
  const optionRows = options.map((option_text, index) => ({
    id: randomUUID(),
    poll_id: id,
    option_text,
    sort_order: index,
  }));
  const campusId = resolveCampus(actor, campusOf(input));
  await db().transaction(async (tx) => {
    await tx.insert(polls).values({ ...fields, campus_id: campusId, id, closes_at: closes_at ?? null, is_active: true, created_by: actor.id });
    await tx.insert(pollOptions).values(optionRows);
  });
  const poll = await readPoll(id);
  await notify(await audienceIds(poll.campus_id, poll.target_type, poll.target_divisions, actor.id), {
    title: "Polling baru",
    body: poll.title,
    url: "/dashboard",
    key: `polling:${id}`,
  });
  return { poll, options: optionRows };
}

export async function setPollActive(actor: Actor, pollId: unknown, active: unknown) {
  assertAdmin(actor);
  const id = parseId(pollId);
  assertCampusAdmin(actor, (await readPoll(id)).campus_id);
  await db().update(polls).set({ is_active: parse(z.boolean(), active) }).where(eq(polls.id, id));
  return readPoll(id);
}

export async function deletePoll(actor: Actor, pollId: unknown) {
  assertAdmin(actor);
  const poll = await readPoll(parseId(pollId));
  assertCampusAdmin(actor, poll.campus_id);
  await db().delete(polls).where(eq(polls.id, poll.id));
}

// ---------------------------------------------------------------- Pengaturan

const configSchema = z
  .object({
    period_name: text("Nama periode", 30),
    weight_attendance: z.number().min(0).max(1),
    weight_medsos: z.number().min(0).max(1),
    weight_achievement: z.number().min(0).max(1),
    weight_participation: z.number().min(0).max(1),
    target_medsos_reports: z.number().int().min(1, "Target laporan medsos minimal 1.").max(1000),
  })
  .refine(
    (v) =>
      Math.round((v.weight_attendance + v.weight_medsos + v.weight_achievement + v.weight_participation) * 100) === 100,
    "Total keempat bobot harus tepat 1.00 (100%)."
  );

export async function saveScoringConfig(actor: Actor, configId: unknown, input: unknown) {
  assertSuperAdmin(actor);
  const data = parse(configSchema, input);
  const id = configId ? parseId(configId) : randomUUID();
  const existing = configId
    ? await required(db().select().from(scoringConfigs).where(eq(scoringConfigs.id, id)))
    : null;
  const campusId = existing ? existing.campus_id : resolveCampus(actor, campusOf(input));
  assertCampusSuperAdmin(actor, campusId);
  if (!campusId) throw new SafeAppError("Pilih kampus untuk konfigurasi penilaian.");

  try {
    await db().transaction(async (tx) => {
      // Satu konfigurasi aktif per kampus
      await tx
        .update(scoringConfigs)
        .set({ is_active: false })
        .where(and(eq(scoringConfigs.campus_id, campusId), ne(scoringConfigs.id, id)));
      if (existing) {
        await tx.update(scoringConfigs).set({ ...data, is_active: true }).where(eq(scoringConfigs.id, id));
      } else {
        await tx.insert(scoringConfigs).values({ ...data, id, campus_id: campusId, is_active: true });
      }
    });
  } catch (error) {
    if (isDuplicateError(error)) throw new SafeAppError("Nama periode tersebut sudah dipakai.");
    throw error;
  }
  return required(db().select().from(scoringConfigs).where(eq(scoringConfigs.id, id)));
}

const targetSchema = z.object({
  platform: z.enum(MEDSOS_PLATFORMS),
  account_name: text("Nama akun", 150),
  account_handle: text("Handle akun", 150),
  account_url: optionalUrl,
  instruction: optionalText(1000),
  is_active: z.boolean(),
});

const readTarget = (id: string) => required(db().select().from(medsosTargets).where(eq(medsosTargets.id, id)));

/** Target tanpa kampus berlaku bersama dan hanya dikelola pusat. */
async function manageableTarget(actor: Actor, targetId: unknown) {
  const target = await readTarget(parseId(targetId));
  assertCampusSuperAdmin(actor, target.campus_id);
  return target;
}

export async function saveMedsosTarget(actor: Actor, targetId: unknown, input: unknown) {
  assertSuperAdmin(actor);
  const data = parse(targetSchema, input);
  if (targetId) {
    const { id } = await manageableTarget(actor, targetId);
    await db().update(medsosTargets).set(data).where(eq(medsosTargets.id, id));
    return readTarget(id);
  }
  const id = randomUUID();
  await db().insert(medsosTargets).values({ ...data, id, campus_id: resolveCampus(actor, campusOf(input)) });
  return readTarget(id);
}

export async function setMedsosTargetActive(actor: Actor, targetId: unknown, active: unknown) {
  const { id } = await manageableTarget(actor, targetId);
  await db().update(medsosTargets).set({ is_active: parse(z.boolean(), active) }).where(eq(medsosTargets.id, id));
  return readTarget(id);
}

export async function deleteMedsosTarget(actor: Actor, targetId: unknown) {
  const { id } = await manageableTarget(actor, targetId);
  await db().delete(medsosTargets).where(eq(medsosTargets.id, id));
}
