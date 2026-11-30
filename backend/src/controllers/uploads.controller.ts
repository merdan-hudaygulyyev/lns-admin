import { promises as fs } from "fs";
import path from "path";
import { Request, Response } from "express";
import { env } from "../config/env";
import { supabaseStorage } from "../config/supabase";
import type { DownloadFileParams } from "../schemas/uploads.schema";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";

export const download = asyncHandler(async (req: Request, res: Response) => {
  const { filename } = req.params as DownloadFileParams;
  if (path.basename(filename) !== filename) throw AppError.notFound("File not found");

  const client = supabaseStorage();
  if (client) {
    const { data, error } = await client.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .download(filename);
    if (!error && data) {
      const bytes = Buffer.from(await data.arrayBuffer());
      res.setHeader("Content-Type", data.type || "application/octet-stream");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(bytes);
      return;
    }
  }

  // Fallback for local uploads and existing rows created before Supabase mode.
  const filePath = path.join(env.uploadAbsoluteDir, filename);
  try {
    await fs.access(filePath);
  } catch {
    throw AppError.notFound("File not found");
  }

  res.download(filePath, filename);
});
