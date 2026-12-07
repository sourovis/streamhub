import { AdminError, nowIso, requireSameOrigin, requireStaffPermission } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { jsonError, optionalString, readJsonObject, requireEnum } from "@/lib/admin/http";

type RouteContext = { params: Promise<{ id: string }> };
const actions = ["submit", "approve", "reject", "publish", "unpublish", "archive"] as const;

export async function POST(request: Request, { params }: RouteContext) {
  try {
    requireSameOrigin(request);
    const body = await readJsonObject(request);
    const action = requireEnum(body.action, "Workflow action", actions);
    const permission = {
      submit: "catalog.submit",
      approve: "content.approve",
      reject: "content.approve",
      publish: "content.publish",
      unpublish: "content.publish",
      archive: "episodes.manage",
    } as const;
    const staff = await requireStaffPermission(permission[action]);
    const { id } = await params;
    const episode = db.prepare(
      `SELECT e.*, c.status AS content_status, c.rights_verified, c.title AS content_title
       FROM episodes e JOIN catalog_content c ON c.id = e.content_id WHERE e.id = ?`,
    ).get(id) as Record<string, unknown> | undefined;
    if (!episode) throw new AdminError("Episode not found.", 404);
    const reason = optionalString(body.reason, "Reason", 1000);
    let status = String(episode.status);
    switch (action) {
      case "submit":
        if (status !== "draft") throw new AdminError("Only a draft episode can be submitted.", 409);
        if (!episode.rights_verified) throw new AdminError("Verify content rights before submitting this episode.", 400);
        status = "pending_review";
        break;
      case "approve":
        if (status !== "pending_review") throw new AdminError("Only pending episodes can be approved.", 409);
        status = "approved";
        break;
      case "reject":
        if (status !== "pending_review" || reason.length < 3) throw new AdminError("A pending episode and a rejection reason are required.", 400);
        status = "draft";
        break;
      case "publish":
        if (status !== "approved" || episode.content_status !== "published" || !episode.rights_verified) {
          throw new AdminError("Publish the rights-verified parent series before publishing this episode.", 409);
        }
        status = "published";
        break;
      case "unpublish":
        if (status !== "published") throw new AdminError("Only published episodes can be unpublished.", 409);
        status = "approved";
        break;
      case "archive":
        if (status === "published") throw new AdminError("Unpublish the episode before archiving it.", 409);
        status = "archived";
        break;
    }
    db.prepare("UPDATE episodes SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?").run(status, staff.id, nowIso(), id);
    writeAuditLog({ actorId: staff.id, action: `episode.${action}`, targetType: "episode", targetId: id, summary: `${action} episode ${episode.title}.`, details: { reason, status }, request });
    return Response.json({ id, status });
  } catch (error) {
    return jsonError(error);
  }
}
