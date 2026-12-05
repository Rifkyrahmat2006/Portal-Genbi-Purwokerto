import { resetDatabase } from "./setup";

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { db } from "../src/db";
import {
  achievements,
  attendances,
  credentials,
  divisions,
  events,
  faculties,
  notifications,
  pushSubscriptions,
  profiles,
  scoringConfigs,
  studyPrograms,
  googleAccounts,
} from "../src/db/schema";
import { parseBulkPrograms } from "../src/lib/bulk-programs";
import { hashPassword } from "../src/server/password";
import { seedBaseline } from "../src/server/seed";
import * as campus from "../src/server/services/campus";
import * as google from "../src/server/services/google";
import * as notif from "../src/server/services/notifications";
import { runReminders } from "../src/server/services/reminders";
import { importGoogleAvatar } from "../src/server/services/google-avatar";
import type { Actor } from "../src/server/guard";
import { computeScores } from "../src/server/score-formula";
import * as admin from "../src/server/services/admin";
import { markPresent, submitLeave, submitSelfie } from "../src/server/services/attendance";
import * as auth from "../src/server/services/auth";
import * as member from "../src/server/services/member";
import { getMemberScores } from "../src/server/services/scores";
import { createSession, findActorByToken } from "../src/server/session-store";
import { bootstrapSuperAdmin, prepareDatabase } from "../src/server/startup";
import { readStoredFile, saveFile } from "../src/server/storage";

const registration = (nim: string, extra = {}) => ({
  campus_id: "ump",
  campus_email: `${nim}@ump.test`,
  nim,
  full_name: `Anggota ${nim}`,
  faculty_code: "FKIP",
  prodi_code: "FKIP-GEO",
  division: "Pendidikan",
  batch_year: 2026,
  whatsapp: "081234567890",
  pin: "123456",
  ...extra,
});

async function makeActor(
  nim: string,
  role: Actor["role"] = "member",
  status: Actor["status"] = "active",
  extra: Record<string, unknown> = {},
  campusId?: string | null
): Promise<Actor> {
  const id = await auth.registerMember(registration(nim, extra), `ip-${nim}`);
  await db()
    .update(profiles)
    .set({ role, status, ...(campusId === undefined ? {} : { campus_id: campusId }) })
    .where(eq(profiles.id, id));
  const actor = await findActorByToken(await createSession(id));
  assert.ok(actor);
  return actor;
}

const upload = (actor: Actor, bucket: "attendance-proofs" | "certificates" | "medsos-proofs") =>
  saveFile(bucket, actor.id, "jpg", Buffer.from("gambar"));

const now = Date.now();
const eventInput = (extra = {}) => ({
  title: "Rapat",
  description: "",
  category: "rapat",
  location: "Aula",
  latitude: -7.4136,
  longitude: 109.2725,
  radius_meters: 100,
  start_time: new Date(now - 3_600_000).toISOString(),
  end_time: new Date(now + 3_600_000).toISOString(),
  is_mandatory: true,
  points_weight: 10,
  target_type: "all",
  target_divisions: [],
  ...extra,
});

let anggota: Actor, lain: Actor, pengurus: Actor, ketua: Actor, pendaftar: Actor, nonaktif: Actor, pusat: Actor;

before(async () => {
  await resetDatabase();
  await seedBaseline();
  anggota = await makeActor("1000001");
  lain = await makeActor("1000002");
  pengurus = await makeActor("1000003", "admin");
  ketua = await makeActor("1000004", "super_admin");
  pusat = await makeActor("1000007", "super_admin", "active", {}, null);
  pendaftar = await makeActor("1000005", "member", "pending");
  nonaktif = await makeActor("1000006", "admin", "inactive");
});

after(async () => {
  await db().$client.promise().end();
});

describe("akun", () => {
  it("registrasi selalu menjadi member pending dan NIM unik", async () => {
    const id = await auth.registerMember(registration("2000001", { role: "super_admin", status: "active" }), "ip-a");
    const [row] = await db().select().from(profiles).where(eq(profiles.id, id));
    assert.equal(row.role, "member");
    assert.equal(row.status, "pending");
    const [secret] = await db().select().from(credentials).where(eq(credentials.user_id, id));
    assert.ok(!secret.password_hash.includes("123456"));
    await assert.rejects(auth.registerMember(registration("2000001"), "ip-a"), /sudah terdaftar/);
  });

  it("login memeriksa PIN dan dibatasi setelah berulang gagal", async () => {
    assert.equal((await auth.authenticate({ identifier: "1000001", pin: "123456" }, "ip-b")).userId, anggota.id);
    await assert.rejects(auth.authenticate({ identifier: "tidak-ada", pin: "123456" }, "ip-b"), /salah/);
    for (let i = 0; i < 8; i++) {
      await assert.rejects(auth.authenticate({ identifier: "1000002", pin: "000000" }, "ip-b"), /salah/);
    }
    await assert.rejects(auth.authenticate({ identifier: "1000002", pin: "123456" }, "ip-b"), /Terlalu banyak/);
  });

  it("peran hanya bisa diubah super admin", async () => {
    for (const actor of [anggota, pengurus]) {
      await assert.rejects(auth.setMemberRole(actor, { memberId: actor.id, role: "super_admin" }), /Super Admin/);
      await assert.rejects(auth.resetMemberPin(actor, { memberId: lain.id, newPin: "999999" }), /Super Admin/);
    }
    await assert.rejects(auth.setMemberRole(ketua, { memberId: ketua.id, role: "member" }), /menurunkan/);
  });

  it("status anggota dilindungi", async () => {
    await assert.rejects(auth.setMemberStatus(anggota, pendaftar.id, "active"), /izin/);
    await assert.rejects(auth.setMemberStatus(nonaktif, pendaftar.id, "active"), /izin/);
    await assert.rejects(auth.setMemberStatus(pengurus, ketua.id, "inactive"), /Super Admin/);
    await assert.rejects(auth.setMemberStatus(pengurus, pengurus.id, "inactive"), /sendiri/);
    assert.equal((await auth.setMemberStatus(pengurus, pendaftar.id, "active")).approved_by, pengurus.id);
    await db().update(profiles).set({ status: "pending" }).where(eq(profiles.id, pendaftar.id));
  });

  it("ganti PIN butuh PIN lama dan mengakhiri sesi di perangkat lain", async () => {
    const keep = await createSession(pengurus.id);
    const other = await createSession(pengurus.id);
    await assert.rejects(auth.changeOwnPin(pengurus, { currentPin: "000000", newPin: "222222" }, keep), /tidak sesuai/);
    await auth.changeOwnPin(pengurus, { currentPin: "123456", newPin: "222222" }, keep);
    assert.ok(await findActorByToken(keep));
    assert.equal(await findActorByToken(other), null);
  });

  it("reset PIN mengakhiri sesi lama", async () => {
    const token = await createSession(anggota.id);
    await auth.resetMemberPin(ketua, { memberId: anggota.id, newPin: "654321" });
    assert.equal(await findActorByToken(token), null);
    assert.ok(await auth.authenticate({ identifier: "1000001", pin: "654321" }, "ip-c"));
  });
});

