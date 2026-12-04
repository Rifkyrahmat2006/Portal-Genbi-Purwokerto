// Notifikasi dalam aplikasi dan Web Push. Kegagalan di sini tidak boleh menggagalkan aksi utama.
import { createHash, randomUUID } from "node:crypto";
import { and, count, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { z } from "zod";
import { db } from "@/db";
import { appSettings, notifications, profiles, pushSubscriptions } from "@/db/schema";
import { SafeAppError } from "@/lib/security-helpers";
import { uuidStringSchema } from "@/lib/validation-schemas";
import type { Actor } from "../guard";
import { parse } from "./input";

export interface NotificationContent {
  title: string;
  body: string;
  url: string;
  /** Kunci unik kejadian; penerima yang sama tidak diberi tahu dua kali. */
  key: string;
  /** Hanya masuk lonceng; tidak membunyikan HP. */
  silent?: boolean;
}

const clip = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

// ---------------------------------------------------------------- Web Push

// Server hanya mengirim ke layanan push resmi, bukan ke alamat sembarang dari browser
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  ".push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
];

export function isPushEndpoint(raw: string) {
  try {
    const url = new URL(raw);
    return (
      url.protocol === "https:" &&
      PUSH_HOSTS.some((host) => (host.startsWith(".") ? url.hostname.endsWith(host) : url.hostname === host))
    );
  } catch {
    return false;
  }
}

/** Kunci VAPID dibuat sekali lalu disimpan, sehingga tidak perlu diisi manual. */
export async function getVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const read = async () => (await db().select().from(appSettings).where(eq(appSettings.name, "vapid")).limit(1))[0];
  let row = await read();
  if (!row) {
    // Bila dua proses bersamaan, yang pertama tersimpan yang dipakai
    await db()
      .insert(appSettings)
      .values({ name: "vapid", value: JSON.stringify(generateVAPIDKeys()) })
      .onDuplicateKeyUpdate({ set: { name: sql`name` } });
    row = (await read())!;
  }
  return JSON.parse(row.value);
}

export type PushSender = (
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: string
) => Promise<unknown>;

const defaultSender: PushSender = async (subscription, payload) => {
  const { publicKey, privateKey } = await getVapidKeys();
  const appUrl = process.env.APP_URL?.trim();
  return sendNotification(subscription, payload, {
    vapidDetails: {
      subject: appUrl?.startsWith("https://") ? appUrl : "https://genbi.rifkyprakoso.my.id",
      publicKey,
      privateKey,
    },
    TTL: 24 * 60 * 60,
    timeout: 10_000,
  });
};

let sender = defaultSender;
/** Dipakai tes agar tidak mengirim sungguhan. */
export const setPushSender = (next: PushSender | null) => {
  sender = next ?? defaultSender;
};

const pending = new Set<Promise<unknown>>();
export const flushPushes = () => Promise.all(pending);

async function push(userIds: string[], content: NotificationContent) {
  const subscriptions = await db().select().from(pushSubscriptions).where(inArray(pushSubscriptions.user_id, userIds));
  const payload = JSON.stringify({ title: content.title, body: content.body, url: content.url, tag: content.key });

  for (let index = 0; index < subscriptions.length; index += 20) {
    await Promise.all(
      subscriptions.slice(index, index + 20).map(async (row) => {
        try {
          await sender({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload);
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          // 404/410: perangkat sudah mencabut langganan
          if (status === 404 || status === 410) {
            await db().delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint_hash, row.endpoint_hash));
          } else {
            console.error("Gagal mengirim push:", status ?? (error as Error).message);
          }
        }
      })
    );
  }
}

// ---------------------------------------------------------------- Membuat notifikasi

