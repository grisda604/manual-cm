"use client";

import { useEffect, useState } from "react";
import WebThreads from "@/components/reactbits/web-threads";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [light, setLight] = useState(false);
  useEffect(() => setLight(!document.documentElement.classList.contains("dark")), []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      if (r.ok) {
        const next = new URLSearchParams(location.search).get("next") || "/";
        // only same-site paths (blocks //evil.com and absolute URLs)
        location.href = next.startsWith("/") && !next.startsWith("//") ? next : "/";
        return;
      }
      setError((await r.json().catch(() => null))?.error ?? "เข้าสู่ระบบไม่สำเร็จ");
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
    }
    setBusy(false);
  }

  const field = "h-10 w-full rounded-lg border border-input bg-muted px-3 text-sm outline-none focus:border-[var(--selected)]";
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4">
      <div className="absolute inset-0" aria-hidden>
        <WebThreads colors={["#5227FF", "#9d7bff", "#e0a8ff"]} lightMode={light} threadCount={7} brightness={0.7} />
      </div>
      <form onSubmit={submit} className="relative z-10 w-full max-w-sm rounded-xl border border-border bg-card/90 p-6 shadow-xl backdrop-blur-sm">
        <div className="mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Cosmic" className="h-9 w-auto" />
          <h1 className="mt-3 text-base font-semibold leading-tight">คู่มือระบบหลังบ้าน</h1>
          <p className="text-xs text-faint">เข้าสู่ระบบเพื่อใช้งานคู่มือ</p>
        </div>
        <label className="mb-1 block text-sm text-muted-foreground" htmlFor="u">ยูสเซอร์</label>
        <input id="u" className={field} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus placeholder="cmmanual-01" />
        <label className="mb-1 mt-4 block text-sm text-muted-foreground" htmlFor="p">รหัสผ่าน</label>
        <input id="p" className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        <button disabled={busy || !username || !password} className="mt-5 h-10 w-full rounded-lg bg-[var(--selected)] text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </button>
      </form>
    </main>
  );
}
