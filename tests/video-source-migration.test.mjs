import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { migrateVideoSources } from "../src/lib/admin/video-source-migration.ts";

function createLegacyDatabase(withDefaultColumn = false) {
  const database = new Database(":memory:");
  database.pragma("foreign_keys = ON");
  const defaultColumn = withDefaultColumn ? "is_default INTEGER NOT NULL DEFAULT 0," : "";
  database.exec(`
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
    CREATE TABLE staff_users (id TEXT PRIMARY KEY);
    CREATE TABLE catalog_content (id TEXT PRIMARY KEY);
    CREATE TABLE episodes (id TEXT PRIMARY KEY);
    CREATE TABLE video_sources (
      id TEXT PRIMARY KEY,
      content_id TEXT NOT NULL REFERENCES catalog_content(id) ON DELETE CASCADE,
      episode_id TEXT REFERENCES episodes(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      provider TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK (source_type IN ('hosted_file', 'approved_provider', 'hls', 'dash')),
      protected_reference TEXT NOT NULL,
      qualities TEXT NOT NULL DEFAULT '[]',
      audio_languages TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'inactive' CHECK (status IN ('active', 'inactive', 'processing', 'failed')),
      ${defaultColumn}
      created_by TEXT NOT NULL REFERENCES staff_users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO staff_users (id) VALUES ('staff-1');
    INSERT INTO catalog_content (id) VALUES ('content-1');
    INSERT INTO video_sources
      (id, content_id, label, provider, source_type, protected_reference, qualities,
       audio_languages, status, created_by, created_at, updated_at)
    VALUES ('legacy-1', 'content-1', 'Legacy source', 'Hosted', 'hosted_file',
      'private/storage/key', '["720p"]', '["en"]', 'active', 'staff-1', 'created', 'updated');
  `);
  return database;
}

test("video source migration preserves existing records and enables embed defaults", () => {
  const database = createLegacyDatabase();
  try {
    migrateVideoSources(database, "migration-time");

    const legacy = database.prepare("SELECT * FROM video_sources WHERE id = 'legacy-1'").get();
    assert.equal(legacy.content_id, "content-1");
    assert.equal(legacy.source_type, "hosted_file");
    assert.equal(legacy.protected_reference, "private/storage/key");
    assert.equal(legacy.status, "active");
    assert.equal(legacy.is_default, 0);

    database.prepare(`
      INSERT INTO video_sources
        (id, content_id, label, provider, source_type, protected_reference, status,
         is_default, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'embed', ?, 'active', 1, ?, 'now', 'now')
    `).run("embed-1", "content-1", "Main", "Player", "https://player.example.test/embed", "staff-1");

    assert.throws(() => database.prepare(`
      INSERT INTO video_sources
        (id, content_id, label, provider, source_type, protected_reference, status,
         is_default, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'embed', ?, 'active', 1, ?, 'now', 'now')
    `).run("embed-2", "content-1", "Backup", "Player", "https://player.example.test/other", "staff-1"), /UNIQUE constraint failed/);

    const versions = database.prepare("SELECT version FROM schema_migrations ORDER BY version").all();
    assert.deepEqual(versions, [{ version: 3 }]);
  } finally {
    database.close();
  }
});

test("migration retains only one valid default per source scope when repairing a partial schema", () => {
  const database = createLegacyDatabase(true);
  try {
    database.prepare(`
      INSERT INTO video_sources
        (id, content_id, label, provider, source_type, protected_reference, status,
         is_default, created_by, created_at, updated_at)
      VALUES ('legacy-2', 'content-1', 'Second source', 'Hosted', 'hosted_file',
        'private/second', 'active', 1, 'staff-1', 'later', 'later')
    `).run();
    database.prepare("UPDATE video_sources SET is_default = 1 WHERE id = 'legacy-1'").run();

    migrateVideoSources(database, "migration-time");

    const defaultSources = database.prepare(
      "SELECT id FROM video_sources WHERE is_default = 1",
    ).all();
    assert.deepEqual(defaultSources, [{ id: "legacy-1" }]);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM video_sources").get().count, 2);
  } finally {
    database.close();
  }
});
