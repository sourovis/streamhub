import type Database from "better-sqlite3";

type VideoSourceDatabase = Pick<Database.Database, "exec" | "prepare" | "pragma" | "transaction">;

type TableColumn = { name: string };
type TableDefinition = { sql: string | null };

export function migrateVideoSources(database: VideoSourceDatabase, appliedAt: string) {
  const columns = database.pragma("table_info(video_sources)") as TableColumn[];
  const table = database
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'video_sources'")
    .get() as TableDefinition | undefined;
  const hasDefaultColumn = columns.some((column) => column.name === "is_default");
  const supportsEmbeds = /'embed'/.test(table?.sql ?? "");

  const migrate = database.transaction(() => {
    if (!hasDefaultColumn || !supportsEmbeds) {
      const defaultExpression = hasDefaultColumn
        ? `CASE WHEN status = 'active' AND id = (
             SELECT current_default.id FROM video_sources AS current_default
             WHERE current_default.content_id = video_sources.content_id
               AND COALESCE(current_default.episode_id, '') = COALESCE(video_sources.episode_id, '')
               AND current_default.is_default = 1 AND current_default.status = 'active'
             ORDER BY current_default.created_at, current_default.id LIMIT 1
           ) THEN 1 ELSE 0 END`
        : "0";
      database.exec(`
        CREATE TABLE video_sources_migrating (
          id TEXT PRIMARY KEY,
          content_id TEXT NOT NULL REFERENCES catalog_content(id) ON DELETE CASCADE,
          episode_id TEXT REFERENCES episodes(id) ON DELETE CASCADE,
          label TEXT NOT NULL,
          provider TEXT NOT NULL,
          source_type TEXT NOT NULL CHECK (source_type IN ('hosted_file', 'approved_provider', 'hls', 'dash', 'embed')),
          protected_reference TEXT NOT NULL,
          qualities TEXT NOT NULL DEFAULT '[]',
          audio_languages TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'inactive'
            CHECK (status IN ('active', 'inactive', 'processing', 'failed')),
          is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1) AND (is_default = 0 OR status = 'active')),
          created_by TEXT NOT NULL REFERENCES staff_users(id),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      database.exec(`
        INSERT INTO video_sources_migrating
          (id, content_id, episode_id, label, provider, source_type, protected_reference,
           qualities, audio_languages, status, is_default, created_by, created_at, updated_at)
        SELECT id, content_id, episode_id, label, provider, source_type, protected_reference,
          qualities, audio_languages, status, ${defaultExpression},
          created_by, created_at, updated_at
        FROM video_sources;
      `);
      database.exec("DROP TABLE video_sources; ALTER TABLE video_sources_migrating RENAME TO video_sources;");
    }

    database.exec(`
      CREATE INDEX IF NOT EXISTS video_sources_content_scope
        ON video_sources(content_id, episode_id, status);
      CREATE UNIQUE INDEX IF NOT EXISTS video_sources_single_default_scope
        ON video_sources(content_id, COALESCE(episode_id, ''))
        WHERE is_default = 1;
    `);
    database.prepare("INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (3, ?)").run(appliedAt);
  });
  migrate();
}