describe("hak akses data", () => {
  it("anggota dan akun nonaktif tidak bisa memakai aksi admin", async () => {
    for (const actor of [anggota, pendaftar, nonaktif]) {
      await assert.rejects(admin.saveEvent(actor, null, eventInput()), /izin/);
      await assert.rejects(admin.deleteEvent(actor, anggota.id), /izin/);
      await assert.rejects(admin.getEventAttendanceData(actor, anggota.id), /izin/);
      await assert.rejects(admin.createPoll(actor, {}), /izin/);
      await assert.rejects(admin.saveAnnouncement(actor, null, {}), /izin/);
      await assert.rejects(admin.verifyRecord(actor, {}), /izin/);
      await assert.rejects(admin.saveMedsosTarget(actor, null, {}), /izin/);
    }
    await assert.rejects(admin.saveScoringConfig(pengurus, null, {}), /Super Admin/);
  });

  it("prestasi orang lain dan yang sudah disetujui tidak bisa diubah", async () => {
    const input = {
      title: "Lomba",
      organizer: "BI",
      level: "nasional",
      rank_achieved: "Juara 1",
      event_date: "2026-11-01",
    };
    await assert.rejects(
      member.saveAchievement(lain, { ...input, certificate_path: await upload(anggota, "certificates") }),
      /tidak valid untuk akun/
    );
    const own = await member.saveAchievement(anggota, {
      ...input,
      certificate_path: await upload(anggota, "certificates"),
      verification_status: "approved",
    });
    assert.equal(own.verification_status, "pending");
    assert.equal(own.event_date, "2026-11-01");
    await assert.rejects(member.saveAchievement(lain, { ...input, id: own.id }), /tidak ditemukan/);
    await admin.verifyRecord(pengurus, { table: "achievements", id: own.id, status: "approved", notes: null });
    await assert.rejects(member.saveAchievement(anggota, { ...input, id: own.id }), /sudah disetujui/);
  });

  it("akun nonaktif atau pending tidak bisa mengirim data", async () => {
    await assert.rejects(member.updateContact(pendaftar, { whatsapp: "081234567890" }), /aktif/);
    await assert.rejects(member.saveBusyness(nonaktif, {}), /aktif/);
  });

  it("path file tidak bisa keluar dari folder unggahan", async () => {
    assert.equal(await readStoredFile("certificates", "../../etc/passwd"), null);
    assert.equal(await readStoredFile("certificates", `${anggota.id}/..`), null);
  });
});

describe("absensi", () => {
  it("radius diperiksa server dan bukti lama tidak bisa dipakai ulang", async () => {
    const event = await admin.saveEvent(pengurus, null, eventInput());
    const jauh = await upload(anggota, "attendance-proofs");
    await assert.rejects(
      submitSelfie(anggota, { eventId: event.id, latitude: -7.5, longitude: 109.2725, proofPath: jauh }),
      /di luar area/
    );
    assert.equal(await readStoredFile("attendance-proofs", jauh), null);

    const proofPath = await upload(anggota, "attendance-proofs");
    const input = { eventId: event.id, latitude: -7.4136, longitude: 109.2725, proofPath };
    assert.equal((await submitSelfie(anggota, input)).attendance.verification_status, "approved");
    await assert.rejects(submitSelfie(anggota, input), /sudah pernah dipakai/);
    assert.ok(await readStoredFile("attendance-proofs", proofPath));
    await assert.rejects(
      submitSelfie(anggota, { ...input, proofPath: await upload(anggota, "attendance-proofs") }),
      /sudah memiliki catatan/
    );
    await assert.rejects(submitSelfie(lain, input), /tidak valid untuk akun/);
    assert.equal(await db().$count(attendances, eq(attendances.user_id, anggota.id)), 1);
  });

  it("izin hanya pada hari H, untuk divisi yang dituju, berstatus pending", async () => {
    const khusus = await admin.saveEvent(pengurus, null, eventInput({ target_type: "division", target_divisions: ["Kewirausahaan"] }));
    const body = async (eventId: string) => ({
      eventId,
      status: "izin",
      notes: "Ada ujian",
      proofPath: await upload(lain, "attendance-proofs"),
    });
    await assert.rejects(submitLeave(lain, await body(khusus.id)), /divisi tertentu/);

    const besok = await admin.saveEvent(
      pengurus,
      null,
      eventInput({ start_time: new Date(now + 3 * 86_400_000).toISOString(), end_time: new Date(now + 3 * 86_400_000 + 3_600_000).toISOString() })
    );
    await assert.rejects(submitLeave(lain, await body(besok.id)), /hari H/);

    const hariIni = await admin.saveEvent(pengurus, null, eventInput());
    assert.equal((await submitLeave(lain, await body(hariIni.id))).attendance.verification_status, "pending");
  });
});

