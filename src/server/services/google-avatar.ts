import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { removeFile, saveFile } from "../storage";

const MAX_BYTES = 2 * 1024 * 1024;

/** Hanya alamat foto milik Google yang diambil server (mencegah permintaan ke alamat sembarang). */
function pictureUrl(raw: string | undefined) {
  try {
    const url = new URL(raw ?? "");
    if (url.protocol !== "https:" || !url.hostname.endsWith(".googleusercontent.com")) return null;
    // Google memberi 96px secara bawaan; minta ukuran yang lebih tajam
    url.pathname = url.pathname.replace(/=s\d+-c$/, "=s256-c");
    return url;
  } catch {
    return null;
  }
}

/**
 * Menyalin foto profil Google sebagai foto awal. Foto yang sudah ada tidak ditimpa.
 * Kegagalan tidak boleh menggagalkan login, jadi hanya mengembalikan false.
 */
export async function importGoogleAvatar(userId: string, picture: string | undefined, fetcher: typeof fetch = fetch) {
  const url = pictureUrl(picture);
  if (!url) return false;

  const emptyAvatar = and(eq(profiles.id, userId), isNull(profiles.avatar_url));
  try {
    const [profile] = await db().select({ id: profiles.id }).from(profiles).where(emptyAvatar).limit(1);
    if (!profile) return false;

    const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(8_000) });
    if (!response.ok || Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) return false;
    const raw = Buffer.from(await response.arrayBuffer());
    if (raw.byteLength > MAX_BYTES) return false;

    // Diolah ulang seperti unggahan biasa: bukan gambar akan ditolak, metadata dibuang
    const image = await sharp(raw, { limitInputPixels: 25_000_000 })
      .resize(256, 256, { fit: "cover" })
      .jpeg({ quality: 85 })
      .toBuffer();
    const stored = await saveFile("avatars", userId, "jpg", image);

    const [result] = await db()
      .update(profiles)
      .set({ avatar_url: `/api/files/avatars/${stored}` })
      .where(emptyAvatar);
    if (result.affectedRows === 0) {
      await removeFile("avatars", stored);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Gagal mengambil foto Google:", error instanceof Error ? error.message : error);
    return false;
  }
}
