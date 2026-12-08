import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { applyContentEmbedSources, parseContentEmbedSources } from "../src/lib/admin/embed-sources.ts";

function createDatabase(rightsVerified = 1) {
  const database = new Database(":memory:");
  database.exec(`
    CREATE TABLE staff_users (id TEXT PRIMARY KEY);
    CREATE TABLE catalog_content (id TEXT PRIMARY KEY, rights_verified INTEGER, status TEXT);
    CREATE TABLE video_sources (
      id TEXT PRIMARY KEY, content_id TEXT NOT NULL, episode_id TEXT, label TEXT NOT NULL,
      provider TEXT NOT NULL, source_type TEXT NOT NULL, protected_reference TEXT NOT NULL,
      qualities TEXT NOT NULL, audio_languages TEXT NOT NULL, status TEXT NOT NULL,
      is_default INTEGER NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX video_sources_single_default_scope
      ON video_sources(content_id, COALESCE(episode_id, '')) WHERE is_default = 1;
    INSERT INTO staff_users VALUES ('staff-1');
    INSERT INTO catalog_content VALUES ('content-1', ${rightsVerified}, 'draft');
    INSERT INTO video_sources
      VALUES ('hls-1', 'content-1', NULL, 'Direct stream', 'Host', 'hls',
        'private/key', '[]', '[]', 'inactive', 0, 'staff-1', 'created', 'updated');
  `);
  return database;
}

function withAllowedHosts(callback) {
  const previous = process.env.PLAYBACK_EMBED_HOSTS;
  process.env.PLAYBACK_EMBED_HOSTS = "player.example.test";
  try {
    callback();
  } finally {
    if (previous === undefined) delete process.env.PLAYBACK_EMBED_HOSTS;
    else process.env.PLAYBACK_EMBED_HOSTS = previous;
  }
}

test("content embed source synchronization preserves IDs and only deletes content-level embeds", () => {
  withAllowedHosts(() => {
    const database = createDatabase();
    try {
      const initial = parseContentEmbedSources([
        {
          label: "Main", provider: "Player", url: "https://player.example.test/embed/main",
          quality: "1080p", language: "en", status: "active", is_default: true,
        },
        {
          label: "Backup", provider: "Player", url: "https://player.example.test/embed/backup",
          status: "inactive",
        },
      ]);
      const created = applyContentEmbedSources(database, "content-1", "staff-1", initial);
      assert.equal(created.length, 2);
      assert.equal(created[0].is_default, true);
      const mainId = created.find((source) => source.label === "Main").id;

      const updated = parseContentEmbedSources([{
        id: mainId, label: "Main updated", provider: "Player", url: "https://player.example.test/embed/updated",
        quality: "720p", language: "en", status: "active", is_default: true,
      }]);
      const saved = applyContentEmbedSources(database, "content-1", "staff-1", updated);
      assert.equal(saved.length, 1);
      assert.equal(saved[0].id, mainId);
      assert.equal(saved[0].label, "Main updated");
      assert.equal(database.prepare("SELECT COUNT(*) AS count FROM video_sources WHERE source_type = 'hls'").get().count, 1);

      assert.deepEqual(applyContentEmbedSources(database, "content-1", "staff-1", []), []);
      assert.equal(database.prepare("SELECT COUNT(*) AS count FROM video_sources WHERE source_type = 'hls'").get().count, 1);
    } finally {
      database.close();
    }
  });
});

test("embed source parsing rejects multiple defaults and unverified rights block additions", () => {
  withAllowedHosts(() => {
    assert.throws(() => parseContentEmbedSources([
      { label: "One", provider: "P", url: "https://player.example.test/1", status: "active", is_default: true },
      { label: "Two", provider: "P", url: "https://player.example.test/2", status: "active", is_default: true },
    ]), /Only one embed source/);

    const database = createDatabase(0);
    try {
      const sources = parseContentEmbedSources([{
        label: "One", provider: "P", url: "https://player.example.test/1", status: "inactive",
      }]);
      assert.throws(
        () => applyContentEmbedSources(database, "content-1", "staff-1", sources),
        /Verify distribution rights/,
      );
      assert.equal(database.prepare("SELECT COUNT(*) AS count FROM video_sources WHERE source_type = 'embed'").get().count, 0);
    } finally {
      database.close();
    }
  });
});
