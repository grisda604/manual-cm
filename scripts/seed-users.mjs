/**
 * Seeds the 10 manual accounts cmmanual-01 … cmmanual-10 and the session secret.
 *   npm run auth:seed              creates data/users.json + .env.local (AUTH_SECRET) + credentials.local.txt — only what is missing
 *   npm run auth:seed -- --reset   new random passwords for all 10 users (old sessions stay valid until AUTH_SECRET changes)
 *
 * data/users.json holds scrypt hashes only. The plain passwords are written ONCE to credentials.local.txt (git-ignored):
 * hand them out, then delete that file.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync, appendFileSync } from "node:fs";
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const USERS = path.join(ROOT, "data/users.json");
const ENV = path.join(ROOT, ".env.local");
const CREDS = path.join(ROOT, "credentials.local.txt");
const reset = process.argv.includes("--reset");
const COUNT = 10;

// no 0/O/1/l/I so passwords can be read out loud
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const password = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const hash = (pw) => {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(pw, salt, 64).toString("hex")}`;
};

if (!existsSync(ENV) || !/^AUTH_SECRET=.{32,}/m.test(readFileSync(ENV, "utf8"))) {
  appendFileSync(ENV, `${existsSync(ENV) ? "\n" : ""}AUTH_SECRET=${randomBytes(48).toString("base64url")}\n`);
  console.log("[auth] wrote AUTH_SECRET to .env.local");
}

if (existsSync(USERS) && !reset) {
  console.log("[auth] data/users.json exists — nothing to do (use --reset for new passwords)");
} else {
  const lines = ["username\tpassword"];
  const users = Array.from({ length: COUNT }, (_, i) => {
    const username = `cmmanual-${String(i + 1).padStart(2, "0")}`;
    const pw = password();
    lines.push(`${username}\t${pw}`);
    return { username, name: username, hash: hash(pw) };
  });
  mkdirSync(path.dirname(USERS), { recursive: true });
  writeFileSync(USERS, JSON.stringify({ users }, null, 2) + "\n");
  writeFileSync(CREDS, lines.join("\n") + "\n");
  console.log(`[auth] created ${COUNT} users → data/users.json\n[auth] passwords (shown once) → credentials.local.txt`);
}
