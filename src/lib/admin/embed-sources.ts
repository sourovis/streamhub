import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { AdminError } from "./errors.ts";
import { parseAllowedEmbedHosts, validateEmbedUrl } from "../playback/embed-validation.ts";

export type ContentEmbedSource = {
  id?: string;
  label: string;
  provider: string;
  url: string;
  quality: string;
  language: string;
  status: "active" | "inactive" | "processing" | "failed";
  is_default: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function stringField(value: unknown, label: string, maximum: number, required = false) {
  if (typeof value !== "string" || value.length > maximum || (required && !value.trim())) {
    throw new AdminError(`${label} is invalid.`, 400);
  }
  return value.trim();
}

export function parseContentEmbedSources(value: unknown): ContentEmbedSource[] {
  if (!Array.isArray(value) || value.length > 25) {
    throw new AdminError("Embed sources must be a list of at most 25 entries.", 400);
  }

  const allowedHosts = parseAllowedEmbedHosts(process.env.PLAYBACK_EMBED_HOSTS);
  const ids = new Set<string>();
  const sources = value.map((entry) => {
    if (!isRecord(entry)) throw new AdminError("Every embed source must be an object.", 400);
    const id = entry.id === undefined ? undefined : stringField(entry.id, "Embed source ID", 100, true);
    if (id && ids.has(id)) throw new AdminError("Embed source IDs must be unique.", 400);
    if (id) ids.add(id);
    const requestedStatus = entry.status === undefined ? "inactive" : entry.status;
    if (
      requestedStatus !== "active" &&
      requestedStatus !== "inactive" &&
      requestedStatus !== "processing" &&
      requestedStatus !== "failed"
    ) {
      throw new AdminError("Embed source status is invalid.", 400);
    }
    const status: ContentEmbedSource["status"] = requestedStatus;
    const isDefault = entry.is_default === undefined ? false : entry.is_default;
    if (typeof isDefault !== "boolean" || (isDefault && status !== "active")) {
      throw new AdminError("A default embed source must be active.", 400);
    }

    let url: string;
    try {
      url = validateEmbedUrl(stringField(entry.url, "Embed URL", 2048, true), allowedHosts);
    } catch (error) {
      if (error instanceof Error) throw new AdminError(error.message, 400);
      throw error;
    }

    return {
      ...(id ? { id } : {}),
      label: stringField(entry.label, "Embed label", 100, true),
      provider: stringField(entry.provider, "Embed provider", 100, true),
      url,
      quality: stringField(entry.quality ?? "", "Embed quality", 30),
      language: stringField(entry.language ?? "", "Embed language", 35),
      status,
      is_default: isDefault,
    };
  });
  if (sources.filter((source) => source.is_default).length > 1) {
    throw new AdminError("Only one embed source can be the default.", 400);
  }
  return sources;
}

export function applyContentEmbedSources(
  database: Database.Database,
  contentId: string,
  staffId: string,
  sources: ContentEmbedSource[],
  transactional = true,
) {
  const apply = () => {
    const current = database.prepare(
      "SELECT rights_verified, status FROM catalog_content WHERE id = ?",
    ).get(contentId) as { rights_verified: number; status: string } | undefined;
    if (!current) throw new AdminError("Content not found.", 404);
    if (current.status === "archived") throw new AdminError("Archived content cannot have playback sources.", 409);
    if (sources.length && !current.rights_verified) {
      throw new AdminError("Verify distribution rights before adding playback sources.", 400);
    }

    const existing = database.prepare(
      `SELECT id FROM video_sources
       WHERE content_id = ? AND episode_id IS NULL AND source_type = 'embed'`,
    ).all(contentId) as Array<{ id: string }>;
    const existingIds = new Set(existing.map((source) => source.id));
    for (const source of sources) {
      if (source.id && !existingIds.has(source.id)) {
        throw new AdminError("An embed source does not belong to this content.", 400);
      }
    }

    if (sources.some((source) => source.is_default)) {
      database.prepare(
        "UPDATE video_sources SET is_default = 0 WHERE content_id = ? AND episode_id IS NULL",
      ).run(contentId);
    }

    const retainedIds = new Set<string>();
    for (const source of sources) {
      const id = source.id || randomUUID();
      retainedIds.add(id);
      if (source.status === "active" && source.is_default) {
        database.prepare(
          "UPDATE video_sources SET is_default = 0 WHERE content_id = ? AND episode_id IS NULL",
        ).run(contentId);
      }
      database.prepare(
        `INSERT INTO video_sources
          (id, content_id, episode_id, label, provider, source_type, protected_reference,
           qualities, audio_languages, status, is_default, created_by, created_at, updated_at)
         VALUES (?, ?, NULL, ?, ?, 'embed', ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT(id) DO UPDATE SET label = excluded.label, provider = excluded.provider,
           protected_reference = excluded.protected_reference, qualities = excluded.qualities,
           audio_languages = excluded.audio_languages, status = excluded.status,
           is_default = excluded.is_default, updated_at = CURRENT_TIMESTAMP`,
      ).run(
        id,
        contentId,
        source.label,
        source.provider,
        source.url,
        JSON.stringify(source.quality ? [source.quality] : []),
        JSON.stringify(source.language ? [source.language] : []),
        source.status,
        Number(source.is_default),
        staffId,
      );
    }

    for (const source of existing) {
      if (!retainedIds.has(source.id)) {
        database.prepare("DELETE FROM video_sources WHERE id = ?").run(source.id);
      }
    }

    return database.prepare(
      `SELECT id, label, provider, protected_reference AS url, qualities, audio_languages,
        status, is_default
       FROM video_sources WHERE content_id = ? AND episode_id IS NULL AND source_type = 'embed'
       ORDER BY is_default DESC, created_at ASC, id ASC`,
    ).all(contentId).map((row) => {
      const record = row as Record<string, unknown>;
      return {
        id: record.id,
        label: record.label,
        provider: record.provider,
        url: record.url,
        quality: JSON.parse(String(record.qualities || "[]"))[0] || "",
        language: JSON.parse(String(record.audio_languages || "[]"))[0] || "",
        status: record.status,
        is_default: Boolean(record.is_default),
      };
    });
  };

  return transactional ? database.transaction(apply)() : apply();
}
