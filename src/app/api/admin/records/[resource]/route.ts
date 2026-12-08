import { randomUUID } from "node:crypto";
import { AdminError, hashPassword, nowIso, requireSameOrigin, requireStaffPermission } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { parseAllowedEmbedHosts, validateEmbedUrl } from "@/lib/playback/embed-validation";
import { jsonError, optionalBoolean, optionalInteger, optionalMediaUrl, optionalString, readJsonObject, requireEnum, requireString } from "@/lib/admin/http";
import type { PermissionKey } from "@/lib/admin/permissions";
import { canGrantPermissions } from "@/lib/admin/policy";

type RouteContext = { params: Promise<{ resource: string }> };
type Resource =
  | "episodes"
  | "seasons"
  | "sources"
  | "subtitles"
  | "taxonomy"
  | "users"
  | "reports"
  | "comments"
  | "banners"
  | "settings"
  | "staff"
  | "roles"
  | "audit";

const resourcePermissions: Record<Resource, PermissionKey> = {
  episodes: "episodes.manage",
  seasons: "episodes.manage",
  sources: "media.manage",
  subtitles: "media.manage",
  taxonomy: "taxonomy.manage",
  users: "users.view",
  reports: "reports.view",
  comments: "community.moderate",
  banners: "banners.manage",
  settings: "settings.manage",
  staff: "staff.manage",
  roles: "roles.manage",
  audit: "audit.view",
};

function parseResource(resource: string): Resource {
  const allowed: Resource[] = ["episodes", "seasons", "sources", "subtitles", "taxonomy", "users", "reports", "comments", "banners", "settings", "staff", "roles", "audit"];
  if (!allowed.includes(resource as Resource)) throw new AdminError("Admin resource not found.", 404);
  return resource as Resource;
}

