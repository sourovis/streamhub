import "server-only";

import { createHash, randomBytes, randomUUID, scrypt as nodeScrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./database";
import type { PermissionKey, StaffRole } from "./permissions";

function scrypt(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: { N: number; r: number; p: number; maxmem: number },
) {
  return new Promise<Buffer>((resolve, reject) => {
    nodeScrypt(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}
const sessionCookie = "streamhub_admin_session";
const sessionDurationMs = 12 * 60 * 60 * 1000;
const passwordCost = 32768;
const scryptOptions = { N: passwordCost, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export type StaffIdentity = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  active: boolean;
  permissions: PermissionKey[];
};

export class AdminError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AdminError";
  }
}

export function nowIso() {
  return new Date().toISOString();
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function hashIp(request: Request) {
  const forwardedIp =
    process.env.ADMIN_TRUST_PROXY_HEADERS === "true"
      ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      : undefined;
  const ip = forwardedIp || "unknown";
  return createHash("sha256").update(ip).digest("hex");
}

function safeEqual(left: string, right: string) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, scryptOptions);
  return `scrypt$${passwordCost}$8$1$${salt.toString("base64")}$${derived.toString("base64")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, costText, blockText, parallelText, saltText, hashText] = encoded.split("$");
  if (algorithm !== "scrypt" || !costText || !blockText || !parallelText || !saltText || !hashText) {
    return false;
  }

  const cost = Number(costText);
  const blockSize = Number(blockText);
  const parallelization = Number(parallelText);
  if (
    !Number.isInteger(cost) ||
    cost < 16384 ||
    cost > 131072 ||
    !Number.isInteger(blockSize) ||
    blockSize !== 8 ||
    !Number.isInteger(parallelization) ||
    parallelization !== 1
  ) {
    return false;
  }

  try {
    const salt = Buffer.from(saltText, "base64");
    const expected = Buffer.from(hashText, "base64");
    if (salt.length !== 16 || expected.length !== 64) return false;
    const actual = await scrypt(password, salt, expected.length, {
      N: cost,
      r: blockSize,
      p: parallelization,
      maxmem: 256 * 1024 * 1024,
    });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

const dummyPasswordHash = await hashPassword("invalid-login-timing-equalizer");

export async function verifyStaffPassword(email: string, password: string) {
  const staff = db
    .prepare(
      `SELECT s.id, s.email, s.name, s.password_hash, s.active, r.id AS role
       FROM staff_users s JOIN roles r ON r.id = s.role_id
       WHERE s.email = ? COLLATE NOCASE`,
    )
    .get(email) as
    | { id: string; email: string; name: string; password_hash: string; active: number; role: string }
    | undefined;

  const passwordMatches = await verifyPassword(password, staff?.password_hash ?? dummyPasswordHash);
  if (!staff || !staff.active || !passwordMatches) return null;

  db.prepare("UPDATE staff_users SET last_login_at = ?, updated_at = ? WHERE id = ?").run(
    nowIso(),
    nowIso(),
    staff.id,
  );
  return { id: staff.id, email: staff.email, name: staff.name, role: staff.role as StaffRole };
}

export function getSessionTokenFromRequest(request: Request) {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  const match = cookie.match(/(?:^|;\s*)streamhub_admin_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function createStaffSession(staffId: string) {
  const token = randomBytes(32).toString("base64url");
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + sessionDurationMs).toISOString();
  db.prepare("INSERT INTO staff_sessions (token_hash, staff_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
    hashToken(token),
    staffId,
    expiresAt,
    createdAt,
  );
  return { token, expiresAt };
}

export async function getStaffBySessionToken(token: string | null): Promise<StaffIdentity | null> {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT s.id, s.email, s.name, s.active, r.id AS role
       FROM staff_sessions ss
       JOIN staff_users s ON s.id = ss.staff_id
       JOIN roles r ON r.id = s.role_id
       WHERE ss.token_hash = ? AND ss.expires_at > ?`,
    )
    .get(hashToken(token), nowIso()) as
    | { id: string; email: string; name: string; active: number; role: string }
    | undefined;

  if (!row || !row.active) return null;
  const permissions = db
    .prepare("SELECT permission_key FROM role_permissions WHERE role_id = ? ORDER BY permission_key")
    .all(row.role) as Array<{ permission_key: PermissionKey }>;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as StaffRole,
    active: Boolean(row.active),
    permissions: permissions.map((permission) => permission.permission_key),
  };
}

export async function getCurrentStaff() {
  const cookieStore = await cookies();
  return getStaffBySessionToken(cookieStore.get(sessionCookie)?.value ?? null);
}

export async function requireStaffPermission(permission: PermissionKey) {
  const staff = await getCurrentStaff();
  if (!staff) throw new AdminError("Authentication required.", 401);
  if (!staff.permissions.includes(permission)) throw new AdminError("You do not have permission to do that.", 403);
  return staff;
}

export function setSessionCookie(response: Response, token: string, expiresAt: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.headers.append(
    "Set-Cookie",
    `${sessionCookie}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Expires=${new Date(expiresAt).toUTCString()}${secure}`,
  );
}

export function clearSessionCookie(response: Response) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.headers.append(
    "Set-Cookie",
    `${sessionCookie}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
  );
}

export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  let matches = false;
  try {
    matches = Boolean(origin) && new URL(origin as string).origin === new URL(request.url).origin;
  } catch {
    matches = false;
  }
  if (!matches) {
    throw new AdminError("Cross-origin request rejected.", 403);
  }
}

export function enforceLoginRateLimit(request: Request, email: string) {
  const ipHash = hashIp(request);
  const emailKey = createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
  const bucketHash = createHash("sha256").update(`${emailKey}:${ipHash}`).digest("hex");
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const count = db
    .prepare("SELECT COUNT(*) AS count FROM login_attempts WHERE ip_hash = ? AND attempted_at > ?")
    .get(bucketHash, cutoff) as { count: number };
  if (count.count >= 8) throw new AdminError("Too many login attempts. Try again in 15 minutes.", 429);

  db.prepare("DELETE FROM login_attempts WHERE attempted_at < ?").run(cutoff);
  db.prepare("INSERT INTO login_attempts (ip_hash, attempted_at) VALUES (?, ?)").run(bucketHash, nowIso());
  return bucketHash;
}

export function clearLoginAttempts(bucketHash: string) {
  db.prepare("DELETE FROM login_attempts WHERE ip_hash = ?").run(bucketHash);
}

export function newStaffId() {
  return randomUUID();
}

export function sessionCookieName() {
  return sessionCookie;
}

export { safeEqual };
