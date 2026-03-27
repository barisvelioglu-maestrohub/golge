import { IStorageProvider } from "./types";
import fs from "fs/promises";
import { createReadStream, existsSync } from "fs";
import path from "path";
import { Readable } from "stream";

const UPLOADS_DIR = path.join(process.cwd(), "uploads");

function getExtension(mimeType: string): string {
  const map: Record<string, string> = {
    "video/webm": ".webm",
    "video/mp4": ".mp4",
    "video/x-matroska": ".mkv",
  };
  return map[mimeType] || ".webm";
}

export class LocalStorageProvider implements IStorageProvider {
  private dir: string;

  constructor(dir: string = UPLOADS_DIR) {
    this.dir = dir;
  }

  private async ensureDir() {
    await fs.mkdir(this.dir, { recursive: true });
  }

  private filePath(id: string, ext: string = ""): string {
    return path.join(this.dir, `${id}${ext}`);
  }

  async save(id: string, data: Buffer, mimeType: string): Promise<string> {
    await this.ensureDir();
    const ext = getExtension(mimeType);
    const filePath = this.filePath(id, ext);
    await fs.writeFile(filePath, data);
    return filePath;
  }

  async getStream(id: string): Promise<ReadableStream<Uint8Array>> {
    const files = await this.findFile(id);
    if (!files) throw new Error(`File not found: ${id}`);
    const nodeStream = createReadStream(files);
    return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
  }

  async delete(id: string): Promise<void> {
    const file = await this.findFile(id);
    if (file) await fs.unlink(file);
  }

  getUrl(id: string): string {
    return `/api/videos/${id}`;
  }

  async exists(id: string): Promise<boolean> {
    return (await this.findFile(id)) !== null;
  }

  private async findFile(id: string): Promise<string | null> {
    const extensions = [".webm", ".mp4", ".mkv"];
    for (const ext of extensions) {
      const p = this.filePath(id, ext);
      if (existsSync(p)) return p;
    }
    return null;
  }
}
