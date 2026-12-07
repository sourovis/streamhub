import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { db } from "./database";
import { nowIso } from "./auth";

export function writeAuditLog(input: {
  actorId: string | null;
  action: string;
  targetType: string;
  targetId?: string;
  summary?: string;
  details?: Record<string, unknown>;
  request?: Request;
}) {
  const ip =
    process.env.ADMIN_TRUST_PROXY_HEADERS === "true"
      ? input.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      : undefined;
  const ipHash = ip ? createHash("sha256").update(ip).digest("hex") : "";
  db.prepare(
    `INSERT INTO audit_logs
      (id, actor_id, action, target_type, target_id, summary, details, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    input.actorId,
    input.action,
    input.targetType,
    input.targetId ?? "",
    input.summary ?? "",
    JSON.stringify(input.details ?? {}),
    ipHash,
    nowIso(),
  );
}
