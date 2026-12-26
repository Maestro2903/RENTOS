import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { nanoid } from "nanoid";

/**
 * File storage abstraction. MVP uses local disk under ./uploads (gitignored);
 * the interface is deliberately small so a Vercel Blob / S3 driver swaps in
 * without touching call sites.
 */
export interface FileStore {
  save(
    buffer: Buffer,
    opts: { contentType: string; ext?: string },
  ): Promise<{ key: string }>;
  read(key: string): Promise<{ buffer: Buffer; contentType: string } | null>;
}

const UPLOAD_DIR = path.join(process.cwd(), "uploads");

class LocalFileStore implements FileStore {
  async save(
    buffer: Buffer,
    opts: { contentType: string; ext?: string },
  ): Promise<{ key: string }> {
    if (!existsSync(UPLOAD_DIR)) await mkdir(UPLOAD_DIR, { recursive: true });
    const ext = opts.ext ?? extFromContentType(opts.contentType);
    const key = `${nanoid()}${ext}`;
    await writeFile(path.join(UPLOAD_DIR, key), buffer);
    // sidecar for content type
    await writeFile(
      path.join(UPLOAD_DIR, `${key}.meta`),
      opts.contentType,
      "utf8",
    );
    return { key };
  }

  async read(
    key: string,
  ): Promise<{ buffer: Buffer; contentType: string } | null> {
    const safe = path.basename(key); // prevent traversal
    const filePath = path.join(UPLOAD_DIR, safe);
    if (!existsSync(filePath)) return null;
    const buffer = await readFile(filePath);
    let contentType = "application/octet-stream";
    const metaPath = path.join(UPLOAD_DIR, `${safe}.meta`);
    if (existsSync(metaPath)) contentType = await readFile(metaPath, "utf8");
    return { buffer, contentType };
  }
}

function extFromContentType(ct: string): string {
  if (ct.includes("png")) return ".png";
  if (ct.includes("jpeg") || ct.includes("jpg")) return ".jpg";
  if (ct.includes("webp")) return ".webp";
  if (ct.includes("pdf")) return ".pdf";
  return "";
}

export const fileStore: FileStore = new LocalFileStore();
