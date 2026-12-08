import { AdminError, hashPassword, nowIso, requireSameOrigin, requireStaffPermission } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { parseAllowedEmbedHosts, validateEmbedUrl } from "@/lib/playback/embed-validation";
import { jsonError, optionalBoolean, optionalInteger, optionalMediaUrl, optionalString, readJsonObject, requireEnum, requireString } from "@/lib/admin/http";
import { permissionKeys, type PermissionKey } from "@/lib/admin/permissions";
import { canGrantPermissions } from "@/lib/admin/policy";

type RouteContext = { params: Promise<{ resource: string; id: string }> };
const resourceList = ["seasons", "episodes", "sources", "subtitles", "taxonomy", "users", "reports", "comments", "banners", "settings", "staff", "roles"] as const;
type Resource = (typeof resourceList)[number];

function parseResource(resource: string): Resource {
  if (!resourceList.includes(resource as Resource)) throw new AdminError("Admin resource not found.", 404);
  return resource as Resource;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    requireSameOrigin(request);
    const { resource: resourceParam, id } = await params;
    const resource = parseResource(resourceParam);
    const body = await readJsonObject(request);
    const timestamp = nowIso();

    switch (resource) {
      case "seasons": {
        const staff = await requireStaffPermission("episodes.manage");
        const current = db.prepare("SELECT * FROM seasons WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Season not found.", 404);
        const title = body.title === undefined ? String(current.title) : optionalString(body.title, "Season title", 200);
        const seasonNumber = body.season_number === undefined
          ? Number(current.season_number)
          : optionalInteger(body.season_number, "Season number", 1, 500);
        if (!seasonNumber) throw new AdminError("Season number is required.", 400);
        const status = body.status === "archived" ? "archived" : String(current.status);
        db.prepare("UPDATE seasons SET title = ?, season_number = ?, status = ?, updated_at = ? WHERE id = ?").run(title, seasonNumber, status, timestamp, id);
        writeAuditLog({ actorId: staff.id, action: status === "archived" ? "season.archived" : "season.updated", targetType: "season", targetId: id, summary: `Updated season ${seasonNumber}.`, request });
        return Response.json({ id, title, season_number: seasonNumber, status, updated_at: timestamp });
      }

      case "episodes": {
        const staff = await requireStaffPermission("episodes.manage");
        const current = db.prepare("SELECT * FROM episodes WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Episode not found.", 404);
        const title = body.title === undefined ? String(current.title) : requireString(body.title, "Episode title", 200);
        const episodeNumber = body.episode_number === undefined ? Number(current.episode_number) : optionalInteger(body.episode_number, "Episode number", 1, 10000);
        if (!episodeNumber) throw new AdminError("Episode number is required.", 400);
        const absoluteNumber = body.absolute_number === undefined ? current.absolute_number as number | null : optionalInteger(body.absolute_number, "Absolute episode number", 1, 100000);
        const runtime = body.runtime_minutes === undefined ? current.runtime_minutes as number | null : optionalInteger(body.runtime_minutes, "Runtime", 1, 2000);
        const description = body.description === undefined ? String(current.description) : optionalString(body.description, "Episode description", 5000);
        const releaseDate = body.release_date === undefined ? String(current.release_date) : optionalString(body.release_date, "Release date", 30);
        const thumbnail = body.thumbnail_url === undefined ? String(current.thumbnail_url) : optionalMediaUrl(body.thumbnail_url, "Thumbnail URL", 2000);
        const status = body.status === "archived" ? "archived" : String(current.status);
        db.prepare(
          `UPDATE episodes SET title = ?, episode_number = ?, absolute_number = ?, description = ?,
           runtime_minutes = ?, release_date = ?, thumbnail_url = ?, status = ?, updated_by = ?, updated_at = ?
           WHERE id = ?`,
        ).run(title, episodeNumber, absoluteNumber, description, runtime, releaseDate, thumbnail, status, staff.id, timestamp, id);
        writeAuditLog({ actorId: staff.id, action: status === "archived" ? "episode.archived" : "episode.updated", targetType: "episode", targetId: id, summary: `Updated episode: ${title}`, request });
        return Response.json({ id, title, episode_number: episodeNumber, status, updated_at: timestamp });
      }
      case "sources": {
        const staff = await requireStaffPermission("media.manage");
        const current = db.prepare("SELECT * FROM video_sources WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Video source not found.", 404);
        const reference = body.protected_reference === undefined
          ? String(current.protected_reference)
          : requireString(body.protected_reference, "Protected source reference", 2048);
        if (/^(javascript|data):/i.test(reference) || (reference.includes("://") && !/^https:\/\//i.test(reference))) {
          throw new AdminError("Source references must use HTTPS or a private storage key.", 400);
        }
        if (/^https:\/\//i.test(reference)) {
          const parsed = new URL(reference);
          if (parsed.username || parsed.password) throw new AdminError("Credentials must not be embedded in source URLs.", 400);
        }
        const label = body.label === undefined ? String(current.label) : requireString(body.label, "Label", 100);
        const provider = body.provider === undefined ? String(current.provider) : requireString(body.provider, "Provider", 100);
        const status = body.status === undefined ? String(current.status) : requireEnum(body.status, "Source status", ["active", "inactive", "processing", "failed"] as const);
        const sourceType = body.source_type === undefined ? String(current.source_type) : requireEnum(body.source_type, "Source type", ["hosted_file", "approved_provider", "hls", "dash", "embed"] as const);
        const isDefault = body.is_default === undefined
          ? Boolean(current.is_default) && status === "active"
          : optionalBoolean(body.is_default, "Default source");
        if (isDefault && status !== "active") throw new AdminError("A default source must be active.", 400);
        let safeReference = reference;
        if (sourceType === "embed") {
          try {
            safeReference = validateEmbedUrl(reference, parseAllowedEmbedHosts(process.env.PLAYBACK_EMBED_HOSTS));
          } catch (error) {
            throw new AdminError(error instanceof Error ? error.message : "Embed URL is invalid.", 400);
          }
        }
        db.transaction(() => {
          if (isDefault) {
            db.prepare(
              "UPDATE video_sources SET is_default = 0 WHERE content_id = ? AND episode_id IS ?",
            ).run(current.content_id, current.episode_id);
          }
          db.prepare(
            `UPDATE video_sources SET label = ?, provider = ?, protected_reference = ?,
             status = ?, source_type = ?, is_default = ?, updated_at = ? WHERE id = ?`,
          ).run(label, provider, safeReference, status, sourceType, Number(isDefault), timestamp, id);
        })();
        writeAuditLog({ actorId: staff.id, action: "media.source.updated", targetType: "video_source", targetId: id, summary: `Updated video source ${label}.`, request });
        return Response.json({ id, label, provider, source_type: sourceType, status, is_default: isDefault, protected_reference: "Protected reference stored", updated_at: timestamp });
      }
      case "subtitles": {
        const staff = await requireStaffPermission("media.manage");
        const current = db.prepare("SELECT * FROM subtitle_tracks WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Subtitle track not found.", 404);
        const label = body.label === undefined ? String(current.label) : requireString(body.label, "Label", 100);
        const language = body.language === undefined ? String(current.language) : requireString(body.language, "Language", 30);
        if (!/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(language)) throw new AdminError("Language must be a valid BCP 47 code.", 400);
        db.prepare("UPDATE subtitle_tracks SET label = ?, language = ? WHERE id = ?").run(label, language, id);
        writeAuditLog({ actorId: staff.id, action: "media.subtitle.updated", targetType: "subtitle_track", targetId: id, summary: `Updated subtitle track ${label}.`, request });
        return Response.json({ id, label, language, format: current.format });
      }
      case "taxonomy": {
        const staff = await requireStaffPermission("taxonomy.manage");
        const current = db.prepare("SELECT * FROM taxonomy WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Taxonomy item not found.", 404);
        const name = body.name === undefined ? String(current.name) : requireString(body.name, "Name", 80);
        const slug = body.slug === undefined ? String(current.slug) : requireString(body.slug, "Slug", 100).toLowerCase();
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new AdminError("Slug may contain lowercase letters, numbers, and hyphens.", 400);
        db.prepare("UPDATE taxonomy SET name = ?, slug = ? WHERE id = ?").run(name, slug, id);
        writeAuditLog({ actorId: staff.id, action: "taxonomy.updated", targetType: String(current.kind), targetId: id, summary: `Updated ${current.kind}: ${name}`, request });
        return Response.json({ id, kind: current.kind, name, slug });
      }
      case "users": {
        const staff = await requireStaffPermission("users.suspend");
        const current = db.prepare("SELECT * FROM public_users WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("User not found.", 404);
        const status = requireEnum(body.status, "Account status", ["active", "suspended", "banned"] as const);
        const reason = requireString(body.reason, "Reason", 1000, 3);
        const durationDays = status === "suspended" ? optionalInteger(body.duration_days, "Suspension duration", 1, 365) : null;
        const until = durationDays ? new Date(Date.now() + durationDays * 86400000).toISOString() : "";
        db.prepare("UPDATE public_users SET status = ?, suspended_until = ?, moderation_note = ?, updated_at = ? WHERE id = ?").run(status, until, reason, timestamp, id);
        writeAuditLog({ actorId: staff.id, action: `user.${status}`, targetType: "public_user", targetId: id, summary: `${status} user ${current.username}.`, details: { reason, durationDays }, request });
        return Response.json({ id, status, suspended_until: until, moderation_note: reason, updated_at: timestamp });
      }
      case "reports": {
        const staff = await requireStaffPermission("reports.resolve");
        const current = db.prepare("SELECT * FROM reports WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Report not found.", 404);
        const status = requireEnum(body.status, "Report status", ["under_review", "action_taken", "dismissed", "escalated"] as const);
        const note = status === "under_review" || status === "escalated"
          ? optionalString(body.resolution_note, "Resolution note", 1000)
          : requireString(body.resolution_note, "Resolution note", 1000, 3);
        const resolvedAt = ["action_taken", "dismissed"].includes(status) ? timestamp : null;
        db.prepare("UPDATE reports SET status = ?, assigned_to = ?, resolution_note = ?, resolved_at = ? WHERE id = ?").run(status, staff.id, note, resolvedAt, id);
        writeAuditLog({ actorId: staff.id, action: `report.${status}`, targetType: "report", targetId: id, summary: `Report ${status}.`, details: { note }, request });
        return Response.json({ id, status, resolution_note: note, resolved_at: resolvedAt });
      }
      case "comments": {
        const staff = await requireStaffPermission("community.moderate");
        const current = db.prepare("SELECT * FROM comments WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Comment not found.", 404);
        const status = requireEnum(body.status, "Comment status", ["visible", "hidden", "removed"] as const);
        const reason = requireString(body.reason, "Moderation reason", 1000, 3);
        db.prepare("UPDATE comments SET status = ?, moderated_by = ?, moderation_reason = ? WHERE id = ?").run(status, staff.id, reason, id);
        writeAuditLog({ actorId: staff.id, action: `comment.${status}`, targetType: "comment", targetId: id, summary: `${status} a user comment.`, details: { reason }, request });
        return Response.json({ id, status, moderation_reason: reason });
      }
      case "banners": {
        const staff = await requireStaffPermission("banners.manage");
        const current = db.prepare("SELECT * FROM banners WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Banner not found.", 404);
        const title = body.title === undefined ? String(current.title) : requireString(body.title, "Title", 150);
        const contentId = body.content_id === undefined ? String(current.content_id || "") || null : optionalString(body.content_id, "Linked content", 100) || null;
        const enabled = body.enabled === undefined ? Boolean(current.enabled) : optionalBoolean(body.enabled, "Enabled");
        if (enabled && (!contentId || !db.prepare("SELECT id FROM catalog_content WHERE id = ? AND status = 'published' AND rights_verified = 1").get(contentId))) {
          throw new AdminError("Enabled banners must link to published, rights-verified content.", 400);
        }
        const description = body.description === undefined ? String(current.description) : optionalString(body.description, "Description", 500);
        const desktop = body.desktop_artwork === undefined ? String(current.desktop_artwork) : optionalMediaUrl(body.desktop_artwork, "Desktop artwork", 2000);
        const mobile = body.mobile_artwork === undefined ? String(current.mobile_artwork) : optionalMediaUrl(body.mobile_artwork, "Mobile artwork", 2000);
        const cta = body.cta_label === undefined ? String(current.cta_label) : optionalString(body.cta_label, "Call to action", 50);
        const position = body.position === undefined ? Number(current.position) : optionalInteger(body.position, "Position", 0, 10000);
        db.prepare("UPDATE banners SET title = ?, description = ?, content_id = ?, desktop_artwork = ?, mobile_artwork = ?, cta_label = ?, position = ?, enabled = ?, updated_at = ? WHERE id = ?").run(title, description, contentId, desktop, mobile, cta, position, Number(enabled), timestamp, id);
        writeAuditLog({ actorId: staff.id, action: "banner.updated", targetType: "banner", targetId: id, summary: `Updated homepage banner: ${title}`, request });
        return Response.json({ id, title, description, content_id: contentId, desktop_artwork: desktop, mobile_artwork: mobile, cta_label: cta, position, enabled });
      }
      case "settings": {
        const staff = await requireStaffPermission("settings.manage");
        const key = requireString(body.key, "Setting", 100);
        const allowed = new Set(["site_name", "site_description", "default_language", "seo_title", "seo_description", "maintenance_mode", "community_enabled"]);
        if (!allowed.has(key)) throw new AdminError("This setting cannot be edited from this interface.", 400);
        if (key === "maintenance_mode") await requireStaffPermission("security.manage");
        if (typeof body.value !== "string" && typeof body.value !== "boolean") throw new AdminError("Setting value must be text or a boolean.", 400);
        const value = String(body.value).trim();
        if (value.length > 2000) throw new AdminError("Setting value is too long.", 400);
        db.prepare(
          `INSERT INTO settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        ).run(key, value, staff.id, timestamp);
        writeAuditLog({ actorId: staff.id, action: "settings.updated", targetType: "setting", targetId: key, summary: `Updated setting ${key}.`, details: { value }, request });
        return Response.json({ key, value, updated_at: timestamp });
      }
      case "staff": {
        const staff = await requireStaffPermission("staff.manage");
        const current = db.prepare("SELECT * FROM staff_users WHERE id = ?").get(id) as Record<string, unknown> | undefined;
        if (!current) throw new AdminError("Staff account not found.", 404);
        if (staff.role !== "super_admin" && current.role_id === "super_admin") {
          throw new AdminError("Admins cannot change Super Admin accounts.", 403);
        }
        const name = body.name === undefined ? String(current.name) : requireString(body.name, "Name", 100);
        const email = body.email === undefined ? String(current.email) : requireString(body.email, "Email", 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminError("Enter a valid email address.", 400);
        const role = body.role === undefined ? String(current.role_id) : requireEnum(body.role, "Staff role", ["super_admin", "admin", "moderator", "editor"] as const);
        const active = body.active === undefined ? Boolean(current.active) : optionalBoolean(body.active, "Active");
        if (staff.role !== "super_admin" && role !== "moderator" && role !== "editor") {
          throw new AdminError("Admins may only manage Moderator or Editor accounts.", 403);
        }
        if (role === "super_admin" && staff.role !== "super_admin") throw new AdminError("Only a Super Admin can assign the Super Admin role.", 403);
        const rolePermissions = db.prepare("SELECT permission_key FROM role_permissions WHERE role_id = ?").all(role) as Array<{ permission_key: PermissionKey }>;
        if (!canGrantPermissions(staff.permissions, rolePermissions.map((entry) => entry.permission_key))) {
          throw new AdminError("You cannot assign a role with permissions you do not have.", 403);
        }
        if (String(current.role_id) === "super_admin" && (!active || role !== "super_admin")) {
          const activeSupers = (db.prepare("SELECT COUNT(*) AS count FROM staff_users WHERE role_id = 'super_admin' AND active = 1").get() as { count: number }).count;
          if (activeSupers <= 1) throw new AdminError("The last active Super Admin cannot be deactivated or demoted.", 409);
        }
        if (body.password !== undefined) {
          const password = requireString(body.password, "Password", 256, 12);
          if (!/\d/.test(password)) throw new AdminError("Password must include at least one number.", 400);
          db.prepare("UPDATE staff_users SET name = ?, email = ?, role_id = ?, active = ?, password_hash = ?, updated_at = ? WHERE id = ?").run(name, email, role, Number(active), await hashPassword(password), timestamp, id);
        } else {
          db.prepare("UPDATE staff_users SET name = ?, email = ?, role_id = ?, active = ?, updated_at = ? WHERE id = ?").run(name, email, role, Number(active), timestamp, id);
        }
        if (!active || body.password !== undefined) {
          db.prepare("DELETE FROM staff_sessions WHERE staff_id = ?").run(id);
        }
        writeAuditLog({ actorId: staff.id, action: "staff.updated", targetType: "staff", targetId: id, summary: `Updated staff account ${email}.`, details: { name, email, role, active }, request });
        return Response.json({ id, email, name, role, active });
      }
      case "roles": {
        const staff = await requireStaffPermission("roles.manage");
        const current = db.prepare("SELECT id FROM roles WHERE id = ?").get(id);
        if (!current) throw new AdminError("Role not found.", 404);
        if (id === "super_admin") throw new AdminError("Super Admin permissions are immutable.", 403);
        if (!Array.isArray(body.permissions) || body.permissions.some((value) => typeof value !== "string" || !permissionKeys.includes(value as (typeof permissionKeys)[number]))) {
          throw new AdminError("Permission list contains an unknown permission.", 400);
        }
        const values = [...new Set(body.permissions as string[])];
        if (!canGrantPermissions(staff.permissions, values as PermissionKey[])) {
          throw new AdminError("You cannot grant permissions you do not have.", 403);
        }
        const update = db.transaction(() => {
          db.prepare("DELETE FROM role_permissions WHERE role_id = ?").run(id);
          const insert = db.prepare("INSERT INTO role_permissions (role_id, permission_key) VALUES (?, ?)");
          for (const permission of values) insert.run(id, permission);
        });
        update();
        writeAuditLog({ actorId: staff.id, action: "roles.permissions.updated", targetType: "role", targetId: id, summary: `Updated permissions for ${id}.`, details: { permissions: values }, request });
        return Response.json({ id, permissions: values });
      }
    }

  } catch (error) {
    if (error instanceof Error && "code" in error && String(error.code).includes("CONSTRAINT_UNIQUE")) {
      return Response.json({ error: "That value is already in use." }, { status: 409 });
    }
    return jsonError(error);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    requireSameOrigin(request);
    const { resource: resourceParam, id } = await params;
    const resource = parseResource(resourceParam);
    if (resource === "taxonomy") {
      const staff = await requireStaffPermission("taxonomy.manage");
      const current = db.prepare("SELECT * FROM taxonomy WHERE id = ?").get(id) as Record<string, unknown> | undefined;
      if (!current) throw new AdminError("Taxonomy item not found.", 404);
      const field = current.kind === "genre" ? "genres" : current.kind === "tag" ? "tags" : null;
      if (field) {
        const records = db.prepare(`SELECT ${field} FROM catalog_content WHERE status != 'archived'`).all() as Array<Record<string, string>>;
        const used = records.some((record) => {
          try {
            return (JSON.parse(record[field as string]) as string[]).some((entry) => entry.toLowerCase() === String(current.name).toLowerCase());
          } catch {
            return false;
          }
        });
        if (used) throw new AdminError("This item is in use. Remove it from content records before deleting it.", 409);
      }
      db.prepare("DELETE FROM taxonomy WHERE id = ?").run(id);
      writeAuditLog({ actorId: staff.id, action: "taxonomy.deleted", targetType: String(current.kind), targetId: id, summary: `Deleted ${current.kind}: ${current.name}`, request });
      return Response.json({ success: true });
    }

    if (resource === "sources") {
      const staff = await requireStaffPermission("media.manage");
      const source = db.prepare("SELECT label FROM video_sources WHERE id = ?").get(id) as { label: string } | undefined;
      if (!source) throw new AdminError("Video source not found.", 404);
      db.prepare("DELETE FROM video_sources WHERE id = ?").run(id);
      writeAuditLog({ actorId: staff.id, action: "media.source.deleted", targetType: "video_source", targetId: id, summary: `Removed video source ${source.label}.`, request });
      return Response.json({ success: true });
    }

    if (resource === "subtitles") {
      const staff = await requireStaffPermission("media.manage");
      const subtitle = db.prepare("SELECT label, storage_key FROM subtitle_tracks WHERE id = ?").get(id) as { label: string; storage_key: string } | undefined;
      if (!subtitle) throw new AdminError("Subtitle track not found.", 404);
      const path = await import("node:path");
      const fs = await import("node:fs/promises");
      const directory = path.resolve(process.env.ADMIN_PRIVATE_MEDIA_DIR || path.join(process.cwd(), "data", "private", "subtitles"));
      const target = path.resolve(directory, subtitle.storage_key);
      if (!target.startsWith(`${directory}${path.sep}`)) throw new AdminError("Invalid subtitle storage key.", 500);
      await fs.unlink(target);
      db.prepare("DELETE FROM subtitle_tracks WHERE id = ?").run(id);
      writeAuditLog({ actorId: staff.id, action: "media.subtitle.deleted", targetType: "subtitle_track", targetId: id, summary: `Removed subtitle track ${subtitle.label}.`, request });
      return Response.json({ success: true });
    }
    throw new AdminError("This resource cannot be deleted.", 405);
  } catch (error) {
    return jsonError(error);
  }
}
