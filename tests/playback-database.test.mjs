import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { resolveAdminPlaybackSources } from "../src/lib/playback/database-sources.ts";
import { parseAllowedEmbedHosts, validateEmbedUrl } from "../src/lib/playback/embed-validation.ts";

test("embed URLs require HTTPS and an exact allow-listed host", () => {
  const allowed = parseAllowedEmbedHosts(" Player.Example.test, backup.example.test ");
  assert.equal(allowed.has("player.example.test"), true);
  assert.equal(
    validateEmbedUrl("https://player.example.test/embed/123", allowed),
    "https://player.example.test/embed/123",
  );
  assert.throws(() => validateEmbedUrl("http://player.example.test/embed", allowed), /HTTPS/);
  assert.throws(() => validateEmbedUrl("https://player.example.test.evil.test/embed", allowed), /not approved/);
  assert.throws(() => validateEmbedUrl("https://user:pass@player.example.test/embed", allowed), /credentials/);
});

function createPlaybackDatabase() {
  const database = new Database(":memory:");
  database.exec(`
    CREATE TABLE catalog_content (
      id TEXT PRIMARY KEY, type TEXT, anime_type TEXT, status TEXT, rights_verified INTEGER
    );
    CREATE TABLE seasons (id TEXT PRIMARY KEY, content_id TEXT, season_number INTEGER, status TEXT);
    CREATE TABLE episodes (
      id TEXT PRIMARY KEY, content_id TEXT, season_id TEXT, episode_number INTEGER, status TEXT
    );
    CREATE TABLE video_sources (
      id TEXT PRIMARY KEY, content_id TEXT, episode_id TEXT, label TEXT, provider TEXT,
      source_type TEXT, protected_reference TEXT, qualities TEXT, audio_languages TEXT,
      status TEXT, is_default INTEGER, created_at TEXT
    );
    INSERT INTO catalog_content VALUES
      ('movie-1', 'movie', '', 'published', 1),
      ('unlicensed', 'movie', '', 'published', 0),
      ('series-1', 'series', '', 'published', 1),
      ('draft-series', 'series', '', 'draft', 1);
    INSERT INTO seasons VALUES ('season-1', 'series-1', 1, 'published');
    INSERT INTO episodes VALUES
      ('episode-1', 'series-1', 'season-1', 1, 'published'),
      ('episode-2', 'series-1', 'season-1', 2, 'draft'),
      ('episode-3', 'series-1', 'season-1', 3, 'published');
  `);
  return database;
}

function insertEmbed(database, { id, contentId, episodeId = null, isDefault = 0, host = "player.example.test" }) {
  database.prepare(`
    INSERT INTO video_sources
      (id, content_id, episode_id, label, provider, source_type, protected_reference,
       qualities, audio_languages, status, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, 'embed', ?, '["1080p"]', '["en"]', 'active', ?, ?)
  `).run(id, contentId, episodeId, id, "Example Player", `https://${host}/embed/${id}`, isDefault, id);
}

test("database playback requires publication, rights, and published episode membership", () => {
  const database = createPlaybackDatabase();
  try {
    insertEmbed(database, { id: "movie-source", contentId: "movie-1", isDefault: 1 });
    insertEmbed(database, { id: "movie-backup", contentId: "movie-1" });
    insertEmbed(database, { id: "series-parent", contentId: "series-1", isDefault: 1 });
    insertEmbed(database, { id: "episode-source", contentId: "series-1", episodeId: "episode-1", isDefault: 1 });

    const movie = resolveAdminPlaybackSources(database, { contentId: "admin-movie-1", mediaType: "movie" }, "player.example.test");
    assert.equal(movie.authorized, true);
    assert.deepEqual(movie.sources.map((source) => source.id), ["admin-source-movie-source", "admin-source-movie-backup"]);
    assert.equal(movie.sources[0].isDefault, true);

    const episode = resolveAdminPlaybackSources(database, {
      contentId: "admin-series-1", mediaType: "series", season: 1, episode: 1,
    }, "player.example.test");
    assert.equal(episode.authorized, true);
    assert.equal(episode.scope, "episode");
    assert.deepEqual(episode.sources.map((source) => source.id), ["admin-source-episode-source"]);

    const fallback = resolveAdminPlaybackSources(database, {
      contentId: "admin-series-1", mediaType: "series", season: 1, episode: 3,
    }, "player.example.test");
    assert.equal(fallback.scope, "content");
    assert.deepEqual(fallback.sources.map((source) => source.id), ["admin-source-series-parent"]);

    assert.equal(resolveAdminPlaybackSources(database, {
      contentId: "admin-series-1", mediaType: "series", season: 1, episode: 2,
    }, "player.example.test").authorized, false);
    assert.equal(resolveAdminPlaybackSources(database, {
      contentId: "admin-unlicensed", mediaType: "movie",
    }, "player.example.test").authorized, false);
    assert.equal(resolveAdminPlaybackSources(database, {
      contentId: "admin-draft-series", mediaType: "series", season: 1, episode: 1,
    }, "player.example.test").authorized, false);
  } finally {
    database.close();
  }
});

test("stored embed URLs are revalidated against the current exact-host allow-list", () => {
  const database = createPlaybackDatabase();
  try {
    insertEmbed(database, { id: "movie-source", contentId: "movie-1", host: "removed.example.test" });
    assert.throws(
      () => resolveAdminPlaybackSources(database, { contentId: "admin-movie-1", mediaType: "movie" }, "player.example.test"),
      /current PLAYBACK_EMBED_HOSTS policy/,
    );
  } finally {
    database.close();
  }
});
