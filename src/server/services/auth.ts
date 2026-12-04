import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { credentials, profiles } from "@/db/schema";
import { normalizeWhatsapp, umpAcademicData, validateNim } from "@/lib/auth-helpers";
import { SafeAppError } from "@/lib/security-helpers";
import { pinOrPasswordSchema, uuidStringSchema } from "@/lib/validation-schemas";
import type { AccountStatus } from "@/types/database";
import { isDuplicateError } from "../db-errors";
import { assertAdmin, assertSuperAdmin, isSuperAdmin, type Actor } from "../guard";
import { hashPassword, verifyPassword } from "../password";
import { clearRateLimit, consumeRateLimit } from "../rate-limit";
import { deleteUserSessions } from "../session-store";
import { parse, text } from "./input";

const WINDOW = 15 * 60;
const WRONG_LOGIN = "NIM atau PIN yang Anda masukkan salah.";

const nimSchema = z
  .string()
  .trim()
  .refine((value) => validateNim(value).valid, "NIM harus terdiri dari 5–20 karakter huruf/angka tanpa spasi.");

const registerSchema = z.object({
  nim: nimSchema,
  full_name: text("Nama lengkap", 150).refine((v) => v.length >= 3, "Nama lengkap minimal 3 karakter."),
  faculty_code: z.string(),
  prodi_code: z.string(),
  division: z.string(),
  batch_year: z.number().int().min(2000).max(2100),
  whatsapp: z.string(),
  pin: pinOrPasswordSchema,
});

export async function registerMember(input: unknown, ip: string): Promise<string> {
  await consumeRateLimit(`register:ip:${ip}`, 20, 60 * 60);
  const data = parse(registerSchema, input);

  // Nama fakultas/prodi diambil dari data resmi, bukan dari kiriman browser
  const faculty = umpAcademicData.fakultas.find((f) => f.kode === data.faculty_code);
  const prodi = faculty?.program_studi.find((p) => p.kode === data.prodi_code);
  if (!faculty || !prodi) throw new SafeAppError("Fakultas atau Program Studi tidak dikenal.");
  if (!umpAcademicData.divisi_genbi.some((d) => d.nama === data.division)) {
    throw new SafeAppError("Divisi GenBI tidak dikenal.");
  }
  const whatsapp = normalizeWhatsapp(data.whatsapp);
  if (!whatsapp.valid) throw new SafeAppError(whatsapp.error ?? "Nomor WhatsApp tidak valid.");

  const id = randomUUID();
  const passwordHash = await hashPassword(data.pin);
  try {
    await db().transaction(async (tx) => {
      await tx.insert(profiles).values({
        id,
        campus_id: "ump",
        nim: data.nim,
        full_name: data.full_name,
        faculty_code: faculty.kode,
        faculty_name: faculty.nama,
        prodi_code: prodi.kode,
        prodi_name: prodi.nama,
        degree: prodi.jenjang,
        division: data.division,
        batch_year: data.batch_year,
        whatsapp: whatsapp.value,
        role: "member",
        status: "pending",
      });
      await tx.insert(credentials).values({ user_id: id, password_hash: passwordHash });
    });
  } catch (error) {
    if (isDuplicateError(error)) {
      throw new SafeAppError("NIM ini sudah terdaftar. Silakan masuk melalui halaman Login.");
    }
    throw error;
  }
  return id;
}

// Dipakai saat NIM tidak ada, agar waktu respons tidak membocorkan NIM yang terdaftar
const dummyHash = hashPassword(randomUUID());

