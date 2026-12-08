import { NextRequest, NextResponse } from "next/server";
import { listReports, listReportsAllCameras } from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const camera = searchParams.get("camera");
  const date = searchParams.get("date");

  if (!date) {
    return NextResponse.json({ error: "date is required" }, { status: 400 });
  }
  if (!camera) {
    return NextResponse.json({ reports: listReportsAllCameras(date) });
  }
  return NextResponse.json({ reports: listReports(camera, date) });
}
