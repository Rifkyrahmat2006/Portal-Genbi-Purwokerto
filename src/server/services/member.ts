import { randomUUID } from "node:crypto";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  achievements,
  busynessRecords,
  medsosReports,
  medsosTargets,
  pollOptions,
  pollVotes,
  polls,
  profiles,
  ACHIEVEMENT_LEVELS,
  BUSYNESS_TYPES,
  MEDSOS_PLATFORMS,
} from "@/db/schema";
import { normalizeWhatsapp } from "@/lib/auth-helpers";
import { SafeAppError } from "@/lib/security-helpers";
import { uuidStringSchema } from "@/lib/validation-schemas";
import { isDuplicateError } from "../db-errors";
import { assertActive, canSeeCampus, isAdmin, type Actor } from "../guard";
import { visibleTo } from "../scope";
import { assertOwnFile } from "../storage";
import { isoDate, optionalText, optionalUrl, parse, text } from "./input";
import { notifyValidationQueue } from "./queue-notice";

const LOCKED = "Data tidak ditemukan atau sudah disetujui sehingga tidak dapat diubah.";
const optionalId = uuidStringSchema.nullish();
const optionalPath = z.string().max(240).nullish();

async function ownProfile(userId: string) {
  const [row] = await db().select().from(profiles).where(eq(profiles.id, userId)).limit(1);
  if (!row) throw new SafeAppError("Profil tidak ditemukan.");
  return row;
}

export async function updateContact(actor: Actor, input: unknown) {
  assertActive(actor);
  const data = parse(
    z.object({
      whatsapp: z.string().max(20),
      personal_email: z
        .union([z.literal(""), z.email("Format email tidak valid.").max(190)])
        .nullish(),
    }),
    input
  );
  const whatsapp = normalizeWhatsapp(data.whatsapp);
  if (!whatsapp.valid) throw new SafeAppError(whatsapp.error ?? "Nomor WhatsApp tidak valid.");
  await db()
    .update(profiles)
    .set({ whatsapp: whatsapp.value, personal_email: data.personal_email || null })
    .where(eq(profiles.id, actor.id));
  return ownProfile(actor.id);
}

export async function setAvatar(actor: Actor, storedPath: unknown) {
  assertActive(actor);
  const path = parse(z.string().max(240), storedPath);
  await assertOwnFile("avatars", actor.id, path);
  await db()
    .update(profiles)
    .set({ avatar_url: `/api/files/avatars/${path}` })
    .where(eq(profiles.id, actor.id));
  return ownProfile(actor.id);
}

// ---------------------------------------------------------------- Media sosial

const reportSchema = z.discriminatedUnion("report_type", [
  z.object({
    report_type: z.literal("wajib"),
    id: optionalId,
    period_month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Periode bulan tidak valid."),
    target_id: uuidStringSchema,
    description: optionalText(1000),
    proof_path: z.string().max(240),
  }),
  z.object({
    report_type: z.literal("pribadi"),
    id: optionalId,
    period_month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Periode bulan tidak valid."),
    platform: z.enum(MEDSOS_PLATFORMS),
    post_url: optionalUrl.refine((value) => value !== null, "URL postingan wajib diisi."),
    description: text("Deskripsi", 1000),
    proof_path: optionalPath,
  }),
]);

async function readReport(id: string) {
  const [row] = await db().select().from(medsosReports).where(eq(medsosReports.id, id)).limit(1);
  return row;
}

/** Baris milik sendiri yang belum disetujui; selain itu ditolak. */
function assertEditable(
  row: { user_id: string; verification_status: string } | undefined,
  actor: Actor
): asserts row {
  if (!row || row.user_id !== actor.id || row.verification_status === "approved") {
    throw new SafeAppError(LOCKED);
  }
}

const resubmitted = { verification_status: "pending" as const, admin_notes: null };

export async function saveMedsosReport(actor: Actor, input: unknown) {
  assertActive(actor);
  const data = parse(reportSchema, input);
  if (data.proof_path) await assertOwnFile("medsos-proofs", actor.id, data.proof_path);

  const existing = data.id ? await readReport(data.id) : undefined;
  if (data.id) {
    assertEditable(existing, actor);
    if (existing.report_type !== data.report_type) throw new SafeAppError(LOCKED);
  }

  let values;
  if (data.report_type === "wajib") {
    const [target] = await db()
      .select()
      .from(medsosTargets)
      .where(
        and(
          eq(medsosTargets.id, data.target_id),
          eq(medsosTargets.is_active, true),
          visibleTo(medsosTargets.campus_id, actor)
        )
      )
      .limit(1);
    if (!target) throw new SafeAppError("Target akun medsos tidak ditemukan atau nonaktif.");

    if (!existing) {
      const [duplicate] = await db()
        .select({ id: medsosReports.id })
        .from(medsosReports)
        .where(
          and(
            eq(medsosReports.user_id, actor.id),
            eq(medsosReports.report_type, "wajib"),
            eq(medsosReports.target_id, target.id),
            eq(medsosReports.period_month, data.period_month),
            ne(medsosReports.verification_status, "rejected")
          )
        )
        .limit(1);
      if (duplicate) throw new SafeAppError("Laporan wajib untuk akun dan bulan ini sudah dikirim.");
    }
    values = { target_id: target.id, platform: target.platform, proof_url: data.proof_path, description: data.description };
  } else {
    values = {
      platform: data.platform,
      post_url: data.post_url,
      description: data.description,
      proof_url: data.proof_path ?? existing?.proof_url ?? null,
    };
  }

  const id = existing?.id ?? randomUUID();
  if (existing) {
    await db().update(medsosReports).set({ ...values, ...resubmitted }).where(eq(medsosReports.id, id));
  } else {
    await db()
      .insert(medsosReports)
      .values({ id, user_id: actor.id, report_type: data.report_type, period_month: data.period_month, ...values });
  }
  await notifyValidationQueue(actor);
  return (await readReport(id))!;
}

