import { randomUUID } from "node:crypto";
import {
  AdminError,
  nowIso,
  requireSameOrigin,
  requireStaffPermission,
} from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { applyContentEmbedSources, parseContentEmbedSources } from "@/lib/admin/embed-sources";
import { jsonError, optionalBoolean, optionalInteger, optionalMediaUrl, optionalString, optionalStringArray, readJsonObject, requireEnum, requireString } from "@/lib/admin/http";

const contentTypes = ["movie", "series", "anime"] as const;
const allowedOrder = new Set(["created_at", "updated_at", "title", "release_year"]);

function mapContent(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    genres: JSON.parse(String(row.genres || "[]")) as string[],
    tags: JSON.parse(String(row.tags || "[]")) as string[],
    audio_languages: JSON.parse(String(row.audio_languages || "[]")) as string[],
    subtitle_languages: JSON.parse(String(row.subtitle_languages || "[]")) as string[],
    rights_verified: Boolean(row.rights_verified),
    featured: Boolean(row.featured),
    trending: Boolean(row.trending),
  };
}

export async function GET(request: Request) {
  try {
    const staff = await requireStaffPermission("catalog.view");
    const url = new URL(request.url);
    const typeParam = url.searchParams.get("type");
    const status = url.searchParams.get("status");
    const search = (url.searchParams.get("search") || "").trim().slice(0, 100);
    const page = Math.max(1, Math.min(10000, Number(url.searchParams.get("page") || 1)));
    const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get("pageSize") || 25)));
    const sort = url.searchParams.get("sort") || "updated_at";
    if (typeParam && !contentTypes.includes(typeParam as (typeof contentTypes)[number])) {
      throw new AdminError("Content type is invalid.", 400);
    }
    if (status && !["draft", "pending_review", "approved", "published", "rejected", "archived"].includes(status)) {
      throw new AdminError("Content status is invalid.", 400);
    }
    const orderBy = allowedOrder.has(sort) ? sort : "updated_at";
    const clauses: string[] = [];
    const values: Array<string | number> = [];
    if (typeParam) {
      clauses.push("type = ?");
      values.push(typeParam);
    }
    if (status) {
      clauses.push("status = ?");
      values.push(status);
    }
    if (search) {
      clauses.push("(title LIKE ? OR slug LIKE ? OR original_title LIKE ?)");
      const like = `%${search}%`;
      values.push(like, like, like);
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const count = db.prepare(`SELECT COUNT(*) AS count FROM catalog_content ${where}`).get(...values) as {
      count: number;
    };
    const rows = db
      .prepare(
        `SELECT c.*, s.name AS created_by_name
         FROM catalog_content c
         JOIN staff_users s ON s.id = c.created_by
         ${where}
         ORDER BY ${orderBy} DESC, title COLLATE NOCASE ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...values, pageSize, (page - 1) * pageSize) as Array<Record<string, unknown>>;
    return Response.json({
      items: rows.map(mapContent),
      page,
      pageSize,
      total: count.count,
      canCreate: staff.permissions.includes("catalog.create"),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const staff = await requireStaffPermission("catalog.create");
    const body = await readJsonObject(request);
    const hasEmbedSources = Object.prototype.hasOwnProperty.call(body, "embed_sources");
    if (hasEmbedSources && !staff.permissions.includes("media.manage")) {
      throw new AdminError("You need media management permission to edit embed sources.", 403);
    }
    const embedSources = hasEmbedSources ? parseContentEmbedSources(body.embed_sources) : undefined;
    const type = requireEnum(body.type, "Content type", contentTypes);
    const title = requireString(body.title, "Title", 200);
    const slug = requireString(body.slug, "Slug", 180).toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new AdminError("Slug may contain lowercase letters, numbers, and single hyphens.", 400);
    }
    const year = optionalInteger(body.release_year, "Release year", 1888, 2200);
    const runtime = optionalInteger(body.runtime_minutes, "Runtime", 1, 2000);
    const rightsVerified = optionalBoolean(body.rights_verified, "Rights verified");
    if (rightsVerified && !staff.permissions.includes("content.approve")) {
      throw new AdminError("Only an authorized reviewer can verify content rights.", 403);
    }
    const id = randomUUID();
    const timestamp = nowIso();
    let savedEmbedSources: unknown[] | undefined;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO catalog_content
        (id, type, title, slug, original_title, description, poster_url, backdrop_url, thumbnail_url,
         release_year, runtime_minutes, genres, tags, content_rating, country, language,
         audio_languages, subtitle_languages, anime_type, rights_verified, featured, trending,
         status, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
      ).run(
        id,
        type,
        title,
        slug,
        optionalString(body.original_title, "Original title", 200),
        optionalString(body.description, "Description", 5000),
        optionalMediaUrl(body.poster_url, "Poster URL", 2000),
        optionalMediaUrl(body.backdrop_url, "Backdrop URL", 2000),
        optionalMediaUrl(body.thumbnail_url, "Thumbnail URL", 2000),
        year,
        runtime,
        JSON.stringify(optionalStringArray(body.genres, "Genres")),
        JSON.stringify(optionalStringArray(body.tags, "Tags")),
        optionalString(body.content_rating, "Content rating", 30),
        optionalString(body.country, "Country", 100),
        optionalString(body.language, "Language", 50),
        JSON.stringify(optionalStringArray(body.audio_languages, "Audio languages")),
        JSON.stringify(optionalStringArray(body.subtitle_languages, "Subtitle languages")),
        optionalString(body.anime_type, "Anime type", 30),
        Number(rightsVerified),
        Number(optionalBoolean(body.featured, "Featured")),
        Number(optionalBoolean(body.trending, "Trending")),
        staff.id,
        staff.id,
        timestamp,
        timestamp,
      );
      if (embedSources) {
        savedEmbedSources = applyContentEmbedSources(db, id, staff.id, embedSources, false) as unknown[];
      }
    })();
    writeAuditLog({
      actorId: staff.id,
      action: "content.created",
      targetType: type,
      targetId: id,
      summary: `Created draft ${type}: ${title}`,
      request,
    });
    const record = db.prepare("SELECT * FROM catalog_content WHERE id = ?").get(id) as Record<string, unknown>;
    const response = mapContent(record);
    if (savedEmbedSources) response.embed_sources = savedEmbedSources;
    return Response.json(response, { status: 201 });
  } catch (error) {
    if (error instanceof Error && "code" in error && String(error.code).includes("CONSTRAINT_UNIQUE")) {
      return Response.json({ error: "That slug is already in use." }, { status: 409 });
    }
    return jsonError(error);
  }
}
