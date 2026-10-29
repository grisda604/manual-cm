import { SignJWT, jwtVerify } from "jose";

/** Edge-safe (middleware + route handlers): signed session cookie. */
export const COOKIE = "cm_session";
export const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET missing or too short — run `npm run auth:seed`");
  return new TextEncoder().encode(s);
};

export async function signSession(username: string) {
  return new SignJWT({ u: username }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
}

/** username of a valid session cookie, otherwise null */
export async function readSession(token?: string | null): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return typeof payload.u === "string" ? payload.u : null;
  } catch {
    return null;
  }
}
