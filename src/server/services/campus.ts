import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  announcements,
  campuses,
  divisions,
  events,
  faculties,
  polls,
  profiles,
  studyPrograms,
} from "@/db/schema";
import { DEGREES, MAX_BULK_LINES, parseBulkPrograms, type ProgramRow } from "@/lib/bulk-programs";
import { CAMPUS_IDS, type CampusId } from "@/lib/campuses";
import { SafeAppError } from "@/lib/security-helpers";
import { uuidStringSchema } from "@/lib/validation-schemas";
import { isDuplicateError } from "../db-errors";
import { assertCampusSuperAdmin, assertPusat, type Actor } from "../guard";
import { parse, text } from "./input";

export const campusIdSchema = z.enum(CAMPUS_IDS, { error: "Kampus tidak dikenal." });

const newCode = (prefix: string) => `${prefix}-${randomBytes(5).toString("hex")}`;

// ---------------------------------------------------------------- Baca

export async function getCampusRow(id: string | null) {
  if (!id) return null;
  const [row] = await db().select().from(campuses).where(eq(campuses.id, id)).limit(1);
  return row ?? null;
}

export interface CampusCatalog {
  id: CampusId;
  emailDomains: string[];
  divisions: { id: string; name: string }[];
  faculties: {
    id: string;
    code: string;
    name: string;
    programs: { id: string; code: string; name: string; degree: string }[];
  }[];
}

/** Daftar fakultas, prodi, divisi, dan domain email per kampus. Tidak memuat data pribadi. */
export async function getCatalog(): Promise<CampusCatalog[]> {
  const [campusRows, divisionRows, facultyRows, programRows] = await Promise.all([
    db().select({ id: campuses.id, email_domains: campuses.email_domains }).from(campuses),
    db().select().from(divisions).orderBy(asc(divisions.sort_order), asc(divisions.name)),
    db().select().from(faculties).orderBy(asc(faculties.name)),
    db().select().from(studyPrograms).orderBy(asc(studyPrograms.degree), asc(studyPrograms.name)),
  ]);

  return CAMPUS_IDS.map((id) => ({
    id,
    emailDomains: campusRows.find((c) => c.id === id)?.email_domains ?? [],
    divisions: divisionRows.filter((d) => d.campus_id === id).map((d) => ({ id: d.id, name: d.name })),
    faculties: facultyRows
      .filter((f) => f.campus_id === id)
      .map((f) => ({
        id: f.id,
        code: f.code,
        name: f.name,
        programs: programRows
          .filter((p) => p.faculty_id === f.id)
          .map((p) => ({ id: p.id, code: p.code, name: p.name, degree: p.degree })),
      })),
  }));
}

/** Nama divisi satu kampus; tanpa kampus berarti gabungan nama dari semua kampus. */
export async function getDivisionNames(campusId?: string | null): Promise<string[]> {
  const rows = await db()
    .select({ name: divisions.name })
    .from(divisions)
    .where(campusId ? eq(divisions.campus_id, campusId) : undefined)
    .orderBy(asc(divisions.sort_order), asc(divisions.name));
  return [...new Set(rows.map((r) => r.name))];
}

// ---------------------------------------------------------------- Fakultas & program studi

async function insertPrograms(campusId: CampusId, rows: ProgramRow[]) {
  return db().transaction(async (tx) => {
    const existingFaculties = await tx.select().from(faculties).where(eq(faculties.campus_id, campusId));
    const byName = new Map(existingFaculties.map((f) => [f.name.toLowerCase(), f.id]));
    let added = 0;
    let skipped = 0;
    let newFaculties = 0;

    for (const row of rows) {
      let facultyId = byName.get(row.faculty.toLowerCase());
      if (!facultyId) {
        facultyId = randomUUID();
        await tx.insert(faculties).values({ id: facultyId, campus_id: campusId, code: newCode("F"), name: row.faculty });
        byName.set(row.faculty.toLowerCase(), facultyId);
        newFaculties += 1;
      }
      try {
        await tx
          .insert(studyPrograms)
          .values({ faculty_id: facultyId, code: newCode("P"), name: row.name, degree: row.degree });
        added += 1;
      } catch (error) {
        if (!isDuplicateError(error)) throw error;
        skipped += 1;
      }
    }
    return { added, skipped, newFaculties };
  });
}

