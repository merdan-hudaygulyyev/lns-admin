import { removeImage, saveImage, type SupportedImageExt } from "../utils/file";
import { detectImageFormat } from "../utils/imageSignature";

/** Stores an already-validated upload in Supabase Storage or local uploads. */
export async function storeMemberImage(file: Express.Multer.File): Promise<string> {
  const format = detectImageFormat(file.buffer);
  if (!format) {
    throw new Error("Image signature was not validated before storage");
  }
  return saveImage(file.buffer, format.ext as SupportedImageExt);
}

export async function deleteMemberImage(publicPath: string | undefined): Promise<void> {
  await removeImage(publicPath);
}

/**
 * Stored values are either local paths such as `/uploads/uuid.png` or full
 * Supabase public URLs. Both are already safe to return to the frontend.
 */
export function imageUrl(publicPath: string): string {
  if (publicPath.startsWith("/") || /^https?:\/\//i.test(publicPath)) {
    return publicPath;
  }
  return `/${publicPath.split("/").pop()}`;
}
