import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ProofBucket } from "@/lib/image-upload";
import { proofStoragePathSchema } from "@/lib/validation-schemas";
import { SafeAppError } from "@/lib/security-helpers";

export const BUCKETS = [
  "avatars",
  "attendance-proofs",
  "medsos-proofs",
  "certificates",
  "busyness-proofs",
] as const satisfies readonly ProofBucket[];

export const isBucket = (value: string): value is ProofBucket => (BUCKETS as readonly string[]).includes(value);

function uploadRoot() {
  const dir = process.env.UPLOAD_DIR;
  if (!dir || !path.isAbsolute(dir)) {
    throw new Error("UPLOAD_DIR harus diisi dengan path absolut di luar folder aplikasi.");
  }
  return dir;
}

/** Path fisik untuk `{userId}/{namaFile}`; menolak apa pun di luar pola itu. */
function resolveStoredPath(bucket: ProofBucket, storedPath: string) {
  const parsed = proofStoragePathSchema.safeParse(storedPath);
  if (!isBucket(bucket) || !parsed.success) throw new SafeAppError("Path file tidak valid.");
  const [userId, fileName] = parsed.data.split("/");
  return path.join(/* turbopackIgnore: true */ uploadRoot(), bucket, userId, fileName);
}

export async function saveFile(bucket: ProofBucket, userId: string, ext: string, data: Buffer) {
  const storedPath = `${userId}/${randomUUID()}.${ext}`;
  const target = resolveStoredPath(bucket, storedPath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, data, { flag: "wx" });
  return storedPath;
}

export async function readStoredFile(bucket: ProofBucket, storedPath: string): Promise<Buffer | null> {
  try {
    return await readFile(resolveStoredPath(bucket, storedPath));
  } catch {
    return null;
  }
}

export async function removeFile(bucket: ProofBucket, storedPath: string) {
  try {
    await unlink(resolveStoredPath(bucket, storedPath));
  } catch {
    // Berkas sudah tidak ada: tidak perlu tindakan
  }
}

/** Memastikan path bukti milik pengguna tersebut dan berkasnya benar-benar ada. */
export async function assertOwnFile(bucket: ProofBucket, userId: string, storedPath: string) {
  const invalid = new SafeAppError("Path file bukti tidak valid untuk akun Anda.");
  if (!storedPath.startsWith(`${userId}/`)) throw invalid;
  const info = await stat(resolveStoredPath(bucket, storedPath)).catch(() => null);
  if (!info?.isFile()) throw invalid;
}
