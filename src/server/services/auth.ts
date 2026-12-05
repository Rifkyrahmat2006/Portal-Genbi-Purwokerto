import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { campuses, credentials, divisions, faculties, googleAccounts, profiles, pushSubscriptions, studyPrograms } from "@/db/schema";
import { normalizeWhatsapp, validateNim } from "@/lib/auth-helpers";
import { SafeAppError } from "@/lib/security-helpers";
import { pinOrPasswordSchema, uuidStringSchema } from "@/lib/validation-schemas";
import type { AccountStatus } from "@/types/database";
import { isDuplicateError } from "../db-errors";
import {
  assertAdmin,
  assertCampusAdmin,
  assertPusat,
  assertSuperAdmin,
  isPusat,
  type Actor,
} from "../guard";
import { campusIdSchema } from "./campus";
import { adminIds, notify } from "./notifications";
import { hashPassword, verifyPassword } from "../password";
import { clearRateLimit, consumeRateLimit } from "../rate-limit";
import { deleteUserSessions } from "../session-store";
import { campusEmailSchema, parse, text } from "./input";

const WINDOW = 15 * 60;
const WRONG_LOGIN = "NIM/email atau PIN yang Anda masukkan salah.";

const nimSchema = z
  .string()
  .trim()
  .refine((value) => validateNim(value).valid, "NIM harus terdiri dari 5–20 karakter huruf/angka tanpa spasi.");

/** Email harus memakai domain kampus bila daftar domainnya sudah diisi. */
async function assertCampusDomain(campusId: string | null, email: string) {
  if (!campusId) return;
  const [campus] = await db().select().from(campuses).where(eq(campuses.id, campusId)).limit(1);
  const domains = campus?.email_domains ?? [];
  if (domains.length > 0 && !domains.includes(email.split("@")[1])) {
    throw new SafeAppError(`Gunakan email kampus berakhiran @${domains.join(" atau @")}.`);
  }
}

function duplicateAccountError(error: unknown) {
  const detail = String((error as { cause?: { message?: string } }).cause?.message ?? error);
  return new SafeAppError(
    detail.includes("campus_email")
      ? "Email kampus ini sudah dipakai akun lain."
      : "NIM ini sudah terdaftar. Silakan masuk melalui halaman Login."
  );
}

const registerSchema = z.object({
  campus_id: campusIdSchema,
  campus_email: campusEmailSchema,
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

  // Nama fakultas/prodi diambil dari database, bukan dari kiriman browser
  const [choice] = await db()
    .select({ faculty: faculties, program: studyPrograms })
    .from(studyPrograms)
    .innerJoin(faculties, eq(faculties.id, studyPrograms.faculty_id))
    .where(
      and(
        eq(faculties.campus_id, data.campus_id),
        eq(faculties.code, data.faculty_code),
        eq(studyPrograms.code, data.prodi_code)
      )
    )
    .limit(1);
  if (!choice) throw new SafeAppError("Fakultas atau Program Studi tidak dikenal.");
  const [division] = await db()
    .select({ id: divisions.id })
    .from(divisions)
    .where(and(eq(divisions.campus_id, data.campus_id), eq(divisions.name, data.division)))
    .limit(1);
  if (!division) throw new SafeAppError("Divisi GenBI tidak dikenal.");
  await assertCampusDomain(data.campus_id, data.campus_email);
  const whatsapp = normalizeWhatsapp(data.whatsapp);
  if (!whatsapp.valid) throw new SafeAppError(whatsapp.error ?? "Nomor WhatsApp tidak valid.");

  const id = randomUUID();
  const passwordHash = await hashPassword(data.pin);
  try {
    await db().transaction(async (tx) => {
      await tx.insert(profiles).values({
        id,
        campus_id: data.campus_id,
        campus_email: data.campus_email,
        nim: data.nim,
        full_name: data.full_name,
        faculty_code: choice.faculty.code,
        faculty_name: choice.faculty.name,
        prodi_code: choice.program.code,
        prodi_name: choice.program.name,
        degree: choice.program.degree,
        division: data.division,
        batch_year: data.batch_year,
        whatsapp: whatsapp.value,
        role: "member",
        status: "pending",
      });
      await tx.insert(credentials).values({ user_id: id, password_hash: passwordHash });
    });
  } catch (error) {
    if (isDuplicateError(error)) throw duplicateAccountError(error);
    throw error;
  }
  await notify(await adminIds(data.campus_id), {
    title: "Pendaftar baru",
    body: `${data.full_name} (${data.nim}) menunggu persetujuan.`,
    url: "/admin/anggota",
    key: `daftar:${id}`,
  });
  return id;
}

// Dipakai saat NIM tidak ada, agar waktu respons tidak membocorkan NIM yang terdaftar
const dummyHash = hashPassword(randomUUID());

const loginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(1).max(190),
  pin: z.string().min(1).max(72),
});

