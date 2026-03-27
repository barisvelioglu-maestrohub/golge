import { NextRequest, NextResponse } from "next/server";
import { getComments, addComment, deleteComment, getVideo } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const comments = getComments(id);
  return NextResponse.json(comments);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!getVideo(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { author, body, timestamp } = await request.json();
  if (!body?.trim()) return NextResponse.json({ error: "body required" }, { status: 400 });

  const comment = addComment(id, author || "Anonymous", body.trim(), timestamp ?? null);
  return NextResponse.json(comment, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
) {
  const { searchParams } = new URL(request.url);
  const commentId = searchParams.get("commentId");
  if (!commentId) return NextResponse.json({ error: "commentId required" }, { status: 400 });

  deleteComment(parseInt(commentId));
  return NextResponse.json({ success: true });
}
