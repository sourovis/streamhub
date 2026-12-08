export type PlaybackKind = "hls" | "dash" | "mp4" | "embed";
export type PlaybackMediaType = "movie" | "series";

export type PlaybackSource = {
  id: string;
  label: string;
  kind: PlaybackKind;
  url: string;
  provider?: string;
  quality?: string;
  language?: string;
  isDefault?: boolean;
};

export type PlaybackLookup = {
  contentId: string;
  mediaType: PlaybackMediaType;
  season?: number;
  episode?: number;
};

type PlaybackEntry = PlaybackLookup & {
  sources: PlaybackSource[];
};

export class PlaybackConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlaybackConfigurationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readPositiveInteger(value: unknown, name: string) {
  if (!Number.isInteger(value) || Number(value) < 1) {
    throw new PlaybackConfigurationError(`Playback ${name} must be a positive integer.`);
  }
  return Number(value);
}

function parseSource(value: unknown, allowedEmbedHosts: Set<string>): PlaybackSource {
  if (!isRecord(value)) {
    throw new PlaybackConfigurationError("Every playback source must be an object.");
  }

  const { id, label, kind, url, provider, quality, language, isDefault } = value;
  if (
    typeof id !== "string" || !id.trim() || id.length > 100 ||
    typeof label !== "string" || !label.trim() || label.length > 100 ||
    typeof url !== "string" || url.length > 4096 ||
    (kind !== "hls" && kind !== "dash" && kind !== "mp4" && kind !== "embed") ||
    (provider !== undefined && (typeof provider !== "string" || provider.length > 100)) ||
    (quality !== undefined && (typeof quality !== "string" || quality.length > 30)) ||
    (language !== undefined && (typeof language !== "string" || language.length > 35)) ||
    (isDefault !== undefined && typeof isDefault !== "boolean")
  ) {
    throw new PlaybackConfigurationError("A playback source has invalid fields.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new PlaybackConfigurationError("Playback source URLs must be valid absolute HTTPS URLs.");
  }
  if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
    throw new PlaybackConfigurationError("Playback source URLs must use HTTPS and cannot include credentials.");
  }
  if (kind === "embed" && !allowedEmbedHosts.has(parsedUrl.hostname.toLowerCase())) {
    throw new PlaybackConfigurationError(`Embed host "${parsedUrl.hostname}" is not allow-listed.`);
  }

  return {
    id: id.trim(),
    label: label.trim(),
    kind,
    url: parsedUrl.toString(),
    ...(provider ? { provider: provider.trim() } : {}),
    ...(quality ? { quality } : {}),
    ...(language ? { language } : {}),
    ...(isDefault ? { isDefault: true } : {}),
  };
}

function parseEntry(value: unknown, allowedEmbedHosts: Set<string>): PlaybackEntry {
  if (!isRecord(value)) {
    throw new PlaybackConfigurationError("Every playback entry must be an object.");
  }
  const { contentId, mediaType, season, episode, sources } = value;
  if (
    typeof contentId !== "string" || !contentId.trim() || contentId.length > 200 ||
    (mediaType !== "movie" && mediaType !== "series") ||
    (mediaType === "movie" && (season !== undefined || episode !== undefined)) ||
    !Array.isArray(sources)
  ) {
    throw new PlaybackConfigurationError("A playback entry has invalid fields.");
  }

  if (mediaType === "series" && ((season === undefined) !== (episode === undefined))) {
    throw new PlaybackConfigurationError("Series playback entries must specify both season and episode.");
  }

  const entry: PlaybackEntry = {
    contentId: contentId.trim(),
    mediaType,
    sources: sources.map((source) => parseSource(source, allowedEmbedHosts)),
  };
  if (season !== undefined && episode !== undefined) {
    entry.season = readPositiveInteger(season, "season");
    entry.episode = readPositiveInteger(episode, "episode");
  }
  return entry;
}

export function getPlaybackSourcesFromConfig(
  config: string | undefined,
  embedHosts: string | undefined,
  lookup: PlaybackLookup,
): PlaybackSource[] {
  if (!config?.trim()) return [];

  let parsedConfig: unknown;
  try {
    parsedConfig = JSON.parse(config);
  } catch {
    throw new PlaybackConfigurationError("PLAYBACK_SOURCES_JSON must contain valid JSON.");
  }
  if (!Array.isArray(parsedConfig)) {
    throw new PlaybackConfigurationError("PLAYBACK_SOURCES_JSON must be a JSON array.");
  }

  const allowedEmbedHosts = new Set(
    (embedHosts || "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
  const entries = parsedConfig.map((entry) => parseEntry(entry, allowedEmbedHosts));
  const match = entries.find((entry) =>
    entry.contentId === lookup.contentId &&
    entry.mediaType === lookup.mediaType &&
    entry.season === lookup.season &&
    entry.episode === lookup.episode
  );
  return match?.sources ?? [];
}

export function getContentPlaybackSourcesFromConfig(
  config: string | undefined,
  embedHosts: string | undefined,
  lookup: PlaybackLookup,
): PlaybackSource[] {
  if (lookup.mediaType !== "series" || lookup.season === undefined || lookup.episode === undefined) return [];
  if (!config?.trim()) return [];

  let parsedConfig: unknown;
  try {
    parsedConfig = JSON.parse(config);
  } catch {
    throw new PlaybackConfigurationError("PLAYBACK_SOURCES_JSON must contain valid JSON.");
  }
  if (!Array.isArray(parsedConfig)) {
    throw new PlaybackConfigurationError("PLAYBACK_SOURCES_JSON must be a JSON array.");
  }

  const allowedEmbedHosts = new Set(
    (embedHosts || "")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
  const entries = parsedConfig.map((entry) => parseEntry(entry, allowedEmbedHosts));
  const match = entries.find((entry) =>
    entry.contentId === lookup.contentId &&
    entry.mediaType === lookup.mediaType &&
    entry.season === undefined &&
    entry.episode === undefined
  );
  return match?.sources ?? [];
}
