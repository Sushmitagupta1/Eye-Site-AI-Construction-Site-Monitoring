import { NextResponse } from "next/server";
import { listCameras } from "@/lib/db";

export async function GET() {
  return NextResponse.json({ cameras: listCameras() });
}
