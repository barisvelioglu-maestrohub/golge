import { NextRequest, NextResponse } from "next/server";
import { getReactionCounts, addReaction, getVideo } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const counts = getReactionCounts(id);
  return NextResponse.json(counts);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!getVideo(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { emoji, timestamp } = await request.json();
  if (!emoji) return NextResponse.json({ error: "emoji required" }, { status: 400 });

  const reaction = addReaction(id, emoji, timestamp ?? null);
  return NextResponse.json(reaction, { status: 201 });
}
