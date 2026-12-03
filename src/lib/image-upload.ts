import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SafeAppError } from "@/lib/security-helpers";
import type { Database } from "@/types/database";

export type ProofBucket =
  | "avatars"
  | "attendance-proofs"
  | "medsos-proofs"
  | "certificates"
  | "busyness-proofs";

const MAX_WIDTH_OR_HEIGHT = 1280;
const MAX_SIZE_MB = 0.4; // 400 KB target kompresi sisi client sebelum validasi server <= 1 MB
const MAX_SERVER_IMAGE_BYTES = 1 * 1024 * 1024; // 1 MB
const MAX_PDF_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_CLIENT_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function extForImageMime(mimeType: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

export function isPdfPath(pathOrUrl: string | null | undefined): boolean {
  if (!pathOrUrl) return false;
  const clean = pathOrUrl.split("?")[0]?.toLowerCase() ?? "";
  return clean.endsWith(".pdf");
}

/**
 * Mengompres file gambar di browser menggunakan browser-image-compression
 * sebelum dikirim ke endpoint upload aman /api/upload.
 */
export async function compressImageFile(file: File): Promise<File> {
  const mime = file.type.trim().toLowerCase();
  if (!ALLOWED_CLIENT_IMAGE_TYPES.has(mime)) {
    throw new SafeAppError(
      "File harus berupa gambar JPEG, PNG, atau WEBP (format SVG/HTML tidak diizinkan)."
    );
  }

  const compressed = await imageCompression(file, {
    maxSizeMB: MAX_SIZE_MB,
    maxWidthOrHeight: MAX_WIDTH_OR_HEIGHT,
    useWebWorker: true,
    initialQuality: 0.82,
  });

  const targetMime = ALLOWED_CLIENT_IMAGE_TYPES.has(compressed.type)
    ? compressed.type
    : mime;
  const canonicalExt = extForImageMime(targetMime);

  return new File([compressed], `upload.${canonicalExt}`, {
    type: targetMime,
  });
}

async function sendToSecureUploadApi(options: {
  bucket: ProofBucket;
  file: File;
  allowPdf: boolean;
}): Promise<{ path: string; sizeBytes: number; isPdf: boolean }> {
  const formData = new FormData();
  formData.append("bucket", options.bucket);
  formData.append("allowPdf", options.allowPdf ? "true" : "false");
  formData.append("file", options.file);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const json = (await res.json().catch(() => null)) as {
    error?: string;
    path?: string;
    sizeBytes?: number;
    isPdf?: boolean;
  } | null;

  if (!res.ok || !json?.path) {
    throw new SafeAppError(
      json?.error ?? "Gagal mengunggah berkas ke server. Silakan coba lagi."
    );
  }

  return {
    path: json.path,
    sizeBytes:
      typeof json.sizeBytes === "number" ? json.sizeBytes : options.file.size,
    isPdf: Boolean(json.isPdf),
  };
}

/**
 * Mengompres gambar di client lalu mengunggah via /api/upload
 * (validasi magic bytes, strip metadata EXIF via sharp, & nama UUID).
 */
export async function uploadCompressedProofImage(
  _supabase: SupabaseClient<Database>,
  options: {
    bucket: ProofBucket;
    userId: string;
    file: File;
  }
): Promise<{ path: string; compressedSizeBytes: number }> {
  const compressedFile = await compressImageFile(options.file);
  if (compressedFile.size > MAX_SERVER_IMAGE_BYTES) {
    throw new SafeAppError("Ukuran gambar setelah kompresi maksimal 1 MB.");
  }

  const uploaded = await sendToSecureUploadApi({
    bucket: options.bucket,
    file: compressedFile,
    allowPdf: false,
  });

  return {
    path: uploaded.path,
    compressedSizeBytes: uploaded.sizeBytes,
  };
}

/**
 * Mengunggah bukti gambar (JPEG/PNG/WEBP <= 1MB) atau dokumen PDF (maks. 2MB)
 * melalui jalur upload server aman /api/upload ke path `{user_id}/{uuid}.{ext}`.
 */
export async function uploadProofFile(
  _supabase: SupabaseClient<Database>,
  options: {
    bucket: ProofBucket;
    userId: string;
    file: File;
    allowPdf?: boolean;
  }
): Promise<{ path: string; sizeBytes: number; isPdf: boolean }> {
  const normalizedMime = options.file.type.trim().toLowerCase();
  const isPdf =
    normalizedMime === "application/pdf" ||
    options.file.name.toLowerCase().endsWith(".pdf");

  if (isPdf) {
    if (!options.allowPdf) {
      throw new SafeAppError(
        "File harus berupa gambar JPEG, PNG, atau WEBP."
      );
    }
    if (normalizedMime && normalizedMime !== "application/pdf") {
      throw new SafeAppError("Format file PDF tidak valid.");
    }
    if (options.file.size > MAX_PDF_BYTES) {
      throw new SafeAppError("Ukuran file PDF maksimal 2 MB.");
    }

    const normalizedPdf = new File([options.file], "document.pdf", {
      type: "application/pdf",
    });

    return sendToSecureUploadApi({
      bucket: options.bucket,
      file: normalizedPdf,
      allowPdf: true,
    });
  }

  const result = await uploadCompressedProofImage(_supabase, {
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
