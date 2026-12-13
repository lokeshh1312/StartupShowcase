export const MAX_DOCUMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_SUPPORTING_DOCS = 5;
export const MAX_USER_DOCUMENTS = 30;

export type DocumentKind =
  | "pitch_deck"
  | "financial_projection"
  | "supporting";

export interface SupportingDocItem {
  path: string;
  name: string;
  size: number;
}

const ALLOWED_EXTENSIONS_BY_KIND: Record<DocumentKind, readonly string[]> = {
  pitch_deck: ["pdf", "ppt", "pptx"],
  financial_projection: ["pdf", "xls", "xlsx"],
  supporting: [
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "png",
    "jpg",
    "jpeg",
  ],
};

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

const BLOCKED_EXTENSIONS = new Set([
  "docm",
  "xlsm",
  "pptm",
  "dotm",
  "xltm",
  "potm",
  "svg",
  "html",
  "htm",
  "js",
  "mjs",
  "ts",
  "sh",
  "bat",
  "cmd",
  "ps1",
  "exe",
  "dll",
  "msi",
  "zip",
  "rar",
  "7z",
  "tar",
  "gz",
  "php",
  "py",
]);

export interface DocumentValidationResult {
  valid: boolean;
  error?: string;
  ext?: string;
  mime?: string;
}

/**
 * Sanitize a user-supplied filename for safe display/storage (max 120 chars).
 */
export function sanitizeDocumentName(rawName?: string | null): string {
  if (!rawName || typeof rawName !== "string") return "document";
  const base = rawName.split(/[/\\]/).pop() ?? "";
  const cleaned = base.replace(/[\x00-\x1f\x7f]/g, "").trim();
  if (!cleaned) return "document";
  return cleaned.slice(0, 120);
}

/**
 * Format byte size cleanly for UI display.
 */
export function formatDocumentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function extractExtension(fileName: string): string {
  const sanitized = sanitizeDocumentName(fileName);
  const idx = sanitized.lastIndexOf(".");
  if (idx <= 0 || idx === sanitized.length - 1) return "";
  return sanitized.slice(idx + 1).toLowerCase();
}

function hasPdfMagic(buf: Uint8Array): boolean {
  // %PDF-
  return (
    buf.length >= 5 &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  );
}

function hasZipMagic(buf: Uint8Array): boolean {
  // PK\x03\x04 (OOXML: docx, xlsx, pptx)
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04
  );
}

function hasOle2Magic(buf: Uint8Array): boolean {
  // D0 CF 11 E0 A1 B1 1A E1 (legacy doc, xls, ppt)
  return (
    buf.length >= 8 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0 &&
    buf[4] === 0xa1 &&
    buf[5] === 0xb1 &&
    buf[6] === 0x1a &&
    buf[7] === 0xe1
  );
}

function hasPngMagic(buf: Uint8Array): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function hasJpegMagic(buf: Uint8Array): boolean {
  return (
    buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  );
}

/**
 * Validate a document buffer against size, extension allowlist for `kind`,
 * dangerous format blocklist, and real magic-byte file signatures.
 */
export function validateDocumentBuffer(
  kind: DocumentKind,
  fileName: string,
  buffer: Uint8Array,
  declaredMime?: string
): DocumentValidationResult {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "The selected file is empty." };
  }

  if (buffer.length > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds the 5 MB limit (received ${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`,
    };
  }

  const ext = extractExtension(fileName);
  if (!ext || BLOCKED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: "This file type is not permitted. Macro-enabled files, scripts, archives, and HTML/SVG are blocked.",
    };
  }

  const allowed = ALLOWED_EXTENSIONS_BY_KIND[kind];
  if (!allowed.includes(ext)) {
    return {
      valid: false,
      error: `Invalid file type ".${ext}". Allowed formats: ${allowed.map((e) => e.toUpperCase()).join(", ")}.`,
    };
  }

  // Reject text-based active content (SVG, HTML, scripts) even if renamed
  const headerSlice = Buffer.from(buffer.slice(0, 512))
    .toString("utf-8")
    .toLowerCase();
  if (
    headerSlice.includes("<svg") ||
    headerSlice.includes("<html") ||
    headerSlice.includes("<!doctype html") ||
    headerSlice.includes("<script") ||
    declaredMime?.toLowerCase().includes("svg") ||
    declaredMime?.toLowerCase().includes("html")
  ) {
    return {
      valid: false,
      error: "SVG, HTML, and script files are not permitted.",
    };
  }

  // Verify magic bytes match the claimed extension
  let signatureMatches = false;
  if (ext === "pdf") {
    signatureMatches = hasPdfMagic(buffer);
  } else if (ext === "docx" || ext === "xlsx" || ext === "pptx") {
    signatureMatches = hasZipMagic(buffer);
  } else if (ext === "doc" || ext === "xls" || ext === "ppt") {
    signatureMatches = hasOle2Magic(buffer);
  } else if (ext === "png") {
    signatureMatches = hasPngMagic(buffer);
  } else if (ext === "jpg" || ext === "jpeg") {
    signatureMatches = hasJpegMagic(buffer);
  }

  if (!signatureMatches) {
    return {
      valid: false,
      error: `File content does not match the .${ext.toUpperCase()} format.`,
    };
  }

  const mime = MIME_BY_EXTENSION[ext];
  if (!mime) {
    return { valid: false, error: "Unsupported document MIME type." };
  }

  return {
    valid: true,
    ext: ext === "jpeg" ? "jpg" : ext,
    mime,
  };
}