// ---------------------------------------------------------------- Prestasi

const achievementSchema = z.object({
  id: optionalId,
  title: text("Nama prestasi", 200),
  organizer: text("Penyelenggara", 200),
  level: z.enum(ACHIEVEMENT_LEVELS),
  rank_achieved: text("Peringkat", 100),
  event_date: isoDate,
  certificate_path: optionalPath,
});

async function readAchievement(id: string) {
  const [row] = await db().select().from(achievements).where(eq(achievements.id, id)).limit(1);
  return row;
}

export async function saveAchievement(actor: Actor, input: unknown) {
  assertActive(actor);
  const { id: editingId, certificate_path, ...fields } = parse(achievementSchema, input);
  if (certificate_path) await assertOwnFile("certificates", actor.id, certificate_path);

  const existing = editingId ? await readAchievement(editingId) : undefined;
  if (editingId) assertEditable(existing, actor);
  const certificate = certificate_path ?? existing?.certificate_url;
  if (!certificate) throw new SafeAppError("Sertifikat wajib diunggah.");

  const id = existing?.id ?? randomUUID();
  const values = { ...fields, certificate_url: certificate };
  if (existing) {
    await db().update(achievements).set({ ...values, ...resubmitted }).where(eq(achievements.id, id));
  } else {
    await db().insert(achievements).values({ id, user_id: actor.id, ...values });
  }
  await notifyValidationQueue(actor);
  return (await readAchievement(id))!;
}

// ---------------------------------------------------------------- Kesibukan

const busynessSchema = z
  .object({
    id: optionalId,
    type: z.enum(BUSYNESS_TYPES),
    institution_name: text("Nama instansi", 200),
    start_date: isoDate,
    end_date: isoDate.nullish(),
    description: optionalText(1000),
    proof_path: optionalPath,
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, "Tanggal selesai tidak boleh sebelum tanggal mulai.");

async function readBusyness(id: string) {
  const [row] = await db().select().from(busynessRecords).where(eq(busynessRecords.id, id)).limit(1);
  return row;
}

export async function saveBusyness(actor: Actor, input: unknown) {
  assertActive(actor);
  const { id: editingId, proof_path, end_date, ...fields } = parse(busynessSchema, input);
  if (proof_path) await assertOwnFile("busyness-proofs", actor.id, proof_path);

  const existing = editingId ? await readBusyness(editingId) : undefined;
  if (editingId) assertEditable(existing, actor);

  const id = existing?.id ?? randomUUID();
  const values = { ...fields, end_date: end_date ?? null, proof_url: proof_path ?? existing?.proof_url ?? null };
  if (existing) {
    await db().update(busynessRecords).set({ ...values, ...resubmitted }).where(eq(busynessRecords.id, id));
  } else {
    await db().insert(busynessRecords).values({ id, user_id: actor.id, ...values });
  }
  await notifyValidationQueue(actor);
  return (await readBusyness(id))!;
}

// ---------------------------------------------------------------- Polling

export const matchesAudience = (targetType: string, targetDivisions: string[] | null, division: string) =>
  targetType === "all" || (targetType === "division" && (targetDivisions ?? []).includes(division));

/** Identitas pemilih lain disembunyikan dari anggota biasa. */
export async function listPollVotes(actor: Actor, pollIds: unknown) {
  assertActive(actor);
  const ids = parse(z.array(uuidStringSchema).max(200), pollIds);
  if (ids.length === 0) return [];
  const rows = await db()
    .select({ id: pollVotes.id, poll_id: pollVotes.poll_id, option_id: pollVotes.option_id, user_id: pollVotes.user_id })
    .from(pollVotes)
    .innerJoin(polls, eq(polls.id, pollVotes.poll_id))
    .where(and(inArray(pollVotes.poll_id, ids), visibleTo(polls.campus_id, actor)));
  return rows.map((row) => (isAdmin(actor) || row.user_id === actor.id ? row : { ...row, user_id: "" }));
}

export async function castVote(actor: Actor, pollId: unknown, optionId: unknown) {
  assertActive(actor);
  const ids = parse(z.object({ pollId: uuidStringSchema, optionId: uuidStringSchema }), { pollId, optionId });

  const [row] = await db()
    .select({ poll: polls })
    .from(pollOptions)
    .innerJoin(polls, eq(polls.id, pollOptions.poll_id))
    .where(and(eq(pollOptions.id, ids.optionId), eq(polls.id, ids.pollId)))
    .limit(1);
  if (
    !row ||
    !canSeeCampus(actor, row.poll.campus_id) ||
    !matchesAudience(row.poll.target_type, row.poll.target_divisions, actor.division)
  ) {
    throw new SafeAppError("Polling atau opsi tidak ditemukan.");
  }
  if (!row.poll.is_active || (row.poll.closes_at && Date.parse(row.poll.closes_at) <= Date.now())) {
    throw new SafeAppError("Polling sudah ditutup.");
  }

  const vote = { id: randomUUID(), poll_id: ids.pollId, option_id: ids.optionId, user_id: actor.id };
  try {
    await db().insert(pollVotes).values(vote);
  } catch (error) {
    if (isDuplicateError(error)) throw new SafeAppError("Anda sudah memberikan suara pada polling ini.");
    throw error;
  }
  return vote;
}
