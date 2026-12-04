// Langganan Web Push di perangkat ini. Hanya dipakai di browser.
import { getPushPublicKey, removePushSubscription, savePushSubscription } from "@/server/actions/notifications";

export type PushState = "tidak-didukung" | "diblokir" | "mati" | "aktif";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return "tidak-didukung";
  if (Notification.permission === "denied") return "diblokir";
  return Notification.permission === "granted" && (await currentSubscription()) ? "aktif" : "mati";
}

function decodeKey(base64: string) {
  const text = atob((base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

/** Meminta izin (hanya dipanggil dari klik) lalu menyimpan langganan. */
export async function enablePush(): Promise<PushState> {
  if (!supported()) return "tidak-didukung";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "diblokir" : "mati";

  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const key = await getPushPublicKey();
  if (!key.ok) throw new Error(key.error);
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(key.data),
  });
  const saved = await savePushSubscription(subscription.toJSON());
  if (!saved.ok) {
    await subscription.unsubscribe();
    throw new Error(saved.error);
  }
  return "aktif";
}

/** Dipakai saat dimatikan dan saat keluar akun. Tidak pernah melempar error. */
export async function disablePush() {
  try {
    if (!supported()) return;
    const subscription = await currentSubscription();
    if (!subscription) return;
    await removePushSubscription(subscription.endpoint);
    await subscription.unsubscribe();
  } catch {
    // Keluar akun tidak boleh tertahan karena notifikasi
  }
}
