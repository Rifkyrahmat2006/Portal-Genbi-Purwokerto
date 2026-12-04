// Jalur pengiriman asli: enkripsi dan tanda tangan VAPID, ke alamat yang tidak ada di komputer ini.
import { resetDatabase } from "./setup";

import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import { after, before, it, mock } from "node:test";
import { db } from "../src/db";
import { campuses, profiles, pushSubscriptions } from "../src/db/schema";
import { flushPushes, getVapidKeys, notify } from "../src/server/services/notifications";

before(resetDatabase);
after(async () => {
  await db().$client.promise().end();
});

it("kunci VAPID dibuat sekali dan pesan berhasil disusun sampai tahap koneksi", async () => {
  const keys = await getVapidKeys();
  assert.deepEqual(await getVapidKeys(), keys);

  await db().insert(campuses).values({ id: "ump", name: "UMP" });
  const [id] = ["00000000-0000-0000-0000-000000000001"];
  await db().insert(profiles).values({
    id, campus_id: "ump", nim: "1", full_name: "A", faculty_code: "F", faculty_name: "F",
    prodi_code: "P", prodi_name: "P", division: "D", batch_year: 2026,
  });
  const device = createECDH("prime256v1");
  await db().insert(pushSubscriptions).values({
    endpoint_hash: "a".repeat(64),
    user_id: id,
    endpoint: "https://127.0.0.1:1/push",
    p256dh: device.generateKeys("base64url"),
    auth: randomBytes(16).toString("base64url"),
  });

  const errors = mock.method(console, "error", () => {});
  assert.equal(await notify([id], { title: "Uji", body: "isi", url: "/dashboard", key: "k" }), 1);
  await flushPushes();
  const logged = errors.mock.calls.map((call) => call.arguments.join(" ")).join("\n");
  errors.mock.restore();
  assert.match(logged, /ECONNREFUSED/);
});
