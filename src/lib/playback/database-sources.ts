import type Database from "better-sqlite3";
import { PlaybackConfigurationError, type PlaybackLookup, type PlaybackSource } from "./config.ts";
import { parseAllowedEmbedHosts, validateEmbedUrl } from "./embed-validation.ts";

type CatalogRow = {
  id: string;
  type: "movie" | "series" | "anime";
  anime_type: string;
  status: string;
  rights_verified: number;
};

type SourceRow = {
  id: string;
  label: string;
  provider: string;
  protected_reference: string;
  qualities: string;
  audio_languages: string;
  is_default: number;
};

export type AdminPlaybackResolution = {
  authorized: boolean;
  scope: "episode" | "content" | null;
  sources: PlaybackSource[];
};

function firstString(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.find((entry): entry is string => typeof entry === "string") : undefined;
  } catch {
    return undefined;
  }
}

function sourcesForScope(
  database: Database.Database,
  contentId: string,
  episodeId: string | null,
  allowedHosts: ReadonlySet<string>,
) {
  const rows = database.prepare(
    `SELECT id, label, provider, protected_reference, qualities, audio_languages, is_default
     FROM video_sources
     WHERE content_id = ? AND episode_id IS ? AND source_type = 'embed' AND status = 'active'
     ORDER BY is_default DESC, created_at ASC, id ASC`,
  ).all(contentId, episodeId) as SourceRow[];

  return rows.map((row) => {
    let url: string;
    try {
      url = validateEmbedUrl(row.protected_reference, allowedHosts);
    } catch {
      throw new PlaybackConfigurationError(
        "A stored embed source is invalid under the current PLAYBACK_EMBED_HOSTS policy.",
      );
    }
    const quality = firstString(row.qualities);
    const language = firstString(row.audio_languages);

    return {
      id: `admin-source-${row.id}`,
      label: row.label,
      provider: row.provider,
      kind: "embed" as const,
      url,
      ...(quality ? { quality } : {}),
      ...(language ? { language } : {}),
      ...(row.is_default ? { isDefault: true } : {}),
    };
  });
}

export function resolveAdminPlaybackSources(
  database: Database.Database,
  lookup: PlaybackLookup,
  embedHosts: string | undefined,
): AdminPlaybackResolution | null {
  if (!lookup.contentId.startsWith("admin-")) return null;

  const contentId = lookup.contentId.slice("admin-".length);
  const content = database.prepare(
    "SELECT id, type, anime_type, status, rights_verified FROM catalog_content WHERE id = ?",
  ).get(contentId) as CatalogRow | undefined;
  if (!content) return { authorized: false, scope: null, sources: [] };

  const isMovie = content.type === "movie" || (content.type === "anime" && content.anime_type.toLowerCase() === "film");
  if (
    (lookup.mediaType === "movie") !== isMovie ||
    content.status !== "published" ||
    !content.rights_verified
  ) {
    return { authorized: false, scope: null, sources: [] };
  }

  let episodeId: string | null = null;
  if (!isMovie) {
    if (lookup.season === undefined || lookup.episode === undefined) {
      return { authorized: false, scope: null, sources: [] };
    }
    const episode = database.prepare(
      `SELECT e.id FROM episodes e
       LEFT JOIN seasons s ON s.id = e.season_id
       WHERE e.content_id = ? AND e.episode_number = ?
         AND COALESCE(s.season_number, 1) = ?
         AND e.status = 'published'
         AND (s.id IS NULL OR s.status != 'archived')
       LIMIT 1`,
    ).get(contentId, lookup.episode, lookup.season) as { id: string } | undefined;
    if (!episode) return { authorized: false, scope: null, sources: [] };
    episodeId = episode.id;
  }

  const allowedHosts = parseAllowedEmbedHosts(embedHosts);
  if (episodeId) {
    const episodeSources = sourcesForScope(database, contentId, episodeId, allowedHosts);
    if (episodeSources.length) {
      return { authorized: true, scope: "episode", sources: episodeSources };
    }
  }

  return {
    authorized: true,
    scope: "content",
    sources: sourcesForScope(database, contentId, null, allowedHosts),
  };
}
