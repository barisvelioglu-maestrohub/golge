import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { getStorageProvider } from "@/lib/storage";
import { createVideo, listVideos } from "@/lib/db";

export async function GET() {
  const videos = listVideos();
  const storage = getStorageProvider();
  const videosWithUrls = videos.map((v) => ({
    ...v,
    url: storage.getUrl(v.id),
  }));
  return NextResponse.json(videosWithUrls);
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const rawTitle = formData.get("title") as string;
  const title = rawTitle && rawTitle !== "Untitled Recording"
    ? rawTitle
    : `Recording — ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  const id = nanoid(10);
  const buffer = Buffer.from(await file.arrayBuffer());
  const storage = getStorageProvider();

  const filename = await storage.save(id, buffer, file.type);

  const video = createVideo({
    id,
    title,
    description: null,
    filename,
    mime_type: file.type,
    size: buffer.length,
    duration: formData.get("duration") ? parseFloat(formData.get("duration") as string) : null,
  });

  return NextResponse.json({
    ...video,
    url: storage.getUrl(video.id),
  }, { status: 201 });
}
