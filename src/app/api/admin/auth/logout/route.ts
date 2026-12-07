import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  hashToken,
  requireSameOrigin,
} from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { jsonError } from "@/lib/admin/http";
import { getStaffBySessionToken } from "@/lib/admin/auth";

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const token = getSessionTokenFromRequest(request);
    const staff = await getStaffBySessionToken(token);
    if (token) db.prepare("DELETE FROM staff_sessions WHERE token_hash = ?").run(hashToken(token));
    if (staff) {
      writeAuditLog({
        actorId: staff.id,
        action: "staff.logout",
        targetType: "staff",
        targetId: staff.id,
        summary: "Staff member signed out.",
        request,
      });
    }
    const response = Response.json({ success: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
