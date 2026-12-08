import { NextRequest, NextResponse } from "next/server";
import { listClips, listDates } from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const camera = searchParams.get("camera");
  const date = searchParams.get("date");

  if (!camera) {
    return NextResponse.json({ error: "camera is required" }, { status: 400 });
  }
  if (!date) {
    return NextResponse.json({ dates: listDates(camera) });
  }
  return NextResponse.json({ clips: listClips(camera, date) });
}