describe("polling dan skor", () => {
  it("satu suara per orang, polling tertutup ditolak, pemilih lain disamarkan", async () => {
    const { poll, options } = await admin.createPoll(pengurus, {
      title: "Jadwal",
      target_type: "all",
      is_anonymous: true,
      options: ["Sabtu", "Minggu"],
    });
    await member.castVote(anggota, poll.id, options[0].id);
    await assert.rejects(member.castVote(anggota, poll.id, options[1].id), /sudah memberikan suara/);
    assert.equal((await member.listPollVotes(lain, [poll.id]))[0].user_id, "");
    assert.equal((await member.listPollVotes(pengurus, [poll.id]))[0].user_id, anggota.id);
    await admin.setPollActive(pengurus, poll.id, false);
    await assert.rejects(member.castVote(lain, poll.id, options[0].id), /ditutup/);
  });

  it("rumus skor sama dengan view lama", () => {
    const weights = {
      weight_attendance: 0.4,
      weight_medsos: 0.3,
      weight_achievement: 0.2,
      weight_participation: 0.1,
      target_medsos_reports: 12,
    };
    const counts = { hadir_count: 1, medsos_wajib_count: 6, medsos_pribadi_count: 1, achievement_count: 3, poll_vote_count: 1 };
    assert.deepEqual(computeScores(counts, weights, { mandatoryEvents: 3, polls: 0 }), {
      score_attendance: 33.33,
      score_medsos: 50,
      score_achievement: 100,
      score_participation: 100,
      total_score: 58.33,
    });
  });

  it("skor hanya memuat anggota aktif dan memakai data tersimpan", async () => {
    const scores = await getMemberScores();
    assert.ok(!scores.some((s) => s.user_id === pendaftar.id));
    const mine = scores.find((s) => s.user_id === anggota.id)!;
    assert.equal(mine.hadir_count, 1);
    assert.equal(mine.achievement_count, 1);
    assert.equal(mine.poll_vote_count, 1);
  });

  it("hanya satu konfigurasi penilaian yang aktif", async () => {
    await admin.saveScoringConfig(ketua, null, {
      period_name: "2027/2028",
      weight_attendance: 0.5,
      weight_medsos: 0.2,
      weight_achievement: 0.2,
      weight_participation: 0.1,
      target_medsos_reports: 10,
    });
    const rows = await db()
      .select()
      .from(scoringConfigs)
      .where(and(eq(scoringConfigs.is_active, true), eq(scoringConfigs.campus_id, "ump")));
    assert.deepEqual(rows.map((r) => [r.period_name, r.weight_attendance]), [["2027/2028", 0.5]]);
  });
});

