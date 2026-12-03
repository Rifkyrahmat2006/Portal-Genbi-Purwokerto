export type DetectedBinaryFileType = "jpeg" | "png" | "webp" | "pdf";

export const MAX_IMAGE_UPLOAD_BYTES = 1 * 1024 * 1024; // 1 MB
export const MAX_PDF_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const ALLOWED_PDF_MIME_TYPES = new Set(["application/pdf"]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
export const ALLOWED_PDF_EXTENSIONS = new Set(["pdf"]);

const BLOCKED_TEXT_MIME_PREFIXES = [
  "image/svg",
  "text/html",
  "application/xhtml",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
  "text/xml",
  "application/xml",
];

const BLOCKED_EXTENSIONS = new Set([
  "svg",
  "svgz",
  "html",
  "htm",
  "xhtml",
  "js",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "tsx",
  "xml",
  "php",
  "exe",
  "sh",
  "bat",
]);

export function getFileExtension(filename: string): string {
  const parts = filename.trim().split(".");
  if (parts.length < 2) return "";
  return (parts.pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isBlockedMimeOrExtension(
  mimeType: string,
  filename: string
): boolean {
  const normalizedMime = mimeType.trim().toLowerCase();
  const ext = getFileExtension(filename);

  if (BLOCKED_EXTENSIONS.has(ext)) {
    return true;
  }

  return BLOCKED_TEXT_MIME_PREFIXES.some((prefix) =>
    normalizedMime.startsWith(prefix)
  );
}

/**
 * Mendeteksi tanda-tanda payload teks aktif (SVG, HTML, XML, atau Script) di awal buffer.
 */
export function looksLikeMarkupOrScript(buffer: Buffer): boolean {
  const head = buffer
    .subarray(0, Math.min(buffer.length, 512))
    .toString("utf8")
    .trimStart()
    .toLowerCase();

  return (
    head.startsWith("<svg") ||
    head.startsWith("<!doctype html") ||
    head.startsWith("<html") ||
    head.startsWith("<script") ||
    head.startsWith("<?xml")
  );
}

/**
 * Memeriksa Magic Bytes biner untuk memastikan keaslian tipe file
 * (JPEG, PNG, WEBP, atau PDF).
 */
export function detectBinaryFileType(
  buffer: Buffer
): DetectedBinaryFileType | null {
  if (buffer.length < 8) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  // PDF: opsional UTF-8 BOM / spasi awal diikuti "%PDF-"
  let offset = 0;
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    offset = 3;
  }
  while (
    offset < Math.min(buffer.length, 32) &&
    (buffer[offset] === 0x20 ||
      buffer[offset] === 0x09 ||
      buffer[offset] === 0x0a ||
      buffer[offset] === 0x0d)
  ) {
    offset++;
  }
  if (
    buffer.length >= offset + 5 &&
    buffer.subarray(offset, offset + 5).toString("ascii") === "%PDF-"
  ) {
    return "pdf";
  }

  return null;
}

export function doesExtensionMatchBinaryType(
  ext: string,
  binaryType: DetectedBinaryFileType
): boolean {
  if (!ext) return false;
  if (binaryType === "jpeg") return ext === "jpg" || ext === "jpeg";
  if (binaryType === "png") return ext === "png";
  if (binaryType === "webp") return ext === "webp";
  if (binaryType === "pdf") return ext === "pdf";
  return false;
}

export function doesMimeMatchBinaryType(
  mimeType: string,
  binaryType: DetectedBinaryFileType
): boolean {
  const normalized = mimeType.trim().toLowerCase();
  if (binaryType === "jpeg") {
    return normalized === "image/jpeg" || normalized === "image/jpg";
  }
  if (binaryType === "png") return normalized === "image/png";
  if (binaryType === "webp") return normalized === "image/webp";
  if (binaryType === "pdf") return normalized === "application/pdf";
  return false;
}

const DANGEROUS_PDF_PATTERNS: RegExp[] = [
  /\/JavaScript(?![A-Za-z0-9])/i,
  /\/JS(?=[\s<\[(\/]|$)/,
  /\/OpenAction(?![A-Za-z0-9])/i,
  /\/Launch(?![A-Za-z0-9])/i,
  /\/SubmitForm(?![A-Za-z0-9])/i,
  /\/ImportData(?![A-Za-z0-9])/i,
  /\/RichMedia(?![A-Za-z0-9])/i,
];

function decodePdfHexEscapes(text: string): string {
  return text.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16))
  );
}

/**
 * Memindai file PDF dari tag skrip atau aksi otomatis berbahaya
 * seperti /JavaScript, /JS, dan /OpenAction (termasuk variasi hex escape #XX).
 */
export function hasDangerousPdfScriptTags(buffer: Buffer): boolean {
  const rawText = buffer.toString("latin1");
  const decodedText = decodePdfHexEscapes(rawText);

  return DANGEROUS_PDF_PATTERNS.some(
    (pattern) => pattern.test(rawText) || pattern.test(decodedText)
  );
}

