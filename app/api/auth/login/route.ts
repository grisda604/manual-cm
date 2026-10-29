import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, MAX_AGE, signSession } from "@/lib/session";
import { verifyUser } from "@/lib/users";

export const runtime = "nodejs";

// 5 wrong attempts per (ip, username) -> locked for 5 minutes (in memory; resets on restart)
const fails = new Map<string, { n: number; until: number }>();
const LIMIT = 5;
const LOCK_MS = 5 * 60 * 1000;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase().slice(0, 64) : "";
  const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
  if (!username || !password) return NextResponse.json({ error: "กรอกยูสเซอร์และรหัสผ่าน" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const key = `${ip}|${username}`;
  const f = fails.get(key);
  if (f && f.until > Date.now()) {
    return NextResponse.json({ error: `ลองผิดหลายครั้ง กรุณารอ ${Math.ceil((f.until - Date.now()) / 60000)} นาที` }, { status: 429 });
  }

  const user = verifyUser(username, password);
  if (!user) {
    const n = (f && f.until === 0 ? f.n : 0) + 1;
    fails.set(key, { n, until: n >= LIMIT ? Date.now() + LOCK_MS : 0 });
    return NextResponse.json({ error: "ยูสเซอร์หรือรหัสผ่านไม่ถูกต้อง" }, { status: 401 });
  }
  fails.delete(key);

  let token: string;
  try {
    token = await signSession(user.username);
  } catch {
    return NextResponse.json({ error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า AUTH_SECRET" }, { status: 500 });
  }
  const res = NextResponse.json({ ok: true, name: user.name });
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: MAX_AGE,
  });
  return res;
}
