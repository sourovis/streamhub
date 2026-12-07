import "server-only";

import {
  getPlaybackSourcesFromConfig,
  type PlaybackLookup,
  type PlaybackSource,
} from "./config";

export function getPlaybackSources(lookup: PlaybackLookup): PlaybackSource[] {
  return getPlaybackSourcesFromConfig(
    process.env.PLAYBACK_SOURCES_JSON,
    process.env.PLAYBACK_EMBED_HOSTS,
    lookup,
  );
}
