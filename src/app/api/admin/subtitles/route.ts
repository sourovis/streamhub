import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AdminError, nowIso, requireSameOrigin, requireStaffPermission } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { jsonError } from "@/lib/admin/http";

const maximumSize = 2 * 1024 * 1024;
const languagePattern = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const staff = await requireStaffPermission("media.manage");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new AdminError("Choose an SRT or WebVTT subtitle file.", 400);
    if (file.size < 1 || file.size > maximumSize) throw new AdminError("Subtitle files must be between 1 byte and 2 MB.", 400);

    const extension = path.extname(file.name).toLowerCase();
    if (extension !== ".srt" && extension !== ".vtt") throw new AdminError("Only .srt and .vtt subtitle files are supported.", 400);
    if (file.type && !["text/plain", "text/vtt", "application/x-subrip", "application/octet-stream"].includes(file.type)) {
      throw new AdminError("The uploaded subtitle MIME type is not supported.", 400);
    }

    const contentId = String(form.get("content_id") || "").trim();
    const episodeId = String(form.get("episode_id") || "").trim() || null;
    const label = String(form.get("label") || "").trim();
    const language = String(form.get("language") || "").trim();
    if (!contentId || !label || label.length > 100 || !languagePattern.test(language)) {
      throw new AdminError("Provide valid content, label, and BCP 47 language code.", 400);
    }
    const content = db.prepare("SELECT rights_verified, status FROM catalog_content WHERE id = ?").get(contentId) as
      | { rights_verified: number; status: string }
      | undefined;
    if (!content || !content.rights_verified || content.status === "archived") {
      throw new AdminError("Subtitles can only be attached to rights-verified, non-archived content.", 400);
    }
    if (episodeId && !db.prepare("SELECT id FROM episodes WHERE id = ? AND content_id = ? AND status != 'archived'").get(episodeId, contentId)) {
      throw new AdminError("The selected episode does not belong to this content.", 400);
    }

    const id = randomUUID();
    const format = extension.slice(1) as "srt" | "vtt";
    const storageKey = `${id}.${format}`;
    const privateDirectory = path.resolve(
      process.env.ADMIN_PRIVATE_MEDIA_DIR || path.join(process.cwd(), "data", "private", "subtitles"),
    );
    const publicDirectory = path.resolve(process.cwd(), "public") + path.sep;
    if (privateDirectory.toLowerCase().startsWith(publicDirectory.toLowerCase())) {
      throw new AdminError("Private subtitle storage must not be inside the public directory.", 500);
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const text = bytes.toString("utf8");
    if (text.includes("\u0000") || (format === "vtt" && !text.trimStart().startsWith("WEBVTT"))) {
      throw new AdminError("Subtitle file content does not match the selected format.", 400);
    }
    await mkdir(privateDirectory, { recursive: true });
    const destination = path.join(privateDirectory, storageKey);
    await writeFile(destination, bytes, { flag: "wx", mode: 0o600 });

    try {
      db.prepare(
        `INSERT INTO subtitle_tracks
         (id, content_id, episode_id, label, language, format, storage_key, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, contentId, episodeId, label, language, format, storageKey, staff.id, nowIso());
    } catch (error) {
      const { unlink } = await import("node:fs/promises");
      await unlink(destination);
      throw error;
    }
    writeAuditLog({
      actorId: staff.id,
      action: "media.subtitle.created",
      targetType: "subtitle_track",
      targetId: id,
      summary: `Uploaded ${format.toUpperCase()} subtitle “${label}”.`,
      details: { language, bytes: file.size, format },
      request,
    });
    return Response.json({ id, content_id: contentId, episode_id: episodeId, label, language, format, created_at: nowIso() }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
