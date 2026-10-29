/**
 * Edge-safe (middleware + route handlers): signed session cookie, HS256 JWT built on Web Crypto only
 * (no `jose` — it drags Node-only compression code into the Edge bundle).
 */
export const COOKIE = "cm_session";
export const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const key = (usage: KeyUsage) => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET missing or too short — run `npm run auth:seed`");
  return crypto.subtle.importKey("raw", enc.encode(s), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
};

export async function signSession(username: string) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = b64url(enc.encode(JSON.stringify({ u: username, iat: now, exp: now + MAX_AGE })));
  const sig = await crypto.subtle.sign("HMAC", await key("sign"), enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

/** username of a valid, unexpired session cookie, otherwise null */
export async function readSession(token?: string | null): Promise<string | null> {
  if (!token) return null;
  try {
    const [head, body, sig] = token.split(".");
    if (!head || !body || !sig) return null;
    // crypto.subtle.verify compares in constant time
    const ok = await crypto.subtle.verify("HMAC", await key("verify"), fromB64url(sig), enc.encode(`${head}.${body}`));
    if (!ok) return null;
    const p = JSON.parse(dec.decode(fromB64url(body)));
    if (typeof p.u !== "string" || typeof p.exp !== "number" || p.exp < Date.now() / 1000) return null;
    return p.u;
  } catch {
    return null;
  }
}
