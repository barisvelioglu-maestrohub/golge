import { NextRequest, NextResponse } from "next/server";
import { getStorageProvider } from "@/lib/storage";
import { getVideo, deleteVideo } from "@/lib/db";
import { existsSync, statSync, createReadStream } from "fs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const video = getVideo(id);
  if (!video) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }

  const storage = getStorageProvider();
  const exists = await storage.exists(video.id);
  if (!exists) {
    return NextResponse.json({ error: "Video file not found" }, { status: 404 });
  }

  // Find actual file path for range support
  const extensions = [".webm", ".mp4", ".mkv"];
  const path = await import("path");
  const uploadsDir = path.join(process.cwd(), "uploads");
  let filePath = "";
  for (const ext of extensions) {
    const p = path.join(uploadsDir, `${video.id}${ext}`);
    if (existsSync(p)) {
      filePath = p;
      break;
    }
  }

  if (!filePath) {
    return NextResponse.json({ error: "Video file not found" }, { status: 404 });
  }

  const stat = statSync(filePath);
  const fileSize = stat.size;
  const range = request.headers.get("range");

  if (range && fileSize > 0) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = Math.min(parseInt(parts[0], 10) || 0, fileSize - 1);
    const end = parts[1] ? Math.min(parseInt(parts[1], 10), fileSize - 1) : fileSize - 1;
    const chunkSize = end - start + 1;

    const { Readable } = await import("stream");
    const nodeStream = createReadStream(filePath, { start, end });
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

    return new Response(webStream, {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(chunkSize),
        "Content-Type": video.mime_type,
      },
    });
  }

  const { Readable } = await import("stream");
  const nodeStream = createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

  return new Response(webStream, {
    headers: {
      "Content-Length": String(fileSize),
      "Content-Type": video.mime_type,
      "Accept-Ranges": "bytes",
    },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { updateVideo } = await import("@/lib/db");
  const body = await request.json();
  const video = updateVideo(id, { title: body.title, duration: body.duration, description: body.description });
  if (!video) return NextResponse.json({ error: "Video not found" }, { status: 404 });
  return NextResponse.json(video);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const video = getVideo(id);
  if (!video) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }

  const storage = getStorageProvider();
  await storage.delete(video.id);
  deleteVideo(video.id);

  return NextResponse.json({ success: true });
}