export async function addProgram(actor: Actor, input: unknown) {
  const data = parse(
    z.object({
      campusId: campusIdSchema,
      faculty: text("Nama fakultas", 150),
      degree: z.enum(DEGREES, { error: "Jenjang tidak dikenal." }),
      name: text("Nama program studi", 150),
    }),
    input
  );
  assertCampusSuperAdmin(actor, data.campusId);
  const result = await insertPrograms(data.campusId, [data]);
  if (result.added === 0) throw new SafeAppError("Program studi tersebut sudah ada.");
  return result;
}

export async function importPrograms(actor: Actor, input: unknown) {
  const data = parse(z.object({ campusId: campusIdSchema, text: z.string().max(100_000, "Tempelan terlalu panjang.") }), input);
  assertCampusSuperAdmin(actor, data.campusId);
  const { rows, errors, duplicates } = parseBulkPrograms(data.text);
  if (errors.length > 0) {
    throw new SafeAppError(`Baris ${errors[0].line}: ${errors[0].reason} (${errors.length} baris bermasalah)`);
  }
  if (rows.length === 0) throw new SafeAppError("Tidak ada baris yang bisa diimpor.");
  if (rows.length > MAX_BULK_LINES) throw new SafeAppError(`Maksimal ${MAX_BULK_LINES} baris sekali impor.`);
  const result = await insertPrograms(data.campusId, rows);
  return { ...result, skipped: result.skipped + duplicates };
}

async function findFaculty(actor: Actor, facultyId: unknown) {
  const id = parse(uuidStringSchema, facultyId);
  const [row] = await db().select().from(faculties).where(eq(faculties.id, id)).limit(1);
  if (!row) throw new SafeAppError("Fakultas tidak ditemukan.");
  assertCampusSuperAdmin(actor, row.campus_id);
  return row;
}

async function findProgram(actor: Actor, programId: unknown) {
  const id = parse(uuidStringSchema, programId);
  const [row] = await db()
    .select({ program: studyPrograms, campus_id: faculties.campus_id })
    .from(studyPrograms)
    .innerJoin(faculties, eq(faculties.id, studyPrograms.faculty_id))
    .where(eq(studyPrograms.id, id))
    .limit(1);
  if (!row) throw new SafeAppError("Program studi tidak ditemukan.");
  assertCampusSuperAdmin(actor, row.campus_id);
  return row.program;
}

async function uniquely<T>(message: string, work: () => Promise<T>) {
  try {
    return await work();
  } catch (error) {
    if (isDuplicateError(error)) throw new SafeAppError(message);
    throw error;
  }
}

// Profil anggota menyimpan salinan nama, jadi perubahan di sini tidak mengubah data lama
export async function renameFaculty(actor: Actor, facultyId: unknown, name: unknown) {
  const faculty = await findFaculty(actor, facultyId);
  const value = parse(text("Nama fakultas", 150), name);
  await uniquely("Nama fakultas sudah dipakai.", () =>
    db().update(faculties).set({ name: value }).where(eq(faculties.id, faculty.id))
  );
}

export async function deleteFaculty(actor: Actor, facultyId: unknown) {
  const faculty = await findFaculty(actor, facultyId);
  await db().delete(faculties).where(eq(faculties.id, faculty.id));
}

export async function updateProgram(actor: Actor, programId: unknown, input: unknown) {
  const program = await findProgram(actor, programId);
  const data = parse(
    z.object({ name: text("Nama program studi", 150), degree: z.enum(DEGREES, { error: "Jenjang tidak dikenal." }) }),
    input
  );
  await uniquely("Program studi tersebut sudah ada.", () =>
    db().update(studyPrograms).set(data).where(eq(studyPrograms.id, program.id))
  );
}

