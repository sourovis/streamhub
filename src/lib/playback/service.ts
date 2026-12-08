import "server-only";

import {
  getContentPlaybackSourcesFromConfig,
  getPlaybackSourcesFromConfig,
  type PlaybackLookup,
  type PlaybackSource,
} from "./config";
import { db } from "@/lib/admin/database";
import { resolveAdminPlaybackSources } from "./database-sources";

function mergeSources(...groups: PlaybackSource[][]) {
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();
  const sources: PlaybackSource[] = [];
  for (const source of groups.flat()) {
    if (seenUrls.has(source.url) || seenIds.has(source.id)) continue;
    seenUrls.add(source.url);
    seenIds.add(source.id);
    sources.push(source);
  }
  return sources.sort((left, right) => Number(Boolean(right.isDefault)) - Number(Boolean(left.isDefault)));
}

export function getPlaybackSources(lookup: PlaybackLookup): PlaybackSource[] {
  const config = process.env.PLAYBACK_SOURCES_JSON;
  const hosts = process.env.PLAYBACK_EMBED_HOSTS;
  const exactSources = getPlaybackSourcesFromConfig(config, hosts, lookup);

  const adminResolution = resolveAdminPlaybackSources(db, lookup, hosts);
  if (adminResolution) {
    if (!adminResolution.authorized) return [];
    if (adminResolution.scope === "episode") {
      return mergeSources(adminResolution.sources, exactSources);
    }
    if (exactSources.length && lookup.mediaType === "series") return mergeSources(exactSources);
    return mergeSources(
      adminResolution.sources,
      exactSources,
      getContentPlaybackSourcesFromConfig(config, hosts, lookup),
    );
  }

  if (exactSources.length) return mergeSources(exactSources);
  return mergeSources(getContentPlaybackSourcesFromConfig(config, hosts, lookup));
}
