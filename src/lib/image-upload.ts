import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type ProofBucket =
  | "avatars"
  | "attendance-proofs"
  | "medsos-proofs"
  | "certificates"
  | "busyness-proofs";

const MAX_WIDTH_OR_HEIGHT = 1280;
const MAX_SIZE_MB = 0.4; // 400 KB
const MAX_PDF_BYTES = 2 * 1024 * 1024; // 2 MB

function sanitizeFilename(filename: string): string {
  const parts = filename.split(".");
  const ext = parts.length > 1 ? parts.pop()?.toLowerCase() ?? "jpg" : "jpg";
  const baseName = parts
    .join(".")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return `${baseName || "bukti"}.${ext.replace(/[^a-z0-9]/g, "") || "jpg"}`;
}

export function isPdfPath(pathOrUrl: string | null | undefined): boolean {
  if (!pathOrUrl) return false;
  const clean = pathOrUrl.split("?")[0]?.toLowerCase() ?? "";
  return clean.endsWith(".pdf");
}

/**
 * Mengompres file gambar menggunakan browser-image-compression
 * (maks. dimensi 1280px dan maks. ukuran 400KB).
 */
export async function compressImageFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar (JPG, PNG, atau WEBP).");
  }

  const compressed = await imageCompression(file, {
    maxSizeMB: MAX_SIZE_MB,
    maxWidthOrHeight: MAX_WIDTH_OR_HEIGHT,
    useWebWorker: true,
    initialQuality: 0.82,
  });

  return new File([compressed], sanitizeFilename(file.name), {
    type: compressed.type || file.type || "image/jpeg",
  });
}

/**
 * Membuat path penyimpanan sesuai policy RLS Supabase Storage:
 * `{user_id}/{timestamp}-{filename}`
 */
export function buildUserStoragePath(userId: string, filename: string): string {
  const safeName = sanitizeFilename(filename);
  return `${userId}/${Date.now()}-${safeName}`;
}

/**
 * Mengompres dan mengunggah gambar bukti ke Supabase Storage.
 */
export async function uploadCompressedProofImage(
  supabase: SupabaseClient<Database>,
  options: {
    bucket: ProofBucket;
    userId: string;
    file: File;
  }
): Promise<{ path: string; compressedSizeBytes: number }> {
  const compressedFile = await compressImageFile(options.file);
  const path = buildUserStoragePath(options.userId, compressedFile.name);

  const { error } = await supabase.storage
    .from(options.bucket)
    .upload(path, compressedFile, {
      cacheControl: "3600",
      upsert: false,
      contentType: compressedFile.type,
    });

  if (error) {
    throw new Error(`Gagal mengunggah foto bukti: ${error.message}`);
  }

  return {
    path,
    compressedSizeBytes: compressedFile.size,
  };
}

/**
 * Mengunggah bukti gambar (dikompres <= 400KB) atau dokumen PDF (maks. 2MB)
 * sesuai policy RLS `{user_id}/{timestamp}-{filename}`.
 */
export async function uploadProofFile(
  supabase: SupabaseClient<Database>,
  options: {
    bucket: ProofBucket;
    userId: string;
    file: File;
    allowPdf?: boolean;
  }
): Promise<{ path: string; sizeBytes: number; isPdf: boolean }> {
  const isPdf =
    options.file.type === "application/pdf" ||
    options.file.name.toLowerCase().endsWith(".pdf");

  if (isPdf) {
    if (!options.allowPdf) {
      throw new Error("File harus berupa gambar (JPG, PNG, atau WEBP).");
    }
    if (options.file.size > MAX_PDF_BYTES) {
      throw new Error("Ukuran file PDF maksimal 2 MB.");
    }

    const path = buildUserStoragePath(options.userId, options.file.name);
    const { error } = await supabase.storage
      .from(options.bucket)
      .upload(path, options.file, {
        cacheControl: "3600",
        upsert: false,
        contentType: "application/pdf",
      });

    if (error) {
      throw new Error(`Gagal mengunggah file PDF: ${error.message}`);
    }

    return {
      path,
      sizeBytes: options.file.size,
      isPdf: true,
    };
  }

  const result = await uploadCompressedProofImage(supabase, {
    bucket: options.bucket,
    userId: options.userId,
    file: options.file,
  });

  return {
    path: result.path,
    sizeBytes: result.compressedSizeBytes,
    isPdf: false,
  };
}

/**
 * Membuat signed URL sementara (1 jam) untuk bucket privat Supabase Storage.
 */
export async function getSignedProofUrl(
  supabase: SupabaseClient<Database>,
  bucket: ProofBucket,
  pathOrUrl: string
): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(pathOrUrl, 3600);

  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}

