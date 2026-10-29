import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, readSession } from "@/lib/session";

export async function GET(req: NextRequest) {
  const username = await readSession(req.cookies.get(COOKIE)?.value);
  return username ? NextResponse.json({ username }) : NextResponse.json({ error: "unauthorized" }, { status: 401 });
}
