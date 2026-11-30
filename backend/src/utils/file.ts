import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { env } from "../config/env";
import { supabaseStorage } from "../config/supabase";

export type SupportedImageExt =
  | "jpg"
  | "png"
  | "gif"
  | "webp"
  | "avif"
  | "bmp"
  | "tiff"
  | "svg"
  | "heic"
  | "ico";

const contentTypes: Record<SupportedImageExt, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  tiff: "image/tiff",
  svg: "image/svg+xml",
  heic: "image/heic",
  ico: "image/x-icon",
};

export function publicPathToAbsolute(publicPath: string): string {
  return path.join(env.uploadAbsoluteDir, path.basename(publicPath));
}

function isRemotePath(publicPath: string): boolean {
  return /^https?:\/\//i.test(publicPath);
}

export function storageFilename(publicPath: string): string {
  if (isRemotePath(publicPath)) {
    const pathname = new URL(publicPath).pathname;
    return decodeURIComponent(pathname.split("/").pop() || "");
  }
  return path.basename(publicPath);
}

/**
 * Saves an image to Supabase Storage when configured, otherwise to the local
 * uploads directory. The returned value is what gets stored in the database.
 */
export async function saveImage(
  buffer: Buffer,
  ext: SupportedImageExt,
): Promise<string> {
  const filename = `${randomUUID()}.${ext}`;
  const client = supabaseStorage();

  if (client) {
    const bucket = client.storage.from(env.SUPABASE_STORAGE_BUCKET);
    const { error } = await bucket.upload(filename, buffer, {
      contentType: contentTypes[ext],
      upsert: false,
    });
    if (error) throw new Error(`Supabase upload failed: ${error.message}`);
    const { data } = bucket.getPublicUrl(filename);
    return data.publicUrl;
  }

  await fs.writeFile(path.join(env.uploadAbsoluteDir, filename), buffer);
  return `/uploads/${filename}`;
}

export async function removeImage(publicPath: string | null | undefined): Promise<void> {
  if (!publicPath) return;
  const client = supabaseStorage();

  if (client && isRemotePath(publicPath)) {
    const filename = storageFilename(publicPath);
    if (!filename) return;
    const { error } = await client.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .remove([filename]);
    if (error) throw new Error(`Supabase delete failed: ${error.message}`);
    return;
  }

  try {
    await fs.unlink(publicPathToAbsolute(publicPath));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