function rowsFor(resource: Resource, request: Request) {
  const url = new URL(request.url);
  const search = (url.searchParams.get("search") || "").trim().slice(0, 100);
  switch (resource) {
    case "episodes":
      return db.prepare(
        `SELECT e.*, c.title AS content_title, c.type AS content_type, s.season_number
         FROM episodes e JOIN catalog_content c ON c.id = e.content_id
         LEFT JOIN seasons s ON s.id = e.season_id
         WHERE (? = '' OR e.title LIKE ? OR c.title LIKE ?)
         ORDER BY c.title COLLATE NOCASE, s.season_number, e.episode_number LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`);
    case "seasons":
      return db.prepare(
        `SELECT s.*, c.title AS content_title, c.type AS content_type,
         (SELECT COUNT(*) FROM episodes e WHERE e.season_id = s.id AND e.status != 'archived') AS episode_count
         FROM seasons s JOIN catalog_content c ON c.id = s.content_id
         WHERE (? = '' OR s.title LIKE ? OR c.title LIKE ?)
         ORDER BY c.title COLLATE NOCASE, s.season_number LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`);
    case "sources":
      return db.prepare(
        `SELECT v.id, v.content_id, v.episode_id, c.title AS content_title,
         e.title AS episode_title, v.label, v.provider, v.source_type, v.qualities,
         v.audio_languages, v.status, v.is_default, v.created_at, v.updated_at,
         v.protected_reference
         FROM video_sources v
         JOIN catalog_content c ON c.id = v.content_id
         LEFT JOIN episodes e ON e.id = v.episode_id
         WHERE (? = '' OR v.label LIKE ? OR v.provider LIKE ? OR c.title LIKE ?)
         ORDER BY v.updated_at DESC LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`, `%${search}%`).map((row) => {
        const source = row as Record<string, unknown>;
        return { ...source, qualities: JSON.parse(String(source.qualities)), audio_languages: JSON.parse(String(source.audio_languages)) };
      });
    case "subtitles":
      return db.prepare(
        `SELECT id, content_id, episode_id, label, language, format, created_at
         FROM subtitle_tracks WHERE (? = '' OR label LIKE ? OR language LIKE ?)
         ORDER BY created_at DESC LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`);
    case "taxonomy": {
      const entries = db.prepare(
        `SELECT * FROM taxonomy WHERE (? = '' OR name LIKE ? OR slug LIKE ?) ORDER BY kind, name COLLATE NOCASE LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`) as Array<Record<string, unknown>>;
      return entries.map((entry) => {
        const field = entry.kind === "genre" ? "genres" : entry.kind === "tag" ? "tags" : null;
        const usage = field
          ? db.prepare(`SELECT ${field} FROM catalog_content WHERE status != 'archived'`).all() as Array<Record<string, string>>
          : [];
        const count = usage.reduce((total, row) => {
          try {
            return total + ((JSON.parse(row[field as string]) as string[]).some((value) => value.toLowerCase() === String(entry.name).toLowerCase()) ? 1 : 0);
          } catch {
            return total;
          }
        }, 0);
        return { ...entry, usage_count: count };
      });
    }
    case "users":
      return db.prepare(
        `SELECT id, username, display_name, email,
         CASE WHEN status = 'suspended' AND suspended_until != '' AND suspended_until <= ? THEN 'active' ELSE status END AS status,
         created_at, updated_at, suspended_until, moderation_note
         FROM public_users WHERE (? = '' OR username LIKE ? OR display_name LIKE ? OR email LIKE ?)
         ORDER BY created_at DESC LIMIT 250`,
      ).all(nowIso(), search, `%${search}%`, `%${search}%`, `%${search}%`);
    case "reports":
      return db.prepare(
        `SELECT r.*, u.username AS reporter_username
         FROM reports r LEFT JOIN public_users u ON u.id = r.reporter_id
         WHERE (? = '' OR r.reason LIKE ? OR r.target_type LIKE ? OR r.target_id LIKE ? OR u.username LIKE ?)
         ORDER BY CASE r.status WHEN 'open' THEN 0 WHEN 'under_review' THEN 1 WHEN 'escalated' THEN 2 ELSE 3 END, r.created_at ASC LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    case "comments":
      return db.prepare(
        `SELECT cm.id, cm.body, cm.status, cm.created_at, cm.moderation_reason, u.username,
         c.title AS content_title
         FROM comments cm LEFT JOIN public_users u ON u.id = cm.user_id
         LEFT JOIN catalog_content c ON c.id = cm.content_id
         WHERE (? = '' OR cm.body LIKE ? OR u.username LIKE ? OR c.title LIKE ?)
         ORDER BY cm.created_at DESC LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`, `%${search}%`);
    case "banners":
      return db.prepare(
        `SELECT b.*, c.title AS linked_title FROM banners b
         LEFT JOIN catalog_content c ON c.id = b.content_id
         WHERE (? = '' OR b.title LIKE ? OR c.title LIKE ?)
         ORDER BY b.position, b.updated_at DESC LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`).map((row) => {
        const banner = row as Record<string, unknown>;
        return { ...banner, enabled: Boolean(banner.enabled) };
      });
    case "settings":
      return db.prepare("SELECT key, value, updated_at FROM settings ORDER BY key").all();
    case "staff":
      return db.prepare(
        `SELECT s.id, s.email, s.name, s.active, s.created_at, s.updated_at, s.last_login_at, r.id AS role, r.label AS role_label
         FROM staff_users s JOIN roles r ON r.id = s.role_id
         WHERE (? = '' OR s.email LIKE ? OR s.name LIKE ?) ORDER BY s.created_at DESC LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`).map((row) => {
        const member = row as Record<string, unknown>;
        return { ...member, active: Boolean(member.active) };
      });
    case "roles":
      return db.prepare(
        `SELECT r.id, r.label, GROUP_CONCAT(rp.permission_key, ',') AS permissions
         FROM roles r LEFT JOIN role_permissions rp ON rp.role_id = r.id
         GROUP BY r.id ORDER BY r.id`,
      ).all().map((row) => {
        const role = row as { id: string; label: string; permissions: string | null };
        return { id: role.id, label: role.label, permissions: role.permissions ? role.permissions.split(",") : [] };
      });
    case "audit":
      return db.prepare(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.summary, a.details, a.created_at,
         s.name AS actor_name, s.email AS actor_email
         FROM audit_logs a LEFT JOIN staff_users s ON s.id = a.actor_id
         WHERE (? = '' OR a.action LIKE ? OR a.summary LIKE ? OR s.name LIKE ?)
         ORDER BY a.created_at DESC LIMIT 250`,
      ).all(search, `%${search}%`, `%${search}%`, `%${search}%`).map((row) => {
        const entry = row as Record<string, unknown>;
        return { ...entry, details: JSON.parse(String(entry.details || "{}")) };
      });
  }
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const { resource: resourceParam } = await params;
    const resource = parseResource(resourceParam);
    const staff = await requireStaffPermission(resourcePermissions[resource]);
    let items = rowsFor(resource, request) as Array<Record<string, unknown>>;
    if (resource === "staff" && staff.role !== "super_admin") {
      items = items.filter((member) => member.role === "moderator" || member.role === "editor");
    }
    if (resource === "roles" && staff.role !== "super_admin") {
      items = items.filter((role) => role.id === "moderator" || role.id === "editor");
    }
    if (resource === "settings" && !staff.permissions.includes("security.manage")) {
      items = items.filter((setting) => setting.key !== "maintenance_mode");
    }
    return Response.json({ items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    requireSameOrigin(request);
    const { resource: resourceParam } = await params;
    const resource = parseResource(resourceParam);
    const permissions: Record<Resource, PermissionKey> = {
      episodes: "episodes.manage",
      seasons: "episodes.manage",
      sources: "media.manage",
      subtitles: "media.manage",
      taxonomy: "taxonomy.manage",
      users: "users.suspend",
      reports: "reports.resolve",
      comments: "community.moderate",
      banners: "banners.manage",
      settings: "settings.manage",
      staff: "staff.manage",
      roles: "roles.manage",
      audit: "audit.view",
    };
    const staff = await requireStaffPermission(permissions[resource]);
    const body = await readJsonObject(request);
    const id = randomUUID();
    const timestamp = nowIso();

    switch (resource) {
      case "seasons": {
        const contentId = requireString(body.content_id, "Series", 100);
        const content = db.prepare("SELECT id, type FROM catalog_content WHERE id = ? AND type IN ('series','anime')").get(contentId);
        if (!content) throw new AdminError("Choose an existing series or anime record.", 400);
        const seasonNumber = optionalInteger(body.season_number, "Season number", 1, 500);
        if (!seasonNumber) throw new AdminError("Season number is required.", 400);
        const title = optionalString(body.title, "Season title", 200);
        db.prepare("INSERT INTO seasons (id, content_id, season_number, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, contentId, seasonNumber, title, timestamp, timestamp);
        writeAuditLog({ actorId: staff.id, action: "season.created", targetType: "season", targetId: id, summary: `Created season ${seasonNumber}.`, request });
        return Response.json({ id, content_id: contentId, season_number: seasonNumber, title, status: "draft", created_at: timestamp }, { status: 201 });
      }
      case "episodes": {
        const contentId = requireString(body.content_id, "Series", 100);
        const content = db.prepare("SELECT id, type FROM catalog_content WHERE id = ? AND type IN ('series','anime')").get(contentId);
        if (!content) throw new AdminError("Choose an existing series or anime record.", 400);
        const seasonId = optionalString(body.season_id, "Season", 100) || null;
        if (seasonId && !db.prepare("SELECT id FROM seasons WHERE id = ? AND content_id = ? AND status != 'archived'").get(seasonId, contentId)) {
          throw new AdminError("The selected season does not belong to this series.", 400);
        }
        const episodeNumber = optionalInteger(body.episode_number, "Episode number", 1, 10000);
        if (!episodeNumber) throw new AdminError("Episode number is required.", 400);
        const title = requireString(body.title, "Episode title", 200);
        const absoluteNumber = optionalInteger(body.absolute_number, "Absolute episode number", 1, 100000);
        const runtime = optionalInteger(body.runtime_minutes, "Runtime", 1, 2000);
        const description = optionalString(body.description, "Episode description", 5000);
        const releaseDate = optionalString(body.release_date, "Release date", 30);
        const thumbnail = optionalString(body.thumbnail_url, "Thumbnail URL", 2000);
        db.prepare(
          `INSERT INTO episodes (id, content_id, season_id, episode_number, absolute_number, title,
           description, runtime_minutes, release_date, thumbnail_url, status, created_by, updated_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
        ).run(id, contentId, seasonId, episodeNumber, absoluteNumber, title, description, runtime, releaseDate, thumbnail, staff.id, staff.id, timestamp, timestamp);
        writeAuditLog({ actorId: staff.id, action: "episode.created", targetType: "episode", targetId: id, summary: `Created episode: ${title}`, request });
        return Response.json({ id, content_id: contentId, season_id: seasonId, episode_number: episodeNumber, title, status: "draft", created_at: timestamp }, { status: 201 });
      }
      case "sources": {
        const contentId = requireString(body.content_id, "Content", 100);
        const content = db.prepare("SELECT rights_verified, status FROM catalog_content WHERE id = ?").get(contentId) as { rights_verified: number; status: string } | undefined;
        if (!content || !content.rights_verified || content.status === "archived") throw new AdminError("Only rights-verified, non-archived content can have sources.", 400);
        const episodeId = optionalString(body.episode_id, "Episode", 100) || null;
        if (episodeId && !db.prepare("SELECT id FROM episodes WHERE id = ? AND content_id = ? AND status != 'archived'").get(episodeId, contentId)) {
          throw new AdminError("The selected episode does not belong to this content.", 400);
        }
        const label = requireString(body.label, "Source label", 100);
        const provider = requireString(body.provider, "Provider", 100);
        const sourceType = requireEnum(body.source_type, "Source type", ["hosted_file", "approved_provider", "hls", "dash", "embed"] as const);
        let reference = requireString(body.protected_reference, "Protected source reference", 2048);
        if (/^(javascript|data):/i.test(reference) || (reference.includes("://") && !/^https:\/\//i.test(reference))) {
          throw new AdminError("Source references must use HTTPS or a private storage key.", 400);
        }
        if (sourceType === "embed") {
          try {
            reference = validateEmbedUrl(reference, parseAllowedEmbedHosts(process.env.PLAYBACK_EMBED_HOSTS));
          } catch (error) {
            throw new AdminError(error instanceof Error ? error.message : "Embed URL is invalid.", 400);
          }
        }
        if (/^https:\/\//i.test(reference)) {
          const parsed = new URL(reference);
          if (parsed.username || parsed.password) throw new AdminError("Credentials must not be embedded in source URLs.", 400);
        }
        const qualities = JSON.stringify(Array.isArray(body.qualities) ? body.qualities.filter((value): value is string => typeof value === "string").slice(0, 10) : []);
        const languages = JSON.stringify(Array.isArray(body.audio_languages) ? body.audio_languages.filter((value): value is string => typeof value === "string").slice(0, 20) : []);
        db.prepare(
          `INSERT INTO video_sources (id, content_id, episode_id, label, provider, source_type, protected_reference,
           qualities, audio_languages, status, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'inactive', ?, ?, ?)`,
        ).run(id, contentId, episodeId, label, provider, sourceType, reference, qualities, languages, staff.id, timestamp, timestamp);
        writeAuditLog({ actorId: staff.id, action: "media.source.created", targetType: "video_source", targetId: id, summary: `Added video source ${label}.`, request });
        return Response.json({ id, content_id: contentId, episode_id: episodeId, label, provider, source_type: sourceType, protected_reference: "Protected reference stored", status: "inactive", is_default: false, created_at: timestamp }, { status: 201 });
      }
      case "taxonomy": {
        const kind = requireEnum(body.kind, "Type", ["genre", "category", "tag"] as const);
        const name = requireString(body.name, "Name", 80);
        const slug = requireString(body.slug, "Slug", 100).toLowerCase();
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new AdminError("Slug may contain lowercase letters, numbers, and hyphens.", 400);
        db.prepare("INSERT INTO taxonomy (id, kind, name, slug, created_at) VALUES (?, ?, ?, ?, ?)").run(id, kind, name, slug, timestamp);
        writeAuditLog({ actorId: staff.id, action: "taxonomy.created", targetType: kind, targetId: id, summary: `Created ${kind}: ${name}`, request });
        return Response.json({ id, kind, name, slug, usage_count: 0, created_at: timestamp }, { status: 201 });
      }
      case "staff": {
        const password = requireString(body.password, "Password", 256, 12);
        const role = requireEnum(body.role, "Staff role", ["admin", "moderator", "editor"] as const);
        const email = requireString(body.email, "Email", 254).toLowerCase();
        const name = requireString(body.name, "Name", 100);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminError("Enter a valid email address.", 400);
        if (!/\d/.test(password)) throw new AdminError("Password must include at least one number.", 400);
        if (staff.role !== "super_admin" && role !== "moderator" && role !== "editor") {
          throw new AdminError("Admins may only create Moderator or Editor accounts.", 403);
        }
        const grantable = db.prepare("SELECT permission_key FROM role_permissions WHERE role_id = ?").all(role) as Array<{ permission_key: string }>;
        if (!canGrantPermissions(staff.permissions, grantable.map((entry) => entry.permission_key as PermissionKey))) {
          throw new AdminError("You cannot grant permissions you do not have.", 403);
        }
        const passwordHash = await hashPassword(password);
        db.prepare(
          `INSERT INTO staff_users (id, email, name, password_hash, role_id, active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        ).run(id, email, name, passwordHash, role, timestamp, timestamp);
        writeAuditLog({ actorId: staff.id, action: "staff.created", targetType: "staff", targetId: id, summary: `Created ${role} account ${email}.`, details: { name, email, role }, request });
        return Response.json({ id, email, name, role, active: true, created_at: timestamp }, { status: 201 });
      }
      case "banners": {
        const title = requireString(body.title, "Banner title", 150);
        const contentId = optionalString(body.content_id, "Linked content", 100) || null;
        if (contentId && !db.prepare("SELECT id FROM catalog_content WHERE id = ? AND status = 'published' AND rights_verified = 1").get(contentId)) {
          throw new AdminError("Homepage banners may only link to published, rights-verified content.", 400);
        }
        const description = optionalString(body.description, "Description", 500);
        const desktop = optionalMediaUrl(body.desktop_artwork, "Desktop artwork", 2000);
        const mobile = optionalMediaUrl(body.mobile_artwork, "Mobile artwork", 2000);
        const cta = optionalString(body.cta_label, "Call to action", 50) || "Explore";
        const position = optionalInteger(body.position, "Position", 0, 10000) ?? 0;
        const enabled = optionalBoolean(body.enabled, "Enabled");
        db.prepare(
          `INSERT INTO banners (id, title, description, content_id, desktop_artwork, mobile_artwork, cta_label, position, enabled, created_by, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(id, title, description, contentId, desktop, mobile, cta, position, Number(enabled), staff.id, timestamp);
        writeAuditLog({ actorId: staff.id, action: "banner.created", targetType: "banner", targetId: id, summary: `Created homepage banner: ${title}`, request });
        return Response.json({ id, title, description, content_id: contentId, desktop_artwork: desktop, mobile_artwork: mobile, cta_label: cta, position, enabled, created_at: timestamp }, { status: 201 });
      }
      case "settings": {
        if (!body.settings || typeof body.settings !== "object" || Array.isArray(body.settings)) throw new AdminError("Settings must be an object.", 400);
        const allowed = new Set(["site_name", "site_description", "default_language", "seo_title", "seo_description", "maintenance_mode", "community_enabled"]);
        const entries = Object.entries(body.settings as Record<string, unknown>);
        if (entries.length === 0 || entries.some(([key, value]) => !allowed.has(key) || (typeof value !== "string" && typeof value !== "boolean"))) {
          throw new AdminError("One or more setting keys or values are invalid.", 400);
        }
        if (entries.some(([key]) => key === "maintenance_mode")) await requireStaffPermission("security.manage");
        const update = db.prepare(
          `INSERT INTO settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        );
        const transaction = db.transaction(() => {
          for (const [key, value] of entries) {
            const text = String(value).trim();
            if (text.length > 2000) throw new AdminError(`${key} is too long.`, 400);
            update.run(key, text, staff.id, timestamp);
          }
        });
        transaction();
        writeAuditLog({ actorId: staff.id, action: "settings.updated", targetType: "settings", targetId: "", summary: `Updated ${entries.length} site setting(s).`, details: Object.fromEntries(entries), request });
        return Response.json({ success: true, updated: entries.length });
      }
      default:
        throw new AdminError(`Creating records in ${resource} is not supported.`, 405);
    }
  } catch (error) {
    if (error instanceof Error && "code" in error && String(error.code).includes("CONSTRAINT_UNIQUE")) {
      return Response.json({ error: "That name or slug is already in use." }, { status: 409 });
    }
    return jsonError(error);
  }
}
