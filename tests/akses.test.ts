import { resetDatabase } from "./setup";

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { attendances, campuses, credentials, profiles, scoringConfigs } from "../src/db/schema";
import type { Actor } from "../src/server/guard";
import { computeScores } from "../src/server/score-formula";
import * as admin from "../src/server/services/admin";
import { submitLeave, submitSelfie } from "../src/server/services/attendance";
import * as auth from "../src/server/services/auth";
import * as member from "../src/server/services/member";
import { getMemberScores } from "../src/server/services/scores";
import { createSession, findActorByToken } from "../src/server/session-store";
import { bootstrapSuperAdmin, prepareDatabase } from "../src/server/startup";
import { readStoredFile, saveFile } from "../src/server/storage";

const registration = (nim: string, extra = {}) => ({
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

async function makeActor(nim: string, role: Actor["role"] = "member", status: Actor["status"] = "active"): Promise<Actor> {
  const id = await auth.registerMember(registration(nim), `ip-${nim}`);
  await db().update(profiles).set({ role, status }).where(eq(profiles.id, id));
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

let anggota: Actor, lain: Actor, pengurus: Actor, ketua: Actor, pendaftar: Actor, nonaktif: Actor;

before(async () => {
  await resetDatabase();
  await db().insert(campuses).values({ id: "ump", name: "UMP" });
  await db().insert(scoringConfigs).values({ campus_id: "ump", period_name: "2026/2027" });
  anggota = await makeActor("1000001");
  lain = await makeActor("1000002");
  pengurus = await makeActor("1000003", "admin");
  ketua = await makeActor("1000004", "super_admin");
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
    assert.equal((await auth.authenticate({ nim: "1000001", pin: "123456" }, "ip-b")).userId, anggota.id);
    await assert.rejects(auth.authenticate({ nim: "tidak-ada", pin: "123456" }, "ip-b"), /salah/);
    for (let i = 0; i < 8; i++) {
      await assert.rejects(auth.authenticate({ nim: "1000002", pin: "000000" }, "ip-b"), /salah/);
    }
    await assert.rejects(auth.authenticate({ nim: "1000002", pin: "123456" }, "ip-b"), /Terlalu banyak/);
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
    assert.ok(await auth.authenticate({ nim: "1000001", pin: "654321" }, "ip-c"));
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
    const rows = await db().select().from(scoringConfigs).where(eq(scoringConfigs.is_active, true));
    assert.deepEqual(rows.map((r) => [r.period_name, r.weight_attendance]), [["2027/2028", 0.5]]);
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
