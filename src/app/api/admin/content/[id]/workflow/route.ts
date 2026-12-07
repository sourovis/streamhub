import { AdminError, nowIso, requireSameOrigin, requireStaffPermission } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { jsonError, readJsonObject, requireEnum, optionalString } from "@/lib/admin/http";
import type { PermissionKey } from "@/lib/admin/permissions";
import { ContentWorkflowError, transitionContentStatus } from "@/lib/admin/policy";

type RouteContext = { params: Promise<{ id: string }> };
const actions = ["submit", "approve", "reject", "publish", "unpublish", "archive"] as const;

export async function POST(request: Request, { params }: RouteContext) {
  try {
    requireSameOrigin(request);
    const body = await readJsonObject(request);
    const action = requireEnum(body.action, "Workflow action", actions);
    const permissions: Record<(typeof actions)[number], PermissionKey> = {
      submit: "catalog.submit",
      approve: "content.approve",
      reject: "content.approve",
      publish: "content.publish",
      unpublish: "content.publish",
      archive: "content.archive",
    };
    const staff = await requireStaffPermission(permissions[action]);
    const { id } = await params;
    const current = db.prepare("SELECT * FROM catalog_content WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    if (!current) throw new AdminError("Content not found.", 404);
    if (current.status === "archived") throw new AdminError("Archived content cannot change workflow state.", 409);

    const reason = optionalString(body.reason, "Reason", 1000);
    let approvedBy = current.approved_by as string | null;
    let transition: ReturnType<typeof transitionContentStatus>;
    try {
      transition = transitionContentStatus(action, String(current.status), Boolean(current.rights_verified), reason);
    } catch (error) {
      if (error instanceof ContentWorkflowError) throw new AdminError(error.message, error.status);
      throw error;
    }
    if (action === "approve") approvedBy = staff.id;
    if (action === "reject") approvedBy = null;

    const updatedAt = nowIso();
    db.prepare(
      `UPDATE catalog_content SET status = ?, approved_by = ?, rejection_reason = ?,
       updated_by = ?, updated_at = ? WHERE id = ?`,
    ).run(transition.status, approvedBy, transition.rejectionReason, staff.id, updatedAt, id);
    writeAuditLog({
      actorId: staff.id,
      action: `content.${action}`,
      targetType: String(current.type),
      targetId: id,
      summary: `${action} ${current.type}: ${current.title}`,
      details: { from: current.status, to: transition.status, reason },
      request,
    });
    return Response.json({ id, status: transition.status, rejection_reason: transition.rejectionReason, updated_at: updatedAt });
  } catch (error) {
    return jsonError(error);
  }
}
