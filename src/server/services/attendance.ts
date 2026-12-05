import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attendances, eventTargets, events, profiles } from "@/db/schema";
import { formatWibDateLabel, formatWibDateTime, getEventHariHStatus } from "@/lib/event-helpers";
import { calculateDistanceMeters } from "@/lib/geo-helpers";
import { SafeAppError } from "@/lib/security-helpers";
import { proofStoragePathSchema, sanitizedTextSchema, uuidStringSchema } from "@/lib/validation-schemas";
import { isDuplicateError } from "../db-errors";
import { assertCampusAdmin, assertSuperAdmin, canSeeCampus, type Actor } from "../guard";
import { notify } from "./notifications";
import { assertOwnFile, removeFile } from "../storage";
import { parse } from "./input";
import { notifyValidationQueue } from "./queue-notice";

export class HttpError extends SafeAppError {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const selfieSchema = z.object({
  eventId: uuidStringSchema,
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  proofPath: proofStoragePathSchema,
});

const leaveSchema = z.object({
  eventId: uuidStringSchema,
  status: z.enum(["izin", "sakit"], { error: "Status pengajuan hanya boleh Izin atau Sakit." }),
  notes: sanitizedTextSchema({
    min: 5,
    max: 1000,
    minMessage: "Alasan izin/sakit wajib diisi minimal 5 karakter.",
    maxMessage: "Alasan izin/sakit maksimal 1000 karakter.",
  }),
  proofPath: proofStoragePathSchema,
});

/**
 * Menjalankan `work`; bila ditolak, foto yang baru diunggah dihapus.
 * Foto yang sudah menjadi bukti catatan lain tidak boleh dipakai ulang maupun ikut terhapus.
 */
async function withProof<T>(actor: Actor, proofPath: string, work: () => Promise<T>): Promise<T> {
  await assertOwnFile("attendance-proofs", actor.id, proofPath);
  const [used] = await db()
    .select({ id: attendances.id })
    .from(attendances)
    .where(eq(attendances.proof_url, proofPath))
    .limit(1);
  if (used) throw new HttpError("Foto bukti ini sudah pernah dipakai. Ambil foto baru.", 409);

  try {
    return await work();
  } catch (error) {
    await removeFile("attendance-proofs", proofPath);
    throw error;
  }
}

/** Apakah anggota termasuk sasaran kegiatan (semua, divisi tertentu, atau daftar khusus). */
async function isParticipant(event: typeof events.$inferSelect, member: { id: string; division: string }) {
  if (event.target_type === "division") return (event.target_divisions ?? []).includes(member.division);
  if (event.target_type !== "specific") return true;
  const [target] = await db()
    .select()
    .from(eventTargets)
    .where(and(eq(eventTargets.event_id, event.id), eq(eventTargets.user_id, member.id)))
    .limit(1);
  return Boolean(target);
}

async function loadEligibleEvent(actor: Actor, eventId: string) {
  if (actor.status !== "active") {
    throw new HttpError("Akun Anda belum berstatus aktif untuk melakukan absensi.", 403);
  }
  const [event] = await db().select().from(events).where(eq(events.id, eventId)).limit(1);
  if (!event || !canSeeCampus(actor, event.campus_id)) throw new HttpError("Kegiatan tidak ditemukan.", 404);

  if (!(await isParticipant(event, actor))) {
    throw new HttpError(
      event.target_type === "division"
        ? "Kegiatan ini ditujukan khusus untuk divisi tertentu."
        : "Anda tidak termasuk peserta khusus kegiatan ini.",
      403
    );
  }

  const [existing] = await db()
    .select({ status: attendances.status })
    .from(attendances)
    .where(and(eq(attendances.event_id, event.id), eq(attendances.user_id, actor.id)))
    .limit(1);
  return { event, existing };
}

const alreadyRecorded = (status: string, title: string) =>
  new HttpError(`Anda sudah memiliki catatan absensi (${status.toUpperCase()}) untuk kegiatan "${title}".`, 409);

type EventRow = typeof events.$inferSelect;

async function insertAttendance(event: EventRow, values: typeof attendances.$inferInsert) {
  const id = randomUUID();
  try {
    await db().insert(attendances).values({ ...values, id });
  } catch (error) {
    if (isDuplicateError(error)) throw alreadyRecorded("tercatat", event.title);
    throw error;
  }
  const [row] = await db().select().from(attendances).where(eq(attendances.id, id)).limit(1);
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
    event: {
      id: event.id,
      title: event.title,
      category: event.category,
      location: event.location,
      latitude: event.latitude,
      longitude: event.longitude,
      start_time: event.start_time,
      end_time: event.end_time,
    },
  };
}