export async function deleteProgram(actor: Actor, programId: unknown) {
  const program = await findProgram(actor, programId);
  await db().delete(studyPrograms).where(eq(studyPrograms.id, program.id));
}

// ---------------------------------------------------------------- Divisi

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

async function findDivision(actor: Actor, divisionId: unknown) {
  const id = parse(uuidStringSchema, divisionId);
  const [row] = await db().select().from(divisions).where(eq(divisions.id, id)).limit(1);
  if (!row) throw new SafeAppError("Divisi tidak ditemukan.");
  assertCampusSuperAdmin(actor, row.campus_id);
  return row;
}

/** Mengganti nama divisi pada anggota serta target kegiatan, pengumuman, dan polling kampus itu. */
async function moveDivision(tx: Tx, campusId: string, from: string, to: string) {
  await tx.update(profiles).set({ division: to }).where(and(eq(profiles.campus_id, campusId), eq(profiles.division, from)));
  for (const table of [events, announcements, polls] as const) {
    const rows = await tx
      .select({ id: table.id, targets: table.target_divisions })
      .from(table)
      .where(eq(table.campus_id, campusId));
    for (const row of rows) {
      if (!row.targets?.includes(from)) continue;
      const targets = [...new Set(row.targets.map((name) => (name === from ? to : name)))];
      await tx.update(table).set({ target_divisions: targets }).where(eq(table.id, row.id));
    }
  }
}

export async function addDivision(actor: Actor, input: unknown) {
  const data = parse(z.object({ campusId: campusIdSchema, name: text("Nama divisi", 100) }), input);
  assertCampusSuperAdmin(actor, data.campusId);
  const [{ total }] = await db().select({ total: count() }).from(divisions).where(eq(divisions.campus_id, data.campusId));
  await uniquely("Divisi tersebut sudah ada.", () =>
    db().insert(divisions).values({ campus_id: data.campusId, name: data.name, sort_order: total })
  );
}

export async function renameDivision(actor: Actor, divisionId: unknown, name: unknown) {
  const division = await findDivision(actor, divisionId);
  const value = parse(text("Nama divisi", 100), name);
  if (value === division.name) return;
  await uniquely("Nama divisi sudah dipakai.", () =>
    db().transaction(async (tx) => {
      await tx.update(divisions).set({ name: value }).where(eq(divisions.id, division.id));
      await moveDivision(tx, division.campus_id, division.name, value);
    })
  );
}

export async function countDivisionMembers(actor: Actor, divisionId: unknown) {
  const division = await findDivision(actor, divisionId);
  return db().$count(profiles, and(eq(profiles.campus_id, division.campus_id), eq(profiles.division, division.name)));
}

/** Menghapus divisi; anggota dan target dipindahkan ke divisi pengganti. */
export async function deleteDivision(actor: Actor, divisionId: unknown, replacementId: unknown) {
  const division = await findDivision(actor, divisionId);
  const others = await db()
    .select()
    .from(divisions)
    .where(and(eq(divisions.campus_id, division.campus_id), ne(divisions.id, division.id)));
  if (others.length === 0) throw new SafeAppError("Kampus harus memiliki minimal satu divisi.");

  const replacement = others.find((d) => d.id === replacementId);
  if (!replacement) throw new SafeAppError("Pilih divisi pengganti.");

  await db().transaction(async (tx) => {
    await moveDivision(tx, division.campus_id, division.name, replacement.name);
    await tx.delete(divisions).where(eq(divisions.id, division.id));
  });
}

// ---------------------------------------------------------------- Profil komisariat (pusat)

const domain = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => value.replace(/^@/, ""))
  .pipe(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, "Format domain email tidak valid."));

export async function updateCampusProfile(actor: Actor, input: unknown) {
  assertPusat(actor);
  const data = parse(
    z.object({
      campusId: campusIdSchema,
      leader_name: z
        .string()
        .max(150)
        .transform((v) => v.trim() || null),
      email_domains: z.array(domain).max(10),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }),
    input
  );
  const { campusId, ...values } = data;
  await db().update(campuses).set(values).where(eq(campuses.id, campusId));
  return (await getCampusRow(campusId))!;
}
