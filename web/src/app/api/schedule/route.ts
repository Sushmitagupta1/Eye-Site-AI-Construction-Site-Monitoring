import { NextResponse } from "next/server";
import { listScheduleTasks } from "@/lib/db";

export async function GET() {
  return NextResponse.json({ tasks: listScheduleTasks() });
}
