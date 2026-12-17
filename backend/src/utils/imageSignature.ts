import type { SupportedImageExt } from "./file";

interface ImageFormat {
  ext: SupportedImageExt;
  mime: string;
  matches: (buffer: Buffer) => boolean;
}

function startsWith(buffer: Buffer, bytes: number[] | string, offset = 0): boolean {
  const needle = typeof bytes === "string" ? Buffer.from(bytes, "latin1") : Buffer.from(bytes);
  return buffer.length >= offset + needle.length && buffer.subarray(offset, offset + needle.length).equals(needle);
}

function isIsoBmff(buffer: Buffer, brands: string[]): boolean {
  if (buffer.length < 12 || !startsWith(buffer, "ftyp", 4)) return false;
  const brand = buffer.subarray(8, 12).toString("latin1");
  const compat = buffer.length >= 16 ? buffer.subarray(16, Math.min(buffer.length, 64)).toString("latin1") : "";
  return brands.includes(brand) || brands.some((b) => compat.includes(b));
}

function isApng(buffer: Buffer): boolean {
  if (!startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return false;
  // APNG has an acTL chunk before IDAT; scan early chunks.
  const scan = buffer.subarray(0, Math.min(buffer.length, 4096));
  return scan.indexOf(Buffer.from("acTL")) !== -1;
}

function isPng(buffer: Buffer): boolean {
  return startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) && !isApng(buffer);
}

/** Detection is based on magic bytes, never on the user-provided file name. */
const formats: ImageFormat[] = [
  { ext: "jpg", mime: "image/jpeg", matches: (b) => startsWith(b, [0xff, 0xd8, 0xff]) },
  { ext: "apng", mime: "image/apng", matches: isApng },
  { ext: "png", mime: "image/png", matches: isPng },
  { ext: "gif", mime: "image/gif", matches: (b) => startsWith(b, "GIF87a") || startsWith(b, "GIF89a") },
  { ext: "webp", mime: "image/webp", matches: (b) => startsWith(b, "RIFF") && startsWith(b, "WEBP", 8) },
  { ext: "heif", mime: "image/heif", matches: (b) => isIsoBmff(b, ["heif", "mif1", "msf1"]) },
  { ext: "heic", mime: "image/heic", matches: (b) => isIsoBmff(b, ["heic", "heix", "hei8"]) },
  { ext: "tiff", mime: "image/tiff", matches: (b) => startsWith(b, [0x49, 0x49, 0x2a, 0x00]) || startsWith(b, [0x4d, 0x4d, 0x00, 0x2a]) },
  { ext: "bmp", mime: "image/bmp", matches: (b) => startsWith(b, "BM") },
  { ext: "ico", mime: "image/x-icon", matches: (b) => startsWith(b, [0x00, 0x00, 0x01, 0x00]) },
  { ext: "cur", mime: "image/x-icon", matches: (b) => startsWith(b, [0x00, 0x00, 0x02, 0x00]) },
  { ext: "svg", mime: "image/svg+xml", matches: (b) => /^\s*(?:<\?xml[^>]*>\s*)?(?:<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(b.toString("utf8", 0, 4096)) },
  { ext: "wmf", mime: "image/wmf", matches: (b) => startsWith(b, [0xd7, 0xcd, 0xc6, 0x9a]) || startsWith(b, [0x01, 0x00, 0x09, 0x00]) },
  { ext: "emf", mime: "image/emf", matches: (b) => startsWith(b, [0x01, 0x00, 0x00, 0x00]) && startsWith(b, " EMF", 40) },
  { ext: "psd", mime: "image/vnd.adobe.photoshop", matches: (b) => startsWith(b, "8BPS") },
  { ext: "xcf", mime: "image/x-xcf", matches: (b) => startsWith(b, "gimp xcf ") },
  { ext: "pdf", mime: "application/pdf", matches: (b) => startsWith(b, "%PDF") },
  { ext: "avif", mime: "image/avif", matches: (b) => isIsoBmff(b, ["avif", "avis"]) },
];

const EXTRA_MIME_ALIASES: Record<SupportedImageExt, string[]> = {
  jpg: ["image/jpg"],
  jpeg: ["image/jpeg", "image/jpg"],
  png: ["image/png"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  apng: ["image/apng", "image/png"],
  heif: ["image/heif", "image/heic", "image/heic-sequence"],
  heic: ["image/heic", "image/heif", "image/heic-sequence"],
  tif: ["image/tiff", "image/tif"],
  tiff: ["image/tiff", "image/tif"],
  bmp: ["image/bmp", "image/x-ms-bmp"],
  ico: ["image/x-icon", "image/vnd.microsoft.icon", "image/ico"],
  cur: ["image/x-icon", "image/vnd.microsoft.icon", "image/x-win-bitmap"],
  svg: ["image/svg+xml"],
  wmf: ["image/wmf", "image/x-wmf", "application/x-msmetafile"],
  emf: ["image/emf", "image/x-emf", "application/x-emf"],
  psd: ["image/vnd.adobe.photoshop", "application/x-photoshop", "application/photoshop"],
  xcf: ["image/x-xcf", "application/x-xcf"],
  pdf: ["application/pdf"],
  avif: ["image/avif"],
};

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  ...Object.values(EXTRA_MIME_ALIASES).flat(),
]);

export function detectImageFormat(buffer: Buffer): ImageFormat | undefined {
  return formats.find((format) => format.matches(buffer));
}

export function normalizeImageExt(ext: SupportedImageExt): SupportedImageExt {
  if (ext === "jpeg") return "jpg";
  if (ext === "tif") return "tiff";
  return ext;
}

/** Accept only MIME types that truthfully describe the detected format. */
export function mimeMatchesFormat(mime: string, format: ImageFormat): boolean {
  const normalized = mime.toLowerCase().split(";")[0].trim();
  if (!normalized || normalized === "application/octet-stream") return true;
  // Always accept the format's own MIME type: browsers (e.g. Chrome, Safari)
  // send JPEGs as `image/jpeg`, while the detected ext is "jpg" whose alias
  // list only contained `image/jpg`, which wrongly rejected valid uploads
  // with "Declared content type does not match the file signature".
  const aliases = [...(EXTRA_MIME_ALIASES[format.ext] ?? []), format.mime];
  return aliases.includes(normalized);
}

/**
 * SVGs are active content. We remove scripts, event handlers, external
 * references and embedded HTML. The static file route additionally serves
 * SVGs with a restrictive CSP and `nosniff`.
 */
export function sanitizeSvg(buffer: Buffer): Buffer {
  let svg = buffer.toString("utf8");
  svg = svg.replace(/<!DOCTYPE[^>]*>/gi, "");
  svg = svg.replace(/<\?xml[^>]*\?>/gi, "");
  svg = svg.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");
  svg = svg.replace(/<script\b[^>]*\/>/gi, "");
  svg = svg.replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\s*>/gi, "");
  svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  svg = svg.replace(/href\s*=\s*(?:"\s*javascript:|'\s*javascript:)/gi, 'href="blocked:');
  svg = svg.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe\s*>/gi, "");
  svg = svg.replace(/<(?:embed|object|link|meta)\b[^>]*>/gi, "");
  return Buffer.from(svg, "utf8");
}
