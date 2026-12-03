import crypto from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_PDF_EXTENSIONS,
  ALLOWED_PDF_MIME_TYPES,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_PDF_UPLOAD_BYTES,
  detectBinaryFileType,
  doesExtensionMatchBinaryType,
  doesMimeMatchBinaryType,
  getFileExtension,
  hasDangerousPdfScriptTags,
  isBlockedMimeOrExtension,
  looksLikeMarkupOrScript,
  type DetectedBinaryFileType,
} from "@/lib/file-security";
import { getFirstZodErrorMessage } from "@/lib/validation-schemas";

const BUCKET_ENUM = z.enum([
  "avatars",
  "attendance-proofs",
  "medsos-proofs",
  "certificates",
  "busyness-proofs",
]);

const uploadMetaSchema = z.object({
  bucket: BUCKET_ENUM,
  allowPdf: z.enum(["true", "false"]).optional().default("false"),
});

const PDF_CAPABLE_BUCKETS = new Set(["certificates", "busyness-proofs"]);

async function reencodeAndStripImageMetadata(
  inputBuffer: Buffer,
  imageType: Exclude<DetectedBinaryFileType, "pdf">
): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
  const encodeByType = async (
    pipeline: ReturnType<typeof sharp>,
    quality: number
  ): Promise<{ buffer: Buffer; mimeType: string; ext: string }> => {
    // Tanpa .withMetadata(): Sharp otomatis menghapus seluruh metadata EXIF, GPS, XMP, & IPTC.
    if (imageType === "png") {
      return {
        buffer: await pipeline.png({ compressionLevel: 8 }).toBuffer(),
        mimeType: "image/png",
        ext: "png",
      };
    }
    if (imageType === "webp") {
      return {
        buffer: await pipeline.webp({ quality }).toBuffer(),
        mimeType: "image/webp",
        ext: "webp",
      };
    }
    return {
      buffer: await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer(),
      mimeType: "image/jpeg",
      ext: "jpg",
    };
  };

  let output = await encodeByType(
    sharp(inputBuffer, { limitInputPixels: 25_000_000 }).rotate(),
    84
  );

  if (output.buffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    output = await encodeByType(
      sharp(inputBuffer, { limitInputPixels: 25_000_000 })
        .rotate()
        .resize({
          width: 1280,
          height: 1280,
          fit: "inside",
          withoutEnlargement: true,
        }),
      74
    );
  }

  return output;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi login tidak ditemukan. Silakan masuk kembali." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, status")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.status !== "active") {
      return NextResponse.json(
        {
          error:
            "Hanya anggota berstatus aktif yang diizinkan mengunggah berkas.",
        },
        { status: 403 }
      );
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { error: "Format unggahan harus berupa multipart/form-data." },
        { status: 400 }
      );
    }

    const metaParsed = uploadMetaSchema.safeParse({
      bucket: formData.get("bucket"),
      allowPdf:
        typeof formData.get("allowPdf") === "string"
          ? formData.get("allowPdf")
          : "false",
    });

    if (!metaParsed.success) {
      return NextResponse.json(
        {
          error: getFirstZodErrorMessage(
            metaParsed.error,
            "Tujuan bucket atau parameter unggahan tidak valid."
          ),
        },
        { status: 400 }
      );
    }

    const { bucket, allowPdf } = metaParsed.data;
    const isPdfRequested = allowPdf === "true";

    const rawFile = formData.get("file");
    if (!(rawFile instanceof File) || rawFile.size <= 0) {
      return NextResponse.json(
        { error: "Berkas tidak ditemukan atau kosong." },
        { status: 400 }
      );
    }

    const declaredMime = rawFile.type.trim().toLowerCase();
    const ext = getFileExtension(rawFile.name);

    // 1. Tolak SVG, HTML, JS, XML, dan ekstensi/MIME non-whitelist sejak awal
    if (isBlockedMimeOrExtension(declaredMime, rawFile.name)) {
      return NextResponse.json(
        {
          error:
            "Tipe berkas tidak diizinkan. Format SVG, HTML, XML, atau skrip ditolak demi keamanan.",
        },
        { status: 400 }
      );
    }

    const isAllowedImage =
      ALLOWED_IMAGE_MIME_TYPES.has(declaredMime) &&
      ALLOWED_IMAGE_EXTENSIONS.has(ext);
    const isAllowedPdf =
      ALLOWED_PDF_MIME_TYPES.has(declaredMime) &&
      ALLOWED_PDF_EXTENSIONS.has(ext);

    if (!isAllowedImage && !isAllowedPdf) {
      return NextResponse.json(
        {
          error:
            "Format berkas tidak valid. Hanya gambar JPEG/PNG/WEBP atau dokumen PDF yang diizinkan.",
        },
        { status: 400 }
      );
    }

    if (
      isAllowedPdf &&
      (!isPdfRequested || !PDF_CAPABLE_BUCKETS.has(bucket))
    ) {
      return NextResponse.json(
        {
          error:
            "Dokumen PDF hanya diizinkan pada unggahan sertifikat prestasi atau bukti kesibukan.",
        },
        { status: 400 }
      );
    }

    // 2. Cek batas ukuran awal (Gambar maks 1MB, PDF maks 2MB)
    const maxBytes = isAllowedPdf
      ? MAX_PDF_UPLOAD_BYTES
      : MAX_IMAGE_UPLOAD_BYTES;
    if (rawFile.size > maxBytes) {
      return NextResponse.json(
        {
          error: isAllowedPdf
            ? "Ukuran file PDF maksimal 2 MB."
            : "Ukuran file gambar maksimal 1 MB.",
        },
        { status: 400 }
      );
    }

    const rawBuffer = Buffer.from(await rawFile.arrayBuffer());

    // 3. Tolak markup/script tersamar & validasi Magic Bytes biner
    if (looksLikeMarkupOrScript(rawBuffer)) {
      return NextResponse.json(
        {
          error:
            "Konten berkas mengandung markup atau skrip aktif yang tidak diizinkan.",
        },
        { status: 400 }
      );
    }

    const binaryType = detectBinaryFileType(rawBuffer);
    if (
      !binaryType ||
      !doesExtensionMatchBinaryType(ext, binaryType) ||
      !doesMimeMatchBinaryType(declaredMime, binaryType)
    ) {
      return NextResponse.json(
        {
          error:
            "Signature biner (Magic Bytes) berkas tidak cocok dengan ekstensi atau tipe MIME-nya.",
        },
        { status: 400 }
      );
    }

    let finalBuffer: Buffer;
    let finalMime: string;
    let finalExt: string;
    let isPdf = false;

    if (binaryType === "pdf") {
      if (!isPdfRequested || !PDF_CAPABLE_BUCKETS.has(bucket)) {
        return NextResponse.json(
          { error: "Unggahan PDF tidak diizinkan untuk kategori ini." },
          { status: 400 }
        );
      }

      if (hasDangerousPdfScriptTags(rawBuffer)) {
        return NextResponse.json(
          {
            error:
              "File PDF mengandung tag skrip atau aksi otomatis berbahaya (/JavaScript, /JS, /OpenAction) dan ditolak oleh sistem.",
          },
          { status: 400 }
        );
      }

      finalBuffer = rawBuffer;
      finalMime = "application/pdf";
      finalExt = "pdf";
      isPdf = true;
    } else {
      try {
        const processed = await reencodeAndStripImageMetadata(
          rawBuffer,
          binaryType
        );
        if (processed.buffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
          return NextResponse.json(
            { error: "Ukuran akhir gambar masih melebihi batas 1 MB." },
            { status: 400 }
          );
        }
        finalBuffer = processed.buffer;
        finalMime = processed.mimeType;
        finalExt = processed.ext;
      } catch {
        return NextResponse.json(
          {
            error:
              "Berkas gambar rusak atau gagal diproses ulang oleh server.",
          },
          { status: 400 }
        );
      }
    }

    // 4. Rename paksa ke UUID acak dalam path `{user_id}/{uuid}.{ext}`
    const storagePath = `${user.id}/${crypto.randomUUID()}.${finalExt}`;

    const { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(storagePath, finalBuffer, {
        cacheControl: "3600",
        upsert: false,
        contentType: finalMime,
      });

    if (uploadError) {
      return NextResponse.json(
        {
          error:
            "Gagal menyimpan berkas ke penyimpanan cloud. Pastikan batas ukuran bucket terpenuhi.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        path: storagePath,
        sizeBytes: finalBuffer.byteLength,
        isPdf,
        mimeType: finalMime,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat memproses unggahan berkas." },
      { status: 500 }
    );
  }
}

