import usersFile from "../data/users.json";
import { scryptSync, timingSafeEqual } from "node:crypto";

/** Node-only: users come from data/users.json (bundled at build time; created by scripts/seed-users.mjs; passwords are scrypt hashes). */
type User = { username: string; name: string; hash: string };

// imported (not read with fs) so it is bundled into the serverless function on Vercel
const users = (): User[] => (usersFile as { users: User[] }).users;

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
