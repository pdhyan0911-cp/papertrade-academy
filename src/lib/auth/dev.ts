import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getDb } from "../db";

/**
 * Local development login only (no Supabase keys). Passwords use scrypt with a
 * per-user salt; sessions are HMAC-signed cookies. Real deployments use Supabase Auth.
 */
const SECRET = process.env.DEV_AUTH_SECRET ?? "papertrade-dev-secret-not-for-production";
const SESSION_MS = 30 * 24 * 3600 * 1000;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function sign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("hex");
}

export function createDevToken(userId: string, now = Date.now()): string {
  const exp = now + SESSION_MS;
  const payload = `${userId}.${exp}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyDevToken(token: string | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = sign(`${userId}.${exp}`);
  const a = Buffer.from(sig, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (!Number.isFinite(Number(exp)) || Number(exp) < now) return null;
  return userId;
}

export async function devSignUp(email: string, password: string): Promise<{ id: string; email: string }> {
  const db = await getDb();
  const existing = await db.query(`select id from dev_users where email = $1`, [email]);
  if (existing.length > 0) throw new Error("An account with this email already exists. Try logging in.");
  const rows = await db.query<{ id: string }>(
    `insert into dev_users (email, password_hash) values ($1, $2) returning id`,
    [email, hashPassword(password)],
  );
  return { id: String(rows[0].id), email };
}

export async function devSignIn(email: string, password: string): Promise<{ id: string; email: string } | null> {
  const db = await getDb();
  const rows = await db.query<{ id: string; password_hash: string }>(
    `select id, password_hash from dev_users where email = $1`,
    [email],
  );
  if (rows.length === 0) {
    // Burn comparable time so a missing account is not obvious from timing.
    verifyPassword(password, hashPassword("placeholder-password"));
    return null;
  }
  return verifyPassword(password, rows[0].password_hash) ? { id: String(rows[0].id), email } : null;
}

export async function devUserById(id: string): Promise<{ id: string; email: string } | null> {
  const db = await getDb();
  const rows = await db.query<{ id: string; email: string }>(`select id, email from dev_users where id = $1`, [id]);
  return rows[0] ? { id: String(rows[0].id), email: String(rows[0].email) } : null;
}