describe("multi-kampus", () => {
  let ketuaUnsoed: Actor, adminUnsoed: Actor, anggotaUnsoed: Actor;
  let unsoed: Record<string, string>;

  before(async () => {
    await campus.importPrograms(pusat, { campusId: "unsoed", text: "Fakultas Teknik | S1 | Informatika" });
    const catalog = (await campus.getCatalog()).find((c) => c.id === "unsoed")!;
    unsoed = {
      campus_id: "unsoed",
      faculty_code: catalog.faculties[0].code,
      prodi_code: catalog.faculties[0].programs[0].code,
    };
    const extra = (nim: string) => ({ ...unsoed, campus_email: `${nim}@mhs.unsoed.ac.id` });
    ketuaUnsoed = await makeActor("3000001", "super_admin", "active", extra("3000001"));
    adminUnsoed = await makeActor("3000002", "admin", "active", extra("3000002"));
    anggotaUnsoed = await makeActor("3000003", "member", "active", extra("3000003"));
  });

  it("seed menyiapkan tiga kampus beserta program studinya", async () => {
    const catalog = await campus.getCatalog();
    assert.equal(catalog.length, 3);
    assert.equal(catalog.find((c) => c.id === "ump")!.faculties.length, 11);
    const uinFaculties = catalog.find((c) => c.id === "uinsaizu")!.faculties;
    assert.equal(uinFaculties.length, 6);
    assert.equal(uinFaculties.flatMap((f) => f.programs).length, 26);
    const unsoedFaculties = catalog.find((c) => c.id === "unsoed")!.faculties;
    assert.equal(unsoedFaculties.length, 12);
    assert.equal(unsoedFaculties.flatMap((f) => f.programs).length, 66);
    assert.ok(catalog.every((c) => c.divisions.length >= 7));
  });

  it("email kampus wajib, berdomain benar, dan unik", async () => {
    const attempt = (campus_email: string) =>
      auth.registerMember(registration("3000009", { ...unsoed, campus_email }), "ip-email");
    await assert.rejects(attempt(""), /email/i);
    await assert.rejects(attempt("orang@gmail.com"), /@mhs\.unsoed\.ac\.id/);
    await assert.rejects(attempt("3000001@MHS.UNSOED.AC.ID"), /sudah dipakai/);
    await assert.rejects(auth.setCampusEmail(anggotaUnsoed, anggotaUnsoed.id, "baru@mhs.unsoed.ac.id"), /izin/);
    assert.equal(
      (await auth.setCampusEmail(adminUnsoed, anggotaUnsoed.id, "baru@mhs.unsoed.ac.id")).campus_email,
      "baru@mhs.unsoed.ac.id"
    );
  });

  it("prodi kampus lain tidak bisa dipakai saat registrasi", async () => {
    await assert.rejects(
      auth.registerMember(registration("3000010", { campus_id: "uinsaizu" }), "ip-x"),
      /tidak dikenal/
    );
  });

  it("admin dan ketua tidak bisa menyentuh kampus lain", async () => {
    const event = await admin.saveEvent(pengurus, null, eventInput());
    const [record] = await db().select().from(achievements).limit(1);
    for (const actor of [adminUnsoed, ketuaUnsoed]) {
      await assert.rejects(admin.saveEvent(actor, event.id, eventInput()), /kewenangan/);
      await assert.rejects(admin.deleteEvent(actor, event.id), /kewenangan/);
      await assert.rejects(admin.getEventAttendanceData(actor, event.id), /kewenangan/);
      await assert.rejects(auth.setMemberStatus(actor, anggota.id, "inactive"), /kewenangan/);
      await assert.rejects(
        admin.verifyRecord(actor, { table: "achievements", id: record.id, status: "rejected", notes: null }),
        /kewenangan/
      );
    }
    await assert.rejects(auth.resetMemberPin(ketuaUnsoed, { memberId: anggota.id, newPin: "999999" }), /kewenangan/);
    await assert.rejects(campus.addDivision(ketuaUnsoed, { campusId: "ump", name: "X" }), /kewenangan/);
    await assert.rejects(campus.addDivision(adminUnsoed, { campusId: "unsoed", name: "X" }), /Super Admin/);
  });

  it("data baru selain dari pusat selalu masuk ke kampus sendiri", async () => {
    const own = await admin.saveEvent(adminUnsoed, null, eventInput({ campus_id: "ump" }));
    assert.equal(own.campus_id, "unsoed");
    const joint = await admin.saveEvent(pusat, null, eventInput({ campus_id: null }));
    assert.equal(joint.campus_id, null);
    await assert.rejects(admin.deleteEvent(adminUnsoed, joint.id), /kewenangan/);

    // Kegiatan kampus lain tidak bisa diabsen, kegiatan gabungan bisa
    const umpEvent = await admin.saveEvent(pengurus, null, eventInput());
    const body = async (eventId: string) => ({
      eventId,
      latitude: -7.4136,
      longitude: 109.2725,
      proofPath: await upload(anggotaUnsoed, "attendance-proofs"),
    });
    await assert.rejects(submitSelfie(anggotaUnsoed, await body(umpEvent.id)), /tidak ditemukan/);
    assert.equal((await submitSelfie(anggotaUnsoed, await body(joint.id))).attendance.status, "hadir");
    const data = await admin.getEventAttendanceData(adminUnsoed, joint.id);
    assert.ok(data.members.length > 0 && data.members.every((m) => m.nim.startsWith("3")));
  });

  it("akun pusat tambahan hanya diangkat dan dicabut pusat dengan PIN", async () => {
    await db()
      .update(credentials)
      .set({ password_hash: await hashPassword("pin-pusat-aman") })
      .where(eq(credentials.user_id, pusat.id));
    const calon = await makeActor("1000090", "member", "active");
    const grant = (actor: Actor, memberId: string, currentPin = "pin-pusat-aman") =>
      auth.grantPusat(actor, { memberId, currentPin });

    await assert.rejects(grant(ketuaUnsoed, calon.id), /pusat/);
    await assert.rejects(grant(pusat, calon.id, "salah-pin"), /tidak sesuai/);
    await assert.rejects(grant(pusat, nonaktif.id), /aktif/);
    const diangkat = await grant(pusat, calon.id);
    assert.deepEqual([diangkat.role, diangkat.campus_id], ["super_admin", null]);
    await assert.rejects(grant(pusat, calon.id), /sudah/);
    await assert.rejects(auth.setMemberRole(pusat, { memberId: calon.id, role: "member" }), /Cabut Pusat/);

    const revoke = (memberId: string) =>
      auth.revokePusat(pusat, { memberId, campusId: "unsoed", currentPin: "pin-pusat-aman" });
    await assert.rejects(revoke(pusat.id), /sendiri/);
    await assert.rejects(revoke(ketuaUnsoed.id), /bukan akun pusat/);
    const dicabut = await revoke(calon.id);
    assert.deepEqual([dicabut.role, dicabut.campus_id], ["member", "unsoed"]);
    // Dihapus agar tidak mengubah hitungan anggota pada tes berikutnya
    await db().delete(profiles).where(eq(profiles.id, calon.id));
  });

  it("presensi manual hanya oleh Ketua kampusnya atau pusat", async () => {
    const event = await admin.saveEvent(pusat, null, eventInput({ campus_id: null }));
    const mark = (actor: Actor, userId: string, extra = {}) =>
      markPresent(actor, { eventId: event.id, userId, reason: "GPS tidak akurat", ...extra });

    await assert.rejects(mark(adminUnsoed, anggotaUnsoed.id), /Super Admin/);
    await assert.rejects(mark(anggotaUnsoed, anggotaUnsoed.id), /Super Admin/);
    await assert.rejects(mark(ketuaUnsoed, anggota.id), /kewenangan/);
    await assert.rejects(mark(ketuaUnsoed, ketuaUnsoed.id), /sendiri/);
    await assert.rejects(mark(ketuaUnsoed, anggotaUnsoed.id, { reason: "ok" }), /Alasan/);

    const row = await mark(ketuaUnsoed, anggotaUnsoed.id);
    assert.deepEqual(
      [row.status, row.method, row.verification_status, row.verified_by],
      ["hadir", "manual", "approved", ketuaUnsoed.id]
    );
    assert.match(row.admin_notes ?? "", /GPS tidak akurat/);
    await assert.rejects(mark(ketuaUnsoed, anggotaUnsoed.id), /sudah tercatat/);
    assert.equal((await mark(pusat, ketuaUnsoed.id)).status, "hadir");

    const later = await admin.saveEvent(
      pusat,
      null,
      eventInput({
        campus_id: null,
        start_time: new Date(now + 3_600_000).toISOString(),
        end_time: new Date(now + 7_200_000).toISOString(),
      })
    );
    await assert.rejects(mark(ketuaUnsoed, anggotaUnsoed.id, { eventId: later.id }), /belum dimulai/);
  });

  it("email akun pusat hanya diganti pemiliknya lewat konfirmasi PIN", async () => {
    const change = (actor: Actor, currentPin: string, email: string) =>
      auth.changeOwnEmail(actor, { currentPin, email });
    const emailOf = async (id: string) =>
      (await db().select().from(profiles).where(eq(profiles.id, id)))[0].campus_email;

    await auth.resetMemberPin(pusat, { memberId: ketuaUnsoed.id, newPin: "111222" });
    await assert.rejects(change(ketuaUnsoed, "111222", "ketua@contoh.com"), /pusat/);
    await assert.rejects(change(anggota, "123456", "anggota@contoh.com"), /pusat/);
    await assert.rejects(auth.setCampusEmail(ketuaUnsoed, pusat.id, "rebut@contoh.com"), /kewenangan/);

    await db()
      .update(credentials)
      .set({ password_hash: await hashPassword("pin-pusat-aman") })
      .where(eq(credentials.user_id, pusat.id));
    await db()
      .insert(googleAccounts)
      .values({ user_id: pusat.id, subject: "g-pusat", email: "lama@contoh.com", linked_at: new Date().toISOString() });
    await assert.rejects(change(pusat, "salah-pin", "baru@contoh.com"), /tidak sesuai/);
    assert.deepEqual(await change(pusat, "pin-pusat-aman", " Baru@Contoh.com "), { email: "baru@contoh.com" });
    assert.equal(await emailOf(pusat.id), "baru@contoh.com");
    const links = await db().select().from(googleAccounts).where(eq(googleAccounts.user_id, pusat.id));
    assert.equal(links.length, 0);
    await assert.rejects(auth.setCampusEmail(pusat, pusat.id, "tanpa-pin@contoh.com"), /Profil/);
  });

  it("peran ketua hanya ditetapkan pusat", async () => {
    await assert.rejects(auth.setMemberRole(ketuaUnsoed, { memberId: adminUnsoed.id, role: "super_admin" }), /pusat/);
    await auth.setMemberRole(ketuaUnsoed, { memberId: anggotaUnsoed.id, role: "admin" });
    await auth.setMemberRole(ketuaUnsoed, { memberId: anggotaUnsoed.id, role: "member" });
    await assert.rejects(auth.setMemberRole(ketuaUnsoed, { memberId: pusat.id, role: "member" }), /kewenangan/);
  });

  it("nama ketua dan medsos bersama hanya milik pusat", async () => {
    const profile = {
      campusId: "unsoed",
      leader_name: "Ketua Baru",
      email_domains: ["@mhs.unsoed.ac.id"],
      latitude: -7.4,
      longitude: 109.2,
    };
    await assert.rejects(campus.updateCampusProfile(ketuaUnsoed, profile), /pusat/);
    assert.deepEqual((await campus.updateCampusProfile(pusat, profile)).email_domains, ["mhs.unsoed.ac.id"]);

    const target = { platform: "instagram", account_name: "Akun", account_handle: "@akun", is_active: true };
    assert.equal((await admin.saveMedsosTarget(ketuaUnsoed, null, { ...target, campus_id: null })).campus_id, "unsoed");
    const shared = await admin.saveMedsosTarget(pusat, null, { ...target, campus_id: null });
    await assert.rejects(admin.deleteMedsosTarget(ketuaUnsoed, shared.id), /kewenangan/);
  });

  it("impor massal membaca tab dan pemisah, menolak baris salah, melewati duplikat", async () => {
    const parsed = parseBulkPrograms(
      "Fakultas\tJenjang\tProgram Studi\nFakultas Hukum\ts1\tIlmu Hukum\nFakultas Hukum; S1; Ilmu Hukum\nsalah"
    );
    assert.equal(parsed.rows.length, 1);
    assert.equal(parsed.duplicates, 1);
    assert.equal(parsed.errors.length, 1);
    await assert.rejects(campus.importPrograms(ketuaUnsoed, { campusId: "unsoed", text: "salah" }), /Baris 1/);

    const result = await campus.importPrograms(ketuaUnsoed, {
      campusId: "unsoed",
      text: "Fakultas Uji | S1 | Ilmu Uji\nfakultas teknik | S1 | Informatika",
    });
    assert.deepEqual(result, { added: 1, skipped: 1, newFaculties: 1 });
    const [{ id }] = await db()
      .select()
      .from(faculties)
      .where(and(eq(faculties.campus_id, "unsoed"), eq(faculties.name, "Fakultas Uji")));
    await campus.deleteFaculty(ketuaUnsoed, id);
    assert.equal(await db().$count(studyPrograms, eq(studyPrograms.faculty_id, id)), 0);
  });

  it("ganti nama dan hapus divisi memindahkan anggota serta target, hanya di kampus itu", async () => {
    const find = async (campusId: string, name: string) =>
      (await db().select().from(divisions).where(and(eq(divisions.campus_id, campusId), eq(divisions.name, name))))[0];
    const divisionOf = async (actor: Actor) =>
      (await db().select().from(profiles).where(eq(profiles.id, actor.id)))[0].division;
    const event = await admin.saveEvent(
      adminUnsoed,
      null,
      eventInput({ target_type: "division", target_divisions: ["Pendidikan"] })
    );

    await campus.renameDivision(ketuaUnsoed, (await find("unsoed", "Pendidikan")).id, "Edukasi");
    assert.equal(await divisionOf(anggotaUnsoed), "Edukasi");
    assert.equal(await divisionOf(anggota), "Pendidikan");

    const edukasi = await find("unsoed", "Edukasi");
    assert.equal(await campus.countDivisionMembers(ketuaUnsoed, edukasi.id), 3);
    await assert.rejects(campus.deleteDivision(ketuaUnsoed, edukasi.id, null), /pengganti/);
    await assert.rejects(
      campus.deleteDivision(ketuaUnsoed, edukasi.id, (await find("ump", "Kewirausahaan")).id),
      /pengganti/
    );
    await campus.deleteDivision(ketuaUnsoed, edukasi.id, (await find("unsoed", "Kewirausahaan")).id);
    assert.equal(await divisionOf(anggotaUnsoed), "Kewirausahaan");
    const [stored] = await db().select().from(events).where(eq(events.id, event.id));
    assert.deepEqual(stored.target_divisions, ["Kewirausahaan"]);
  });

  it("skor dihitung per kampus dan akun pusat tidak dinilai", async () => {
    const own = await getMemberScores("unsoed");
    assert.ok(own.length > 0 && own.every((s) => s.campus_id === "unsoed"));
    assert.ok(!(await getMemberScores()).some((s) => s.user_id === pusat.id));
  });

  it("pemindahan data tahap 1 tidak berulang", async () => {
    await seedBaseline();
    assert.ok((await db().$count(events, isNull(events.campus_id))) > 0);
  });
});

