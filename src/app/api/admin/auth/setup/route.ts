import {
  createStaffSession,
  clearLoginAttempts,
  enforceLoginRateLimit,
  hashPassword,
  newStaffId,
  requireSameOrigin,
  safeEqual,
  setSessionCookie,
} from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { AdminError } from "@/lib/admin/auth";
import { jsonError, readJsonObject, requireString } from "@/lib/admin/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const setupToken = process.env.ADMIN_SETUP_TOKEN;
    if (!setupToken || setupToken.length < 32) {
      throw new AdminError("Initial setup is disabled. Configure a 32-character ADMIN_SETUP_TOKEN.", 503);
    }
    if ((db.prepare("SELECT COUNT(*) AS count FROM staff_users").get() as { count: number }).count > 0) {
      throw new AdminError("Initial setup has already been completed.", 409);
    }

    const body = await readJsonObject(request);
    const submittedToken = requireString(body.setupToken, "Setup token", 256);
    const attemptBucket = enforceLoginRateLimit(request, "initial-setup");
    if (!safeEqual(submittedToken, setupToken)) {
      throw new AdminError("Setup token is invalid.", 403);
    }
    const email = requireString(body.email, "Email", 254).toLowerCase();
    const name = requireString(body.name, "Name", 100);
    const password = requireString(body.password, "Password", 256, 12);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AdminError("Enter a valid email address.", 400);
    }
    if (password.length < 12 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
      throw new AdminError("Password must be at least 12 characters and include a number.", 400);
    }

    const staffId = newStaffId();
    const passwordHash = await hashPassword(password);
    const createdAt = new Date().toISOString();
    const createInitialStaff = db.transaction(() => {
      if ((db.prepare("SELECT COUNT(*) AS count FROM staff_users").get() as { count: number }).count > 0) {
        throw new AdminError("Initial setup has already been completed.", 409);
      }
      db.prepare(
        `INSERT INTO staff_users (id, email, name, password_hash, role_id, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'super_admin', 1, ?, ?)`,
      ).run(staffId, email, name, passwordHash, createdAt, createdAt);
    });
    createInitialStaff();
    clearLoginAttempts(attemptBucket);
    writeAuditLog({
      actorId: staffId,
      action: "staff.bootstrap",
      targetType: "staff",
      targetId: staffId,
      summary: "Initial Super Admin account created.",
      request,
    });

    const session = await createStaffSession(staffId);
    const response = Response.json({ id: staffId, email, name, role: "super_admin" }, { status: 201 });
    setSessionCookie(response, session.token, session.expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
