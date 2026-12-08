import "server-only";

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { permissionKeys, roleNames, rolePermissions } from "./permissions";
import { migrateVideoSources } from "./video-source-migration";

const databasePath = path.resolve(
  process.env.ADMIN_DB_PATH || path.join(process.cwd(), "data", "streamhub-admin.sqlite"),
);
mkdirSync(path.dirname(databasePath), { recursive: true });

type AdminDatabase = InstanceType<typeof Database>;
const globalForAdmin = globalThis as typeof globalThis & { streamhubAdminDb?: AdminDatabase };

export const db =
  globalForAdmin.streamhubAdminDb ??
  new Database(databasePath, {
    timeout: 5000,
  });

if (process.env.NODE_ENV !== "production") globalForAdmin.streamhubAdminDb = db;

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS permissions (
    key TEXT PRIMARY KEY,
    description TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS role_permissions (
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_key TEXT NOT NULL REFERENCES permissions(key) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_key)
  );
  CREATE TABLE IF NOT EXISTS staff_users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role_id TEXT NOT NULL REFERENCES roles(id),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT
  );
  CREATE TABLE IF NOT EXISTS staff_sessions (
    token_hash TEXT PRIMARY KEY,
    staff_id TEXT NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS staff_sessions_staff_id ON staff_sessions(staff_id);
  CREATE TABLE IF NOT EXISTS login_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ip_hash TEXT NOT NULL,
    attempted_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS login_attempts_ip_time ON login_attempts(ip_hash, attempted_at);
  CREATE TABLE IF NOT EXISTS catalog_content (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('movie', 'series', 'anime')),
    title TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
    original_title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    poster_url TEXT NOT NULL DEFAULT '',
    backdrop_url TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT NOT NULL DEFAULT '',
    release_year INTEGER,
    runtime_minutes INTEGER,
    genres TEXT NOT NULL DEFAULT '[]',
    tags TEXT NOT NULL DEFAULT '[]',
    content_rating TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT '',
    audio_languages TEXT NOT NULL DEFAULT '[]',
    subtitle_languages TEXT NOT NULL DEFAULT '[]',
    anime_type TEXT NOT NULL DEFAULT '',
    rights_verified INTEGER NOT NULL DEFAULT 0,
    featured INTEGER NOT NULL DEFAULT 0,
    trending INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'pending_review', 'approved', 'published', 'rejected', 'archived')),
    rejection_reason TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL REFERENCES staff_users(id),
    updated_by TEXT NOT NULL REFERENCES staff_users(id),
    approved_by TEXT REFERENCES staff_users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS catalog_type_status ON catalog_content(type, status);
  CREATE TABLE IF NOT EXISTS seasons (
    id TEXT PRIMARY KEY,
    content_id TEXT NOT NULL REFERENCES catalog_content(id) ON DELETE CASCADE,
    season_number INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (content_id, season_number)
  );
  CREATE TABLE IF NOT EXISTS episodes (
    id TEXT PRIMARY KEY,
    content_id TEXT NOT NULL REFERENCES catalog_content(id) ON DELETE CASCADE,
    season_id TEXT REFERENCES seasons(id) ON DELETE SET NULL,
    episode_number INTEGER NOT NULL,
    absolute_number INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    runtime_minutes INTEGER,
    release_date TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'pending_review', 'approved', 'published', 'archived')),
    created_by TEXT NOT NULL REFERENCES staff_users(id),
    updated_by TEXT NOT NULL REFERENCES staff_users(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (content_id, season_id, episode_number)
  );
  CREATE INDEX IF NOT EXISTS episodes_content ON episodes(content_id, status);
  CREATE TABLE IF NOT EXISTS video_sources (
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
  CREATE TABLE IF NOT EXISTS subtitle_tracks (
    id TEXT PRIMARY KEY,
    content_id TEXT NOT NULL REFERENCES catalog_content(id) ON DELETE CASCADE,
    episode_id TEXT REFERENCES episodes(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    language TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('srt', 'vtt')),
    storage_key TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES staff_users(id),
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS taxonomy (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('genre', 'category', 'tag')),
    name TEXT NOT NULL,
    slug TEXT NOT NULL COLLATE NOCASE,
    created_at TEXT NOT NULL,
    UNIQUE (kind, slug)
  );
  CREATE TABLE IF NOT EXISTS public_users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active'
      CHECK (status IN ('active', 'suspended', 'banned', 'pending_verification')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    suspended_until TEXT NOT NULL DEFAULT '',
    moderation_note TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT REFERENCES public_users(id) ON DELETE SET NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open'
      CHECK (status IN ('open', 'under_review', 'action_taken', 'dismissed', 'escalated')),
    assigned_to TEXT REFERENCES staff_users(id) ON DELETE SET NULL,
    resolution_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    resolved_at TEXT
  );
  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES public_users(id) ON DELETE SET NULL,
    content_id TEXT REFERENCES catalog_content(id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden', 'removed')),
    created_at TEXT NOT NULL,
    moderated_by TEXT REFERENCES staff_users(id),
    moderation_reason TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS banners (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    content_id TEXT REFERENCES catalog_content(id) ON DELETE SET NULL,
    desktop_artwork TEXT NOT NULL DEFAULT '',
    mobile_artwork TEXT NOT NULL DEFAULT '',
    cta_label TEXT NOT NULL DEFAULT 'Explore',
    position INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL REFERENCES staff_users(id),
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_by TEXT NOT NULL REFERENCES staff_users(id),
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT REFERENCES staff_users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '{}',
    ip_hash TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS audit_created_at ON audit_logs(created_at DESC);
`);

db.prepare("INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (1, ?)").run(new Date().toISOString());
migrateVideoSources(db, new Date().toISOString());

const roleLabels = {
  super_admin: "Super Admin",
  admin: "Admin",
  moderator: "Moderator",
  editor: "Editor",
} as const;

const permissionDescriptions: Record<(typeof permissionKeys)[number], string> = {
  "dashboard.view": "View the admin dashboard",
  "catalog.view": "View catalog records",
  "catalog.create": "Create catalog records",
  "catalog.update": "Edit catalog metadata",
  "catalog.submit": "Submit catalog changes for review",
  "content.approve": "Approve or reject submitted content",
  "content.publish": "Publish or unpublish approved content",
  "content.archive": "Archive catalog records",
  "episodes.manage": "Manage seasons and episodes",
  "media.manage": "Manage authorized video sources and subtitles",
  "taxonomy.manage": "Manage genres, categories, and tags",
  "users.view": "View public user records",
  "users.suspend": "Suspend, ban, or reactivate public accounts",
  "reports.view": "View user reports",
  "reports.resolve": "Resolve or escalate user reports",
  "community.moderate": "Hide or restore user comments",
  "banners.manage": "Manage homepage banners",
  "analytics.view": "View available platform metrics",
  "staff.manage": "Manage staff accounts",
  "roles.manage": "Manage role permission assignments",
  "settings.manage": "Manage public site settings",
  "security.manage": "Manage security-sensitive settings",
  "audit.view": "View activity logs",
};

const seedRbac = db.transaction(() => {
  const insertRole = db.prepare("INSERT OR IGNORE INTO roles (id, label) VALUES (?, ?)");
  for (const role of roleNames) insertRole.run(role, roleLabels[role]);

  const insertPermission = db.prepare("INSERT OR IGNORE INTO permissions (key, description) VALUES (?, ?)");
  for (const key of permissionKeys) insertPermission.run(key, permissionDescriptions[key]);

  const insertAssignment = db.prepare(
    "INSERT OR IGNORE INTO role_permissions (role_id, permission_key) VALUES (?, ?)",
  );
  for (const role of roleNames) {
    for (const key of rolePermissions[role]) insertAssignment.run(role, key);
  }
});
seedRbac();
db.prepare("INSERT OR IGNORE INTO role_permissions (role_id, permission_key) VALUES ('editor', 'episodes.manage')").run();
db.prepare("INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (2, ?)").run(new Date().toISOString());