describe("login email dan Google", () => {
  let budi: Actor, tono: Actor;
  const identity = (actor: Actor, subject: string) => ({ subject, email: `${actor.nim}@ump.test` });

  before(async () => {
    budi = await makeActor("4000001");
    tono = await makeActor("4000002");
  });

  it("masuk dengan email kampus, tidak peduli huruf besar", async () => {
    const result = await auth.authenticate({ identifier: "4000001@UMP.test", pin: "123456" }, "ip-g");
    assert.equal(result.userId, budi.id);
    await assert.rejects(auth.authenticate({ identifier: "tidak@ada.test", pin: "123456" }, "ip-g"), /salah/);
  });

  it("NIM dan email berbagi satu jatah percobaan", async () => {
    for (let i = 0; i < 4; i++) {
      await assert.rejects(auth.authenticate({ identifier: "4000002", pin: "000000" }, "ip-h"), /salah/);
      await assert.rejects(auth.authenticate({ identifier: "4000002@ump.test", pin: "000000" }, "ip-h"), /salah/);
    }
    await assert.rejects(auth.authenticate({ identifier: "4000002@ump.test", pin: "123456" }, "ip-h"), /Terlalu banyak/);
  });

  it("klaim ID token diperiksa", () => {
    const good = {
      iss: "https://accounts.google.com",
      aud: "klien",
      exp: Math.floor(Date.now() / 1000) + 600,
      nonce: "n1",
      sub: "123",
      email: "A@UMP.test",
      email_verified: true,
    };
    const expected = { clientId: "klien", nonce: "n1" };
    assert.deepEqual(google.verifyClaims(good, expected), { subject: "123", email: "a@ump.test" });
    for (const bad of [{ aud: "lain" }, { nonce: "n2" }, { exp: 1 }, { iss: "https://jahat.example" }]) {
      assert.throws(() => google.verifyClaims({ ...good, ...bad }, expected), /gagal/);
    }
    assert.throws(() => google.verifyClaims({ ...good, email_verified: false }, expected), /belum-terverifikasi/);
  });

  it("login Google hanya setelah ditautkan pemiliknya", async () => {
    await assert.rejects(google.findGoogleLogin(identity(budi, "sub-budi")), /belum-tertaut/);
    await assert.rejects(google.linkGoogle(budi, identity(tono, "sub-budi")), /email-beda/);
    await assert.rejects(google.linkGoogle(pendaftar, identity(pendaftar, "sub-p")), /tidak-aktif/);
    await google.linkGoogle(budi, identity(budi, "sub-budi"));
    assert.equal((await google.findGoogleLogin(identity(budi, "sub-budi"))).userId, budi.id);
    // Email sama tetapi akun Google berbeda tidak diterima
    await assert.rejects(google.findGoogleLogin(identity(budi, "sub-lain")), /belum-tertaut/);
    await assert.rejects(google.linkGoogle(tono, identity(tono, "sub-budi")), /sudah-dipakai/);
  });

  it("foto Google dipakai hanya bila belum ada foto dan alamatnya milik Google", async () => {
    const png = await sharp({ create: { width: 96, height: 96, channels: 3, background: "#0066b3" } }).png().toBuffer();
    const asked: string[] = [];
    const fetcher = (async (url: URL) => {
      asked.push(String(url));
      return new Response(new Uint8Array(png), { headers: { "content-type": "image/png" } });
    }) as unknown as typeof fetch;
    const avatarOf = async () =>
      (await db().select().from(profiles).where(eq(profiles.id, tono.id)))[0].avatar_url;

    for (const url of ["http://lh3.googleusercontent.com/a", "https://jahat.example/a", "https://googleusercontent.com.jahat.example/a"]) {
      assert.equal(await importGoogleAvatar(tono.id, url, fetcher), false);
    }
    assert.equal(asked.length, 0);

    assert.equal(await importGoogleAvatar(tono.id, "https://lh3.googleusercontent.com/a/abc=s96-c", fetcher), true);
    assert.match(asked[0], /=s256-c$/);
    const avatar = await avatarOf();
    assert.match(avatar!, new RegExp(`^/api/files/avatars/${tono.id}/[0-9a-f-]+\\.jpg$`));
    assert.ok(await readStoredFile("avatars", avatar!.replace("/api/files/avatars/", "")));

    assert.equal(await importGoogleAvatar(tono.id, "https://lh3.googleusercontent.com/a/lain", fetcher), false);
    assert.equal(await avatarOf(), avatar);
  });

  it("ganti email kampus atau putuskan menghapus tautan", async () => {
    await auth.setCampusEmail(pusat, budi.id, "baru-4000001@ump.test");
    await assert.rejects(google.findGoogleLogin(identity(budi, "sub-budi")), /belum-tertaut/);
    await google.linkGoogle(tono, identity(tono, "sub-tono"));
    await google.unlinkGoogle(tono);
    assert.equal(await google.getGoogleLink(tono.id), null);
  });
});

