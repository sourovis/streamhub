import { AdminError, nowIso, requireSameOrigin, requireStaffPermission } from "@/lib/admin/auth";
import { writeAuditLog } from "@/lib/admin/audit";
import { db } from "@/lib/admin/database";
import { jsonError, optionalBoolean, optionalInteger, optionalMediaUrl, optionalString, optionalStringArray, readJsonObject, requireString } from "@/lib/admin/http";

type RouteContext = { params: Promise<{ id: string }> };

function encodeContent(row: Record<string, unknown>) {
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

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    await requireStaffPermission("catalog.view");
    const { id } = await params;
    const record = db.prepare("SELECT * FROM catalog_content WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    if (!record) throw new AdminError("Content not found.", 404);
    return Response.json(encodeContent(record));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    requireSameOrigin(request);
    const staff = await requireStaffPermission("catalog.update");
    const { id } = await params;
    const current = db.prepare("SELECT * FROM catalog_content WHERE id = ?").get(id) as
      | Record<string, unknown>
      | undefined;
    if (!current) throw new AdminError("Content not found.", 404);
    if (current.status === "archived") throw new AdminError("Archived content cannot be edited.", 409);

    const body = await readJsonObject(request);
    const currentRightsVerified = Boolean(current.rights_verified);
    const requestedRightsVerified = optionalBoolean(body.rights_verified, "Rights verified");
    if (
      requestedRightsVerified !== currentRightsVerified &&
      !staff.permissions.includes("content.approve")
    ) {
      throw new AdminError("Only an authorized reviewer can change content rights verification.", 403);
    }
    const fields: Record<string, unknown> = {
      title: requireString(body.title, "Title", 200),
      slug: requireString(body.slug, "Slug", 180).toLowerCase(),
      original_title: optionalString(body.original_title, "Original title", 200),
      description: optionalString(body.description, "Description", 5000),
      poster_url: optionalMediaUrl(body.poster_url, "Poster URL", 2000),
      backdrop_url: optionalMediaUrl(body.backdrop_url, "Backdrop URL", 2000),
      thumbnail_url: optionalMediaUrl(body.thumbnail_url, "Thumbnail URL", 2000),
      release_year: optionalInteger(body.release_year, "Release year", 1888, 2200),
      runtime_minutes: optionalInteger(body.runtime_minutes, "Runtime", 1, 2000),
      genres: JSON.stringify(optionalStringArray(body.genres, "Genres")),
      tags: JSON.stringify(optionalStringArray(body.tags, "Tags")),
      content_rating: optionalString(body.content_rating, "Content rating", 30),
      country: optionalString(body.country, "Country", 100),
      language: optionalString(body.language, "Language", 50),
      audio_languages: JSON.stringify(optionalStringArray(body.audio_languages, "Audio languages")),
      subtitle_languages: JSON.stringify(optionalStringArray(body.subtitle_languages, "Subtitle languages")),
      anime_type: optionalString(body.anime_type, "Anime type", 30),
      rights_verified: Number(requestedRightsVerified),
      featured: Number(optionalBoolean(body.featured, "Featured")),
      trending: Number(optionalBoolean(body.trending, "Trending")),
    };
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(fields.slug))) {
      throw new AdminError("Slug may contain lowercase letters, numbers, and single hyphens.", 400);
    }
    const before = encodeContent(current);
    const assignments = Object.keys(fields).map((field) => `${field} = @${field}`).join(", ");
    try {
      db.prepare(
        `UPDATE catalog_content SET ${assignments}, updated_by = @updated_by, updated_at = @updated_at
         WHERE id = @id`,
      ).run({ ...fields, updated_by: staff.id, updated_at: nowIso(), id });
    } catch (error) {
      if (error instanceof Error && "code" in error && String(error.code).includes("CONSTRAINT_UNIQUE")) {
        throw new AdminError("That slug is already in use.", 409);
      }
      throw error;
    }
    const after = db.prepare("SELECT * FROM catalog_content WHERE id = ?").get(id) as Record<string, unknown>;
    writeAuditLog({
      actorId: staff.id,
      action: "content.updated",
      targetType: String(current.type),
      targetId: id,
      summary: `Updated ${current.type}: ${current.title}`,
      details: { before, after: encodeContent(after) },
      request,
    });
    return Response.json(encodeContent(after));
  } catch (error) {
    return jsonError(error);
  }
}
