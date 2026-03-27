import { NextRequest, NextResponse } from "next/server";
import { existsSync, readFileSync } from "fs";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { getVideo, updateVideo } from "@/lib/db";

const THUMBS_DIR = path.join(process.cwd(), "uploads", "thumbnails");

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const thumbPath = path.join(THUMBS_DIR, `${id}.jpg`);

  if (!existsSync(thumbPath)) {
    return NextResponse.json({ error: "Thumbnail not found" }, { status: 404 });
  }

  const data = readFileSync(thumbPath);
  return new Response(data, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const video = getVideo(id);
  if (!video) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }

  const formData = await request.formData();
  const file = formData.get("thumbnail") as File | null;
  if (!file) {
    return NextResponse.json({ error: "No thumbnail provided" }, { status: 400 });
  }

  await mkdir(THUMBS_DIR, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(THUMBS_DIR, `${id}.jpg`), buffer);

  // Also update duration if sent
  const duration = formData.get("duration");
  updateVideo(id, {
    ...(duration ? { duration: parseFloat(duration as string) } : {}),
  });

  // Mark thumbnail as available using raw SQL since updateVideo doesn't support has_thumbnail
  const Database = (await import("better-sqlite3")).default;
  const db = new Database(path.join(process.cwd(), "golge.db"));
  db.prepare("UPDATE videos SET has_thumbnail = 1 WHERE id = ?").run(id);
  db.close();

  return NextResponse.json({ success: true });
}
