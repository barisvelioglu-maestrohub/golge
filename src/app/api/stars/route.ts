import { NextResponse } from "next/server";
import { getStarredVideoIds } from "@/lib/db";

export async function GET() {
  const ids = getStarredVideoIds();
  return NextResponse.json(ids);
}
