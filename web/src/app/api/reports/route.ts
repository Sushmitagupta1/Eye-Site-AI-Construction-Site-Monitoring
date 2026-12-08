import { NextRequest, NextResponse } from "next/server";
import { listReports } from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const camera = searchParams.get("camera");
  const date = searchParams.get("date");

  if (!camera || !date) {
    return NextResponse.json(
      { error: "camera and date are required" },
      { status: 400 }
    );
  }
  return NextResponse.json({ reports: listReports(camera, date) });
}
