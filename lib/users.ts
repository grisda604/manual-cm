import { readFileSync } from "node:fs";
import path from "node:path";
import { scryptSync, timingSafeEqual } from "node:crypto";

/** Node-only: users come from data/users.json (created by scripts/seed-users.mjs; passwords are scrypt hashes). */
type User = { username: string; name: string; hash: string };

let cache: User[] | null = null;
const users = (): User[] => {
  if (!cache) {
    try {
      cache = JSON.parse(readFileSync(path.join(process.cwd(), "data/users.json"), "utf8")).users;
    } catch {
      cache = [];
    }
  }
  return cache!;
};

const DUMMY = "scrypt$00000000000000000000000000000000$" + "0".repeat(128);

function check(password: string, stored: string) {
  const [, salt, hex] = stored.split("$");
  const want = Buffer.from(hex, "hex");
  const got = scryptSync(password, salt, want.length);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** always does one scrypt run, so response time does not reveal whether a username exists */
export function verifyUser(username: string, password: string): User | null {
  const u = users().find((x) => x.username === username.trim().toLowerCase());
  const ok = check(password, u?.hash ?? DUMMY);
  return u && ok ? u : null;
}
