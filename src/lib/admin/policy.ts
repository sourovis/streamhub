import type { PermissionKey } from "./permissions";

export type ContentWorkflowAction = "submit" | "approve" | "reject" | "publish" | "unpublish" | "archive";

export class ContentWorkflowError extends Error {
  readonly status: number;

  constructor(
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "ContentWorkflowError";
    this.status = status;
  }
}

export function canGrantPermissions(actorPermissions: readonly PermissionKey[], requested: readonly PermissionKey[]) {
  const grantable = new Set(actorPermissions);
  return requested.every((permission) => grantable.has(permission));
}

export function transitionContentStatus(
  action: ContentWorkflowAction,
  currentStatus: string,
  rightsVerified: boolean,
  reason: string,
) {
  switch (action) {
    case "submit":
      if (!["draft", "rejected"].includes(currentStatus)) throw new ContentWorkflowError("Only drafts or rejected records can be submitted.", 409);
      if (!rightsVerified) throw new ContentWorkflowError("Verify content rights before submitting for review.", 400);
      return { status: "pending_review", rejectionReason: "" };
    case "approve":
      if (currentStatus !== "pending_review") throw new ContentWorkflowError("Only pending submissions can be approved.", 409);
      return { status: "approved", rejectionReason: "" };
    case "reject":
      if (currentStatus !== "pending_review") throw new ContentWorkflowError("Only pending submissions can be rejected.", 409);
      if (reason.length < 3) throw new ContentWorkflowError("Provide a rejection reason of at least 3 characters.", 400);
      return { status: "rejected", rejectionReason: reason };
    case "publish":
      if (currentStatus !== "approved") throw new ContentWorkflowError("Only approved content can be published.", 409);
      if (!rightsVerified) throw new ContentWorkflowError("Content rights must be verified before publishing.", 400);
      return { status: "published", rejectionReason: "" };
    case "unpublish":
      if (currentStatus !== "published") throw new ContentWorkflowError("Only published content can be unpublished.", 409);
      return { status: "approved", rejectionReason: "" };
    case "archive":
      if (currentStatus === "published") throw new ContentWorkflowError("Unpublish content before archiving it.", 409);
      return { status: "archived", rejectionReason: "" };
  }
}