describe("notifikasi", () => {
  let ani: Actor, budiK: Actor, adminU: Actor;
  const sent: { endpoint: string; payload: { title: string; url: string } }[] = [];
  const device = (name: string) => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
    keys: { p256dh: "p".repeat(87), auth: "a".repeat(22) },
  });
  const inbox = async (actor: Actor) => (await notif.listNotifications(actor)).map((n) => n.title);
  const clear = async () => {
    await db().delete(notifications);
    sent.length = 0;
  };

  before(async () => {
    notif.setPushSender(async (subscription, payload) => {
      if (subscription.endpoint.endsWith("mati")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      sent.push({ endpoint: subscription.endpoint, payload: JSON.parse(payload) });
    });
    ani = await makeActor("7000001");
    budiK = await makeActor("7000002", "member", "active", { division: "Kewirausahaan" });
    const unsoedRows = await db().select().from(profiles).where(and(eq(profiles.campus_id, "unsoed"), eq(profiles.role, "admin")));
    adminU = (await findActorByToken(await createSession(unsoedRows[0].id)))!;
  });

  after(() => notif.setPushSender(null));

  it("hanya menerima alamat layanan push resmi", async () => {
    for (const endpoint of ["http://fcm.googleapis.com/x", "https://jahat.example/x", "https://127.0.0.1/x", "https://fcm.googleapis.com.jahat.example/x"]) {
      await assert.rejects(notif.savePushSubscription(ani, { ...device("a"), endpoint }), /tidak didukung/);
    }
    await notif.savePushSubscription(ani, device("ani"));
    await notif.savePushSubscription(ani, device("mati"));
  });

  it("pengumuman sampai ke sasaran kampus dan divisi saja", async () => {
    await clear();
    await admin.saveAnnouncement(pengurus, null, {
      title: "Rapat",
      content: "isi",
      is_pinned: false,
      target_type: "division",
      target_divisions: ["Pendidikan"],
    });
    await notif.flushPushes();
    assert.deepEqual(await inbox(ani), ["Pengumuman: Rapat"]);
    assert.deepEqual(await inbox(budiK), []);
    assert.deepEqual(await inbox(adminU), []);
    assert.deepEqual(sent.map((s) => s.endpoint.split("/").pop()), ["ani"]);
    // Langganan yang sudah dicabut perangkat dihapus
    assert.equal(await db().$count(pushSubscriptions, eq(pushSubscriptions.user_id, ani.id)), 1);
  });

  it("hasil validasi ke pemilik, antrean admin sekali sehari dan hanya kampusnya", async () => {
    await clear();
    const input = { title: "L", organizer: "O", level: "nasional", rank_achieved: "1", event_date: "2026-11-01" };
    const first = await member.saveAchievement(ani, { ...input, certificate_path: await upload(ani, "certificates") });
    await member.saveAchievement(ani, { ...input, certificate_path: await upload(ani, "certificates") });
    assert.deepEqual(await inbox(pengurus), ["Ada antrean validasi baru"]);
    assert.deepEqual(await inbox(pusat), ["Ada antrean validasi baru"]);
    assert.deepEqual(await inbox(adminU), []);
    await admin.verifyRecord(pengurus, { table: "achievements", id: first.id, status: "rejected", notes: "Buram" });
    const [note] = await notif.listNotifications(ani);
    assert.equal(note.title, "Prestasi ditolak");
    assert.match(note.body, /Buram/);
  });

  it("persetujuan hanya masuk lonceng, penolakan juga ke HP", async () => {
    await clear();
    await notif.savePushSubscription(ani, device("ani"));
    const input = { title: "S", organizer: "O", level: "nasional", rank_achieved: "1", event_date: "2026-11-02" };
    const record = await member.saveAchievement(ani, { ...input, certificate_path: await upload(ani, "certificates") });
    const verify = (status: string) =>
      admin.verifyRecord(pengurus, { table: "achievements", id: record.id, status, notes: null });

    await verify("approved");
    await notif.flushPushes();
    assert.deepEqual(await inbox(ani), ["Prestasi disetujui"]);
    assert.equal(sent.length, 0);

    await new Promise((resolve) => setTimeout(resolve, 5));
    await verify("rejected");
    await notif.flushPushes();
    assert.deepEqual(sent.map((s) => s.payload.title), ["Prestasi ditolak"]);
  });

  it("pendaftar baru dan persetujuan diberitahukan", async () => {
    await clear();
    const id = await auth.registerMember(registration("7000003"), "ip-n");
    assert.deepEqual(await inbox(pengurus), ["Pendaftar baru"]);
    await auth.setMemberStatus(pengurus, id, "active");
    const rows = await db().select().from(notifications).where(eq(notifications.user_id, id));
    assert.deepEqual(rows.map((r) => r.title), ["Akun Anda disetujui"]);
  });

  it("pengguna hanya bisa membaca dan menandai miliknya", async () => {
    await clear();
    await notif.notify([ani.id], { title: "Satu", body: "b", url: "/dashboard", key: "uji:1" });
    const [row] = await notif.listNotifications(ani);
    await notif.markRead(budiK, row.id);
    assert.equal(await notif.countUnread(ani), 1);
    await notif.markRead(ani, row.id);
    assert.equal(await notif.countUnread(ani), 0);
    assert.equal(await notif.notify([ani.id], { title: "Satu", body: "b", url: "/dashboard", key: "uji:1" }), 0);
  });

  it("pengingat kegiatan: sebelum mulai dan sebelum ditutup, hanya yang belum absen, tidak berulang", async () => {
    await db().delete(events);
    await clear();
    const base = Date.now();
    const at = (minutes: number) => new Date(base + minutes * 60_000).toISOString();
    const event = await admin.saveEvent(pengurus, null, eventInput({ start_time: at(180), end_time: at(300) }));
    await clear();
    const titles = async (actor: Actor) => (await inbox(actor)).filter((t) => /segera/.test(t));

    await runReminders(new Date(base));
    assert.deepEqual(await titles(ani), []);
    await runReminders(new Date(base + 150 * 60_000));
    await runReminders(new Date(base + 165 * 60_000));
    assert.deepEqual(await titles(ani), ["Kegiatan segera dimulai"]);

    await db().insert(attendances).values({ event_id: event.id, user_id: budiK.id });
    await runReminders(new Date(base + 280 * 60_000));
    assert.ok((await titles(ani)).includes("Absensi segera ditutup"));
    assert.ok(!(await titles(budiK)).includes("Absensi segera ditutup"));
    assert.deepEqual(await titles(adminU), []);
  });

  it("pengingat medsos hanya tanggal 25 dan 28 mulai pukul 09.00 WIB", async () => {
    await clear();
    const count = async () => (await inbox(ani)).filter((t) => t.startsWith("Laporan media sosial")).length;
    await runReminders(new Date("2027-01-24T05:00:00Z"));
    await runReminders(new Date("2027-01-25T01:30:00Z")); // 08.30 WIB
    assert.equal(await count(), 0);
    await runReminders(new Date("2027-01-25T02:00:00Z")); // 09.00 WIB
    await runReminders(new Date("2027-01-25T06:00:00Z"));
    assert.equal(await count(), 1);
    await runReminders(new Date("2027-01-28T02:00:00Z"));
    assert.equal(await count(), 2);
  });

  it("reset PIN mencabut langganan perangkat", async () => {
    await auth.resetMemberPin(pusat, { memberId: ani.id, newPin: "654321" });
    assert.equal(await db().$count(pushSubscriptions, eq(pushSubscriptions.user_id, ani.id)), 0);
  });
});

describe("persiapan server", () => {
  it("migrasi dan data awal aman dijalankan ulang", async () => {
    await prepareDatabase();
    await prepareDatabase();
  });

  it("SUPER_ADMIN_NIM tidak berlaku bila sudah ada Super Admin", async () => {
    assert.equal(await bootstrapSuperAdmin("1000001"), false);
    await db().update(profiles).set({ role: "admin" }).where(eq(profiles.role, "super_admin"));
    assert.equal(await bootstrapSuperAdmin("belum-daftar"), false);
    assert.equal(await bootstrapSuperAdmin("1000001"), true);
    const [row] = await db().select().from(profiles).where(eq(profiles.nim, "1000001"));
    assert.deepEqual([row.role, row.status], ["super_admin", "active"]);
  });
});
