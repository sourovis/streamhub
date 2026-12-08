import test from "node:test";
import assert from "node:assert/strict";
import {
  getContentPlaybackSourcesFromConfig,
  getPlaybackSourcesFromConfig,
} from "../src/lib/playback/config.ts";

const contentId = "tmdb-movie-1300968";

test("configured direct and embed sources match an exact title and episode", () => {
  const config = JSON.stringify([
    {
      contentId,
      mediaType: "movie",
      sources: [
        { id: "main", label: "Main", kind: "hls", url: "https://media.example.test/film.m3u8", quality: "1080p" },
        { id: "backup", label: "Backup", kind: "embed", url: "https://player.example.test/embed/film" },
      ],
    },
  ]);
  const sources = getPlaybackSourcesFromConfig(
    config,
    "player.example.test",
    { contentId, mediaType: "movie" },
  );
  assert.deepEqual(sources.map((source) => source.kind), ["hls", "embed"]);
  assert.equal(sources[0].quality, "1080p");
  assert.deepEqual(getPlaybackSourcesFromConfig(
    config,
    "player.example.test",
    { contentId: "tmdb-movie-999", mediaType: "movie" },
  ), []);
});

test("direct playback URLs must be HTTPS and embeds must use an allowed host", () => {
  const insecure = JSON.stringify([{
    contentId,
    mediaType: "movie",
    sources: [{ id: "bad", label: "Bad", kind: "mp4", url: "http://media.example.test/film.mp4" }],
  }]);
  assert.throws(() => getPlaybackSourcesFromConfig(insecure, "", { contentId, mediaType: "movie" }), /HTTPS/);

  const unapprovedEmbed = JSON.stringify([{
    contentId,
    mediaType: "movie",
    sources: [{ id: "bad", label: "Bad", kind: "embed", url: "https://untrusted.example.test/player" }],
  }]);
  assert.throws(() => getPlaybackSourcesFromConfig(unapprovedEmbed, "player.example.test", { contentId, mediaType: "movie" }), /not allow-listed/);
});

test("series playback configuration requires an exact season and episode", () => {
  const config = JSON.stringify([{
    contentId: "tmdb-tv-123",
    mediaType: "series",
    season: 2,
    episode: 4,
    sources: [{ id: "episode-4", label: "Episode 4", kind: "mp4", url: "https://media.example.test/episode.mp4" }],
  }]);
  assert.equal(getPlaybackSourcesFromConfig(config, "", {
    contentId: "tmdb-tv-123",
    mediaType: "series",
    season: 2,
    episode: 4,
  }).length, 1);
  assert.deepEqual(getPlaybackSourcesFromConfig(config, "", {
    contentId: "tmdb-tv-123",
    mediaType: "series",
    season: 1,
    episode: 4,
  }), []);
  assert.throws(() => getPlaybackSourcesFromConfig(JSON.stringify([{
    contentId: "tmdb-tv-123",
    mediaType: "series",
    season: 2,
    sources: [],
  }]), "", {
    contentId: "tmdb-tv-123",
    mediaType: "series",
    season: 2,
    episode: 4,
  }), /both season and episode/);
});

test("content-level series sources remain available as episode fallbacks", () => {
  const config = JSON.stringify([{
    contentId: "tmdb-tv-123",
    mediaType: "series",
    sources: [{
      id: "series-default",
      label: "Main server",
      provider: "Licensed partner",
      kind: "embed",
      url: "https://player.example.test/show",
      isDefault: true,
    }],
  }]);
  const lookup = { contentId: "tmdb-tv-123", mediaType: "series", season: 1, episode: 2 };
  assert.deepEqual(getPlaybackSourcesFromConfig(config, "player.example.test", lookup), []);
  const fallback = getContentPlaybackSourcesFromConfig(config, "player.example.test", lookup);
  assert.equal(fallback[0].isDefault, true);
  assert.equal(fallback[0].provider, "Licensed partner");
});
