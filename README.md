# Streamhub

Streamhub is a Next.js streaming-catalog application with public movie, series, and anime pages and a staff administration dashboard.

## Catalog providers

Movies and TV series use TMDB; anime uses Jikan. Server-side adapters normalize provider responses into a shared catalog model, isolating pages and API routes from provider-specific response formats.

Copy `.env.example` to `.env.local` and configure either a TMDB Read Access Token (`TMDB_ACCESS_TOKEN`) or API key (`TMDB_API_KEY`). Keep provider credentials server-only; do not use a `NEXT_PUBLIC_` prefix. Jikan does not require credentials. Optional `TMDB_BASE_URL` and `JIKAN_BASE_URL` values can point to compatible API origins.

The home, movie, and series pages load through the same catalog API. Without TMDB credentials, or when a provider is unavailable, catalog pages continue to work with sample data and show a status message. Provider responses are cached for one hour.

Catalog endpoints:

- `GET /api/catalog/movies`
- `GET /api/catalog/movies/:id`
- `GET /api/catalog/series`
- `GET /api/catalog/series/:id`
- `GET /api/catalog/anime`

Provider-backed IDs are prefixed (`tmdb-movie-`, `tmdb-tv-`, or `jikan-anime-`); sample entries retain their numeric string IDs.

## Watch page and licensed playback

Movie and episode detail pages link to `/watch/movie/:id` and `/watch/series/:id`. The watch page supports MP4, HLS, MPEG-DASH, and licensed embeds. HLS and DASH use their respective browser playback engines; embed hosts are restricted to the configured allow-list. TMDB and Jikan provide catalog metadata only, not video streams.

Playback sources are configured without a database using the server-only `PLAYBACK_SOURCES_JSON` variable. Use a JSON array with this shape:

```json
[
  {
    "contentId": "tmdb-movie-123",
    "mediaType": "movie",
    "sources": [
      { "id": "main", "label": "Main", "kind": "hls", "url": "https://media.example.com/movie/master.m3u8", "quality": "1080p" },
      { "id": "backup", "label": "Partner player", "kind": "embed", "url": "https://player.example.com/embed/123" }
    ]
  },
  {
    "contentId": "tmdb-tv-456",
    "mediaType": "series",
    "season": 1,
    "episode": 1,
    "sources": [
      { "id": "episode-1", "label": "Episode 1", "kind": "dash", "url": "https://media.example.com/series/456/season-1/episode-1.mpd" }
    ]
  }
]
```

Set `PLAYBACK_EMBED_HOSTS` to a comma-separated list of exact embed hostnames, such as `player.example.com`. Playback URLs must be HTTPS; embeds from hosts not on this list are rejected. Keep this configuration server-side and use only streams and embeds you are licensed to distribute. A missing source displays an intentional “not configured yet” state; it does not fabricate a playable stream. For short-lived signed URLs or a larger catalog, replace the config-backed provider in `src/lib/playback/service.ts` with a rights-aware service later.

## Admin dashboard

Visit `/admin` to use the staff dashboard. It includes a catalog workspace and approval workflow, seasons/episodes, media and subtitles, taxonomy, users, moderation, homepage banners, analytics, staff and role administration, settings, and audit history. Access is protected by four server-enforced roles: Super Admin, Admin, Moderator, and Editor.

### First-time setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `ADMIN_SETUP_TOKEN` to a unique random secret of at least 32 characters. Keep this secret private; it is only needed for initial setup.
4. Optionally set `ADMIN_DB_PATH` to a persistent SQLite file path. By default the database is `./data/streamhub-admin.sqlite`.
5. Optionally set `ADMIN_PRIVATE_MEDIA_DIR` to a private directory for uploaded subtitle files. By default they are stored under `./data/private/subtitles`, outside `public`.
6. Start the app with `npm run dev` (or build and run with `npm run build` and `npm start`).
7. Open `/admin/setup` and create the initial Super Admin. Setup automatically closes after the first staff account is created. Do not expose the setup token publicly.

Staff passwords must be at least 12 characters and include a number. Sessions use secure, HttpOnly cookies in production and are looked up server-side. Login attempts are rate-limited. Set `ADMIN_TRUST_PROXY_HEADERS=true` only when deployed behind a trusted reverse proxy that correctly sets `X-Forwarded-For`.

Admin-created catalog records are not visible publicly until rights are verified, the record is approved, and it is published. Only content meeting those conditions is included in public catalog queries. Subtitle uploads are private and limited to SRT/WebVTT files of up to 2 MB.

### Deployment notes and scope

The admin database is local SQLite and requires a persistent filesystem and a single application instance. It is not suitable for ephemeral/serverless storage or multi-instance deployments without replacing the persistence layer with a shared database. Back up the database and private media storage together. Configure provider credentials and the initial setup token as deployment secrets.

This MVP provides management interfaces for users and moderation data but does not include public-user authentication or community submission flows. Playback events, signed playback, transcoding, and watch-time analytics are also not implemented. Settings such as maintenance mode are stored for administration but are not yet enforced across public routes.

## Development

```bash
npm run dev
npm run lint
npx tsc --noEmit
npm test
npm run build
```

Open [http://localhost:3000](http://localhost:3000) while the development server is running.