/** Masuk dengan NIM atau email kampus. */
export async function authenticate(input: unknown, ip: string) {
  const data = parse(loginSchema, input);
  await consumeRateLimit(`login:ip:${ip}`, 100, WINDOW);

  const [row] = await db()
    .select({ id: profiles.id, status: profiles.status, hash: credentials.password_hash })
    .from(profiles)
    .innerJoin(credentials, eq(credentials.user_id, profiles.id))
    .where(
      data.identifier.includes("@") ? eq(profiles.campus_email, data.identifier) : eq(profiles.nim, data.identifier)
    )
    .limit(1);

  // Dihitung per akun, agar NIM dan email tidak memberi jatah percobaan ganda
  const accountKey = row ? `login:user:${row.id}` : `login:nim:${data.identifier}`;
  await consumeRateLimit(accountKey, 8, WINDOW);

  const valid = await verifyPassword(data.pin, row?.hash ?? (await dummyHash));
  if (!row || !valid) throw new SafeAppError(WRONG_LOGIN);

  await clearRateLimit(accountKey);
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

async function writeEmail(userId: string, previous: string | null, email: string) {
  try {
    await db().update(profiles).set({ campus_email: email }).where(eq(profiles.id, userId));
    // Tautan Google dibuktikan dengan email lama, jadi harus ditautkan ulang
    if (previous !== email) await db().delete(googleAccounts).where(eq(googleAccounts.user_id, userId));
  } catch (error) {
    if (isDuplicateError(error)) throw new SafeAppError("Email ini sudah dipakai akun lain.");
    throw error;
  }
}

/** Meminta ulang PIN pelaku sebelum tindakan yang sangat berpengaruh. */
async function confirmPin(actor: Actor, pin: string) {
  const key = `pin:${actor.id}`;
  await consumeRateLimit(key, 8, WINDOW);
  const [row] = await db().select().from(credentials).where(eq(credentials.user_id, actor.id)).limit(1);
  if (!row || !(await verifyPassword(pin, row.password_hash))) {
    throw new SafeAppError("PIN / Password saat ini tidak sesuai.");
  }
  await clearRateLimit(key);
}

const currentPin = z.string().min(1).max(72);

/** Mengangkat akun pusat baru. Pelaku tidak bisa mengubah dirinya, jadi selalu tersisa satu akun pusat. */
export async function grantPusat(actor: Actor, input: unknown) {
  assertPusat(actor);
  const data = parse(z.object({ memberId: uuidStringSchema, currentPin }), input);
  const member = await findMember(data.memberId);
  if (member.role === "super_admin" && member.campus_id === null) {
    throw new SafeAppError("Akun ini sudah menjadi akun pusat.");
  }
  if (member.status !== "active") throw new SafeAppError("Hanya akun aktif yang dapat dijadikan akun pusat.");
  await confirmPin(actor, data.currentPin);
  await db().update(profiles).set({ role: "super_admin", campus_id: null }).where(eq(profiles.id, member.id));
  await notify([member.id], {
    title: "Anda sekarang akun pusat",
    body: `${actor.full_name} memberi Anda akses untuk mengelola semua kampus.`,
    url: "/admin",
    key: `pusat:${member.id}:${Date.now()}`,
  });
  return findMember(member.id);
}

export async function revokePusat(actor: Actor, input: unknown) {
  assertPusat(actor);
  const data = parse(z.object({ memberId: uuidStringSchema, campusId: campusIdSchema, currentPin }), input);
  if (data.memberId === actor.id) throw new SafeAppError("Anda tidak dapat mencabut akses pusat akun sendiri.");
  const member = await findMember(data.memberId);
  if (member.role !== "super_admin" || member.campus_id !== null) {
    throw new SafeAppError("Akun ini bukan akun pusat.");
  }
  await confirmPin(actor, data.currentPin);
  await db().update(profiles).set({ role: "member", campus_id: data.campusId }).where(eq(profiles.id, member.id));
  return findMember(member.id);
}

/** Hanya akun pusat yang boleh mengganti email sendiri, dan harus dikonfirmasi dengan PIN. */
export async function changeOwnEmail(actor: Actor, input: unknown) {
  assertPusat(actor);
  const data = parse(z.object({ currentPin, email: campusEmailSchema }), input);
  await confirmPin(actor, data.currentPin);
  const member = await findMember(actor.id);
  await writeEmail(actor.id, member.campus_email, data.email);
  return { email: data.email };
}

async function findMember(memberId: string) {
  const [member] = await db().select().from(profiles).where(eq(profiles.id, memberId)).limit(1);
  if (!member) throw new SafeAppError("Data anggota tidak ditemukan.");
  return member;
}

/** Akun Super Admin lain hanya boleh disentuh pusat. */
async function findManageableMember(actor: Actor, memberId: string) {
  const member = await findMember(memberId);
  assertCampusAdmin(actor, member.campus_id);
  if (member.role === "super_admin" && member.id !== actor.id && !isPusat(actor)) {
    throw new SafeAppError("Hanya Super Admin pusat yang dapat mengubah akun Super Admin.");
  }
  return member;
}

export async function resetMemberPin(actor: Actor, input: unknown) {
  assertSuperAdmin(actor);
  const data = parse(z.object({ memberId: uuidStringSchema, newPin: pinOrPasswordSchema }), input);
  if (data.memberId === actor.id) {
    throw new SafeAppError("Gunakan menu Profil & Rapor untuk mengubah PIN akun Anda sendiri.");
  }
  const member = await findManageableMember(actor, data.memberId);
  await writePassword(member.id, data.newPin);
  await deleteUserSessions(member.id);
  // Perangkat lama tidak lagi menerima notifikasi akun ini
  await db().delete(pushSubscriptions).where(eq(pushSubscriptions.user_id, member.id));
  await clearRateLimit(`login:user:${member.id}`);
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
  const target = await findManageableMember(actor, data.memberId);
  // Akun pusat tanpa kampus: menurunkannya lewat pilihan peran akan meninggalkan akun tanpa kampus
  if (target.role === "super_admin" && target.campus_id === null) {
    throw new SafeAppError("Gunakan tombol Cabut Pusat untuk akun pusat.");
  }
  // Menetapkan ketua komisariat adalah wewenang pusat
  if (data.role === "super_admin") assertPusat(actor);
  await db().update(profiles).set({ role: data.role }).where(eq(profiles.id, data.memberId));
  return { id: data.memberId, role: data.role };
}

export async function setMemberStatus(actor: Actor, memberId: unknown, status: unknown) {
  assertAdmin(actor);
  const id = parse(uuidStringSchema, memberId);
  const nextStatus: AccountStatus = parse(z.enum(["pending", "active", "inactive", "rejected"]), status);
  if (id === actor.id) throw new SafeAppError("Anda tidak dapat mengubah status akun Anda sendiri.");

  const before = await findManageableMember(actor, id);

  await db()
    .update(profiles)
    .set({
      status: nextStatus,
      ...(nextStatus === "active" ? { approved_by: actor.id, approved_at: new Date().toISOString() } : {}),
    })
    .where(eq(profiles.id, id));
  if (before.status === "pending" && nextStatus === "active") {
    await notify([id], {
      title: "Akun Anda disetujui",
      body: "Selamat datang di Portal GenBI. Anda sudah bisa memakai semua fitur.",
      url: "/dashboard",
      key: `disetujui:${id}`,
    });
  }
  return findMember(id);
}

/** Pemilik akun hanya boleh mengisi sekali; setelahnya perubahan lewat admin kampus atau pusat. */
export async function setCampusEmail(actor: Actor, memberId: unknown, email: unknown) {
  const id = parse(uuidStringSchema, memberId);
  const value = parse(campusEmailSchema, email);
  let member = await findMember(id);
  if (!(id === actor.id && !member.campus_email)) {
    assertAdmin(actor);
    // Pusat mengganti emailnya sendiri lewat Profil agar konfirmasi PIN tidak terlewati
    if (id === actor.id && isPusat(actor)) {
      throw new SafeAppError("Ganti email akun pusat lewat menu Profil.");
    }
    member = await findManageableMember(actor, id);
  }
  await assertCampusDomain(member.campus_id, value);
  await writeEmail(id, member.campus_email, value);
  return findMember(id);
}
