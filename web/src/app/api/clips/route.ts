import { NextRequest, NextResponse } from "next/server";
import { listAllDates, listClips, listDates, listLatestClips } from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const camera = searchParams.get("camera");
  const date = searchParams.get("date");

  if (searchParams.get("latest")) {
    return NextResponse.json({ clips: listLatestClips() });
  }
  if (searchParams.get("dates") && !camera) {
    return NextResponse.json({ dates: listAllDates() });
  }
  if (!camera) {
    return NextResponse.json({ error: "camera is required" }, { status: 400 });
  }
  if (!date) {
    return NextResponse.json({ dates: listDates(camera) });
  }
  return NextResponse.json({ clips: listClips(camera, date) });
}