export async function authenticate(input: unknown, ip: string) {
  const data = parse(z.object({ nim: z.string().trim().min(1).max(20), pin: z.string().min(1).max(72) }), input);
  const nimKey = `login:nim:${data.nim.toLowerCase()}`;
  await consumeRateLimit(`login:ip:${ip}`, 100, WINDOW);
  await consumeRateLimit(nimKey, 8, WINDOW);

  const [row] = await db()
    .select({ id: profiles.id, status: profiles.status, hash: credentials.password_hash })
    .from(profiles)
    .innerJoin(credentials, eq(credentials.user_id, profiles.id))
    .where(eq(profiles.nim, data.nim))
    .limit(1);

  const valid = await verifyPassword(data.pin, row?.hash ?? (await dummyHash));
  if (!row || !valid) throw new SafeAppError(WRONG_LOGIN);

  await clearRateLimit(nimKey);
  return { userId: row.id, status: row.status };
}

async function writePassword(userId: string, pin: string) {
  const passwordHash = await hashPassword(pin);
  await db()
    .insert(credentials)
    .values({ user_id: userId, password_hash: passwordHash })
    .onDuplicateKeyUpdate({ set: { password_hash: passwordHash, updated_at: new Date().toISOString() } });
}

export async function changeOwnPin(actor: Actor, input: unknown, keepToken?: string) {
  const data = parse(z.object({ currentPin: z.string().min(1).max(72), newPin: pinOrPasswordSchema }), input);
  const key = `pin:${actor.id}`;
  await consumeRateLimit(key, 8, WINDOW);

  const [row] = await db().select().from(credentials).where(eq(credentials.user_id, actor.id)).limit(1);
  if (!row || !(await verifyPassword(data.currentPin, row.password_hash))) {
    throw new SafeAppError("PIN / Password saat ini tidak sesuai.");
  }
  await writePassword(actor.id, data.newPin);
  await clearRateLimit(key);
  await deleteUserSessions(actor.id, keepToken);
}

async function findMember(memberId: string) {
  const [member] = await db().select().from(profiles).where(eq(profiles.id, memberId)).limit(1);
  if (!member) throw new SafeAppError("Data anggota tidak ditemukan.");
  return member;
}

export async function resetMemberPin(actor: Actor, input: unknown) {
  assertSuperAdmin(actor);
  const data = parse(z.object({ memberId: uuidStringSchema, newPin: pinOrPasswordSchema }), input);
  if (data.memberId === actor.id) {
    throw new SafeAppError("Gunakan menu Profil & Rapor untuk mengubah PIN akun Anda sendiri.");
  }
  const member = await findMember(data.memberId);
  await writePassword(member.id, data.newPin);
  await deleteUserSessions(member.id);
  await clearRateLimit(`login:nim:${member.nim.toLowerCase()}`);
  return { full_name: member.full_name, nim: member.nim };
}

export async function setMemberRole(actor: Actor, input: unknown) {
  assertSuperAdmin(actor);
  const data = parse(
    z.object({ memberId: uuidStringSchema, role: z.enum(["member", "admin", "super_admin"]) }),
    input
  );
  if (data.memberId === actor.id && data.role !== "super_admin") {
    throw new SafeAppError("Anda tidak dapat menurunkan role Super Admin milik akun Anda sendiri.");
  }
  await findMember(data.memberId);
  await db().update(profiles).set({ role: data.role }).where(eq(profiles.id, data.memberId));
  return { id: data.memberId, role: data.role };
}

export async function setMemberStatus(actor: Actor, memberId: unknown, status: unknown) {
  assertAdmin(actor);
  const id = parse(uuidStringSchema, memberId);
  const nextStatus: AccountStatus = parse(z.enum(["pending", "active", "inactive", "rejected"]), status);
  if (id === actor.id) throw new SafeAppError("Anda tidak dapat mengubah status akun Anda sendiri.");

  const member = await findMember(id);
  if (member.role === "super_admin" && !isSuperAdmin(actor)) {
    throw new SafeAppError("Admin biasa tidak diizinkan mengubah status akun Super Admin.");
  }

  await db()
    .update(profiles)
    .set({
      status: nextStatus,
      ...(nextStatus === "active" ? { approved_by: actor.id, approved_at: new Date().toISOString() } : {}),
    })
    .where(eq(profiles.id, id));
  return findMember(id);
}
