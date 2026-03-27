import { NextRequest, NextResponse } from "next/server";
import { toggleStar, isStarred, getVideo } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return NextResponse.json({ starred: isStarred(id) });
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!getVideo(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const starred = toggleStar(id);
  return NextResponse.json({ starred });
}