/** Menyimpan notifikasi lalu mengirim push di belakang layar. Mengembalikan jumlah yang benar-benar baru. */
export async function notify(userIds: string[], content: NotificationContent): Promise<number> {
  try {
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return 0;
    const rows = unique.map((userId) => ({
      id: randomUUID(),
      user_id: userId,
      title: clip(content.title, 200),
      body: clip(content.body, 300),
      url: content.url,
      dedupe_key: content.key.slice(0, 120),
    }));
    await db()
      .insert(notifications)
      .values(rows)
      .onDuplicateKeyUpdate({ set: { user_id: sql`user_id` } });

    // Hanya baris yang benar-benar tersimpan (bukan duplikat) yang dikirim
    const inserted = await db()
      .select({ userId: notifications.user_id })
      .from(notifications)
      .where(inArray(notifications.id, rows.map((row) => row.id)));
    if (inserted.length > 0 && !content.silent) {
      const task = push(inserted.map((row) => row.userId), content)
        .catch((error) => console.error("Gagal mengirim push:", error))
        .finally(() => pending.delete(task));
      pending.add(task);
    }
    return inserted.length;
  } catch (error) {
    console.error("Gagal membuat notifikasi:", error);
    return 0;
  }
}

// ---------------------------------------------------------------- Penerima

/** Anggota aktif yang menjadi sasaran: kampus tertentu (null = semua) dan divisi bila dibatasi. */
export async function audienceIds(
  campusId: string | null,
  targetType: string,
  targetDivisions: string[] | null,
  excludeId?: string
) {
  if (targetType === "specific") return [];
  const rows = await db()
    .select({ id: profiles.id, campus_id: profiles.campus_id, division: profiles.division })
    .from(profiles)
    .where(and(eq(profiles.status, "active"), campusId ? eq(profiles.campus_id, campusId) : undefined));
  return rows
    .filter((row) => row.campus_id !== null && row.id !== excludeId)
    .filter((row) => targetType === "all" || (targetDivisions ?? []).includes(row.division))
    .map((row) => row.id);
}

/** Admin dan ketua kampus tersebut beserta akun pusat. */
export async function adminIds(campusId: string | null, excludeId?: string) {
  const rows = await db()
    .select({ id: profiles.id })
    .from(profiles)
    .where(
      and(
        eq(profiles.status, "active"),
        or(
          and(eq(profiles.role, "super_admin"), isNull(profiles.campus_id)),
          campusId
            ? and(inArray(profiles.role, ["admin", "super_admin"]), eq(profiles.campus_id, campusId))
            : undefined
        )
      )
    );
  return rows.map((row) => row.id).filter((id) => id !== excludeId);
}

// ---------------------------------------------------------------- Milik pengguna

export async function listNotifications(actor: Actor) {
  return db()
    .select()
    .from(notifications)
    .where(eq(notifications.user_id, actor.id))
    .orderBy(desc(notifications.created_at))
    .limit(50);
}

export async function countUnread(actor: Actor) {
  const [row] = await db()
    .select({ total: count() })
    .from(notifications)
    .where(and(eq(notifications.user_id, actor.id), isNull(notifications.read_at)));
  return row.total;
}

/** Tanpa ID berarti semua. Selalu dibatasi milik pengguna sendiri. */
export async function markRead(actor: Actor, notificationId?: unknown) {
  const id = notificationId == null ? null : parse(uuidStringSchema, notificationId);
  await db()
    .update(notifications)
    .set({ read_at: new Date().toISOString() })
    .where(
      and(
        eq(notifications.user_id, actor.id),
        isNull(notifications.read_at),
        id ? eq(notifications.id, id) : undefined
      )
    );
}

const hashEndpoint = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

const subscriptionSchema = z.object({
  endpoint: z.string().max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

export async function savePushSubscription(actor: Actor, input: unknown) {
  const data = parse(subscriptionSchema, input);
  if (!isPushEndpoint(data.endpoint)) throw new SafeAppError("Layanan notifikasi perangkat ini tidak didukung.");
  const values = { user_id: actor.id, endpoint: data.endpoint, p256dh: data.keys.p256dh, auth: data.keys.auth };
  // Satu perangkat milik pengguna yang terakhir mengaktifkannya
  await db()
    .insert(pushSubscriptions)
    .values({ endpoint_hash: hashEndpoint(data.endpoint), ...values })
    .onDuplicateKeyUpdate({ set: values });
}

export async function removePushSubscription(actor: Actor, endpoint: unknown) {
  const value = parse(z.string().max(1000), endpoint);
  await db()
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint_hash, hashEndpoint(value)), eq(pushSubscriptions.user_id, actor.id)));
}
