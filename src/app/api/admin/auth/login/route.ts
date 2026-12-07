import {
  clearLoginAttempts,
  createStaffSession,
  enforceLoginRateLimit,
  requireSameOrigin,
  setSessionCookie,
  verifyStaffPassword,
} from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { jsonError, readJsonObject, requireString } from "@/lib/admin/http";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const body = await readJsonObject(request);
    const email = requireString(body.email, "Email", 254).toLowerCase();
    const password = requireString(body.password, "Password", 256);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
    }

    const attemptBucket = enforceLoginRateLimit(request, email);
    const staff = await verifyStaffPassword(email, password);
    if (!staff) {
      return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
    }

    clearLoginAttempts(attemptBucket);
    const session = await createStaffSession(staff.id);
    writeAuditLog({
      actorId: staff.id,
      action: "staff.login",
      targetType: "staff",
      targetId: staff.id,
      summary: "Staff member signed in.",
      request,
    });

    const response = Response.json({ id: staff.id, email: staff.email, name: staff.name, role: staff.role });
    setSessionCookie(response, session.token, session.expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