export async function submitSelfie(actor: Actor, input: unknown, now = new Date()) {
  const data = parse(selfieSchema, input);

  return withProof(actor, data.proofPath, async () => {
    const { event, existing } = await loadEligibleEvent(actor, data.eventId);

    if (event.latitude == null || event.longitude == null) {
      throw new HttpError("Panitia belum mengatur titik koordinat lokasi GPS untuk kegiatan ini.", 400);
    }
    if (now < new Date(event.start_time)) {
      throw new HttpError(
        `Absensi untuk "${event.title}" belum dibuka. Kegiatan dimulai pada ${formatWibDateTime(event.start_time)}.`,
        400
      );
    }
    if (now > new Date(event.end_time)) {
      throw new HttpError(
        `Waktu absensi untuk "${event.title}" telah berakhir pada ${formatWibDateTime(event.end_time)}.`,
        400
      );
    }

    // Jarak selalu dihitung ulang di server
    const distance = calculateDistanceMeters(data.latitude, data.longitude, event.latitude, event.longitude);
    if (distance > event.radius_meters) {
      throw new HttpError(
        `Anda berada di luar area lokasi acara (${Math.round(distance)} m dari titik acara, batas maksimal ${event.radius_meters} m). Absensi tidak diizinkan.`,
        403
      );
    }
    if (existing) throw alreadyRecorded(existing.status, event.title);

    const rounded = Number(distance.toFixed(2));
    const attendance = await insertAttendance(event, {
      event_id: event.id,
      user_id: actor.id,
      status: "hadir",
      method: "selfie_gps",
      proof_url: data.proofPath,
      checkin_latitude: data.latitude,
      checkin_longitude: data.longitude,
      distance_meters: rounded,
      verification_status: "approved",
      checked_in_at: now.toISOString(),
    });
    return {
      message: `Absensi berhasil! Kehadiran Anda pada "${event.title}" (jarak ${Math.round(rounded)} m) otomatis disetujui.`,
      attendance,
    };
  });
}

export async function submitLeave(actor: Actor, input: unknown, now = new Date()) {
  const data = parse(leaveSchema, input);

  return withProof(actor, data.proofPath, async () => {
    const { event, existing } = await loadEligibleEvent(actor, data.eventId);

    const hariH = getEventHariHStatus(event.start_time, event.end_time, now);
    if (hariH === "before") {
      throw new HttpError(
        `Pengajuan Izin / Sakit untuk "${event.title}" hanya dapat diakses pada hari H (${formatWibDateLabel(event.start_time)}).`,
        400
      );
    }
    if (hariH === "after") {
      throw new HttpError(
        `Hari H kegiatan "${event.title}" telah berlalu (${formatWibDateLabel(event.end_time)}). Pengajuan izin/sakit sudah ditutup.`,
        400
      );
    }
    if (existing) throw alreadyRecorded(existing.status, event.title);

    const attendance = await insertAttendance(event, {
      event_id: event.id,
      user_id: actor.id,
      status: data.status,
      method: "manual",
      proof_url: data.proofPath,
      notes: data.notes,
      verification_status: "pending",
      checked_in_at: now.toISOString(),
    });
    await notifyValidationQueue(actor);
    return {
      message: `Pengajuan ${data.status.toUpperCase()} untuk "${event.title}" berhasil dikirim dan menunggu verifikasi Admin.`,
      attendance,
    };
  });
}

const manualSchema = z.object({
  eventId: uuidStringSchema,
  userId: uuidStringSchema,
  reason: sanitizedTextSchema({
    min: 5,
    max: 500,
    minMessage: "Alasan wajib diisi minimal 5 karakter.",
    maxMessage: "Alasan maksimal 500 karakter.",
  }),
});

/**
 * Presensi manual oleh Ketua (untuk kampusnya) atau pusat, misalnya saat GPS anggota bermasalah.
 * Nama pencatat, waktu, dan alasannya disimpan agar bisa ditelusuri.
 */
export async function markPresent(actor: Actor, input: unknown, now = new Date()) {
  assertSuperAdmin(actor);
  const data = parse(manualSchema, input);
  if (data.userId === actor.id) throw new SafeAppError("Anda tidak dapat mencatat kehadiran sendiri.");

  const [member] = await db().select().from(profiles).where(eq(profiles.id, data.userId)).limit(1);
  if (!member) throw new SafeAppError("Data anggota tidak ditemukan.");
  assertCampusAdmin(actor, member.campus_id);
  if (member.status !== "active") throw new SafeAppError("Hanya anggota aktif yang bisa dicatat hadir.");

  const [event] = await db().select().from(events).where(eq(events.id, data.eventId)).limit(1);
  if (!event || !canSeeCampus(member, event.campus_id)) {
    throw new SafeAppError("Kegiatan ini bukan untuk kampus anggota tersebut.");
  }
  if (now < new Date(event.start_time)) throw new SafeAppError("Kegiatan ini belum dimulai.");

  const [existing] = await db()
    .select()
    .from(attendances)
    .where(and(eq(attendances.event_id, event.id), eq(attendances.user_id, member.id)))
    .limit(1);
  if (existing?.status === "hadir" && existing.verification_status === "approved") {
    throw new SafeAppError("Anggota ini sudah tercatat hadir.");
  }
  // Yang sudah punya catatan (izin/sakit) tetap boleh diubah walau tidak lagi masuk sasaran
  if (!existing && !(await isParticipant(event, member))) {
    throw new SafeAppError("Anggota ini bukan peserta kegiatan tersebut.");
  }

  const changes = {
    status: "hadir" as const,
    method: "manual" as const,
    verification_status: "approved" as const,
    verified_by: actor.id,
    verified_at: now.toISOString(),
    admin_notes: `Hadir manual oleh ${actor.full_name}: ${data.reason}`,
  };
  if (existing) {
    await db().update(attendances).set(changes).where(eq(attendances.id, existing.id));
  } else {
    await insertAttendance(event, {
      ...changes,
      event_id: event.id,
      user_id: member.id,
      checked_in_at: now.toISOString(),
    });
  }
  await notify([member.id], {
    title: "Kehadiran dicatat",
    body: `Anda dicatat hadir pada "${event.title}". Alasan: ${data.reason}`,
    url: "/absensi",
    key: `hadir-manual:${event.id}:${now.toISOString()}`,
    silent: true,
  });
  const [row] = await db()
    .select()
    .from(attendances)
    .where(and(eq(attendances.event_id, event.id), eq(attendances.user_id, member.id)))
    .limit(1);
  return row;
}
