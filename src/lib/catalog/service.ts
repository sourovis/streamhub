import "server-only";

import { fallbackMovies } from "./movies-fallback";
import { fallbackSeries } from "./series-fallback";
import { jikanProvider } from "./providers/jikan";
import { isTmdbConfigured, tmdbProvider } from "./providers/tmdb";
import type { CatalogResult, Movie, Series } from "./types";
import { db } from "@/lib/admin/database";

type AdminCatalogRow = {
  id: string;
  type: "movie" | "series" | "anime";
  anime_type: string;
  title: string;
  original_title: string;
  description: string;
  poster_url: string;
  release_year: number | null;
  runtime_minutes: number | null;
  genres: string;
  tags: string;
  featured: number;
};

function getPublishedAdminContent(type: AdminCatalogRow["type"]) {
  return db
    .prepare(
      `SELECT id, type, anime_type, title, original_title, description, poster_url, release_year,
        runtime_minutes, genres, tags, featured
       FROM catalog_content
       WHERE type = ? AND status = 'published' AND rights_verified = 1
         AND (type != 'anime' OR anime_type != 'Film')
       ORDER BY featured DESC, updated_at DESC`,
    )
    .all(type) as AdminCatalogRow[];
}

function adminMovie(row: AdminCatalogRow): Movie {
  return {
    id: `admin-${row.id}`,
    providerId: row.id,
    source: "admin",
    title: row.title,
    category: (JSON.parse(row.genres) as string[])[0] ?? "Drama",
    year: row.release_year ?? new Date().getFullYear(),
    rating: "NR",
    runtime: row.runtime_minutes ? `${row.runtime_minutes} min` : "Feature film",
    image: row.poster_url,
    synopsis: row.description,
    tagline: "A STORY WORTH DISCOVERING",
    tag: JSON.parse(row.tags)[0] as string | undefined,
  };
}

function adminSeries(row: AdminCatalogRow): Series {
  const episodes = db
    .prepare(
      `SELECT episode_number, title, description, runtime_minutes
       FROM episodes WHERE content_id = ? AND status = 'published'
       ORDER BY episode_number`,
    )
    .all(row.id) as Array<{
    episode_number: number;
    title: string;
    description: string;
    runtime_minutes: number | null;
  }>;
  const seasons = db
    .prepare("SELECT COUNT(*) AS count FROM seasons WHERE content_id = ? AND status = 'published'")
    .get(row.id) as { count: number };
  const tags = JSON.parse(row.tags) as string[];
  return {
    id: `admin-${row.id}`,
    providerId: row.id,
    source: "admin",
    title: row.title,
    category: (JSON.parse(row.genres) as string[])[0] ?? (row.type === "anime" ? "Anime" : "Drama"),
    year: row.release_year ?? new Date().getFullYear(),
    rating: "NR",
    seasons: seasons.count || 1,
    episodes: episodes.length,
    image: row.poster_url,
    synopsis: row.description,
    tagline: row.type === "anime" ? "ANIME SERIES" : "A STORY WORTH STAYING FOR",
    tag: tags[0] ?? (row.type === "anime" ? "ANIME" : undefined),
    episodeList: episodes.map((episode) => ({
      number: episode.episode_number,
      title: episode.title,
      runtime: episode.runtime_minutes ? `${episode.runtime_minutes} min` : "Episode",
      synopsis: episode.description || "Episode details are not available.",
    })),
  };
}

export async function getMovieCatalog(): Promise<CatalogResult<Movie>> {
  const managedMovies = [
    ...getPublishedAdminContent("movie"),
    ...getPublishedAdminContent("anime").filter((row) => row.anime_type.toLowerCase() === "film"),
  ].map(adminMovie);
  if (!isTmdbConfigured()) {
    return {
      items: [...managedMovies, ...fallbackMovies],
      source: "fallback",
      warning: "Add TMDB_API_KEY or TMDB_ACCESS_TOKEN to enable live movies. Showing sample titles.",
    };
  }

  try {
    const items = await tmdbProvider.listMovies();
    if (items.length === 0) {
      return {
        items: [...managedMovies, ...fallbackMovies],
        source: "fallback",
        warning: "TMDB returned no movies. Showing sample titles instead.",
      };
    }

    return { items: [...managedMovies, ...items], source: managedMovies.length ? "mixed" : "live" };
  } catch (error) {
    console.error("[catalog:tmdb] Could not load movies.", error);
    return {
      items: [...managedMovies, ...fallbackMovies],
      source: "fallback",
      warning: "TMDB could not be reached. Showing sample movies instead.",
    };
  }
}

export async function getTvCatalog(): Promise<CatalogResult<Series>> {
  const managedSeries = [
    ...getPublishedAdminContent("series").map(adminSeries),
    ...getPublishedAdminContent("anime").filter((row) => row.anime_type.toLowerCase() !== "film").map(adminSeries),
  ];
  if (!isTmdbConfigured()) {
    return {
      items: [...managedSeries, ...fallbackSeries],
      source: managedSeries.length ? "mixed" : "fallback",
      warning: "Add TMDB_API_KEY or TMDB_ACCESS_TOKEN to enable live TV series. Showing sample titles.",
    };
  }

  try {
    const items = await tmdbProvider.listSeries();
    if (!items.length) {
      return {
        items: [...managedSeries, ...fallbackSeries],
        source: managedSeries.length ? "mixed" : "fallback",
        warning: "TMDB returned no TV series. Showing sample titles instead.",
      };
    }
    return { items: [...managedSeries, ...items], source: managedSeries.length ? "mixed" : "live" };
  } catch (error) {
    console.error("[catalog:tmdb] Could not load TV series.", error);
    return {
      items: [...managedSeries, ...fallbackSeries],
      source: managedSeries.length ? "mixed" : "fallback",
      warning: "TMDB TV data is unavailable; showing sample series.",
    };
  }
}

export async function getAnimeCatalog(): Promise<CatalogResult<Series>> {
  try {
    const items = await jikanProvider.listSeries();
    return { items, source: items.length ? "live" : "fallback" };
  } catch (error) {
    console.error("[catalog:jikan] Could not load anime series.", error);
    return {
      items: [],
      source: "fallback",
      warning: "Jikan anime data is temporarily unavailable.",
    };
  }
}

export async function getSeriesCatalog(): Promise<CatalogResult<Series>> {
  const [television, anime] = await Promise.all([getTvCatalog(), getAnimeCatalog()]);
  const items = [...television.items, ...anime.items];
  const source = television.source === "fallback" && anime.source === "fallback"
    ? "fallback"
    : television.source === "live" && anime.source === "live"
      ? "live"
      : "mixed";
  const warnings = [television.warning, anime.warning].filter(Boolean);
  return {
    items,
    source,
    ...(warnings.length ? { warning: warnings.join(" ") } : {}),
  };
}

export async function getMovieById(id: string): Promise<Movie | null> {
  if (/^\d+$/.test(id)) {
    return fallbackMovies.find((movie) => movie.id === id) ?? null;
  }
  if (id.startsWith("tmdb-movie-")) {
    return tmdbProvider.getMovie(id);
  }
  if (id.startsWith("admin-")) {
    const row = db
      .prepare("SELECT * FROM catalog_content WHERE id = ? AND (type = 'movie' OR (type = 'anime' AND anime_type = 'Film')) AND status = 'published' AND rights_verified = 1")
      .get(id.slice("admin-".length)) as AdminCatalogRow | undefined;
    return row ? adminMovie(row) : null;
  }
  return null;
}

export async function getSeriesById(id: string, season = 1): Promise<Series | null> {
  if (/^\d+$/.test(id)) {
    return fallbackSeries.find((show) => show.id === id) ?? null;
  }
  if (id.startsWith("tmdb-tv-")) {
    return tmdbProvider.getSeries(id, season);
  }
  if (id.startsWith("jikan-anime-")) {
    return jikanProvider.getSeries(id);
  }
  if (id.startsWith("admin-")) {
    const row = db
      .prepare("SELECT * FROM catalog_content WHERE id = ? AND (type = 'series' OR (type = 'anime' AND anime_type != 'Film')) AND status = 'published' AND rights_verified = 1")
      .get(id.slice("admin-".length)) as AdminCatalogRow | undefined;
    return row ? adminSeries(row) : null;
  }
  return null;
}

export async function getMovieRecommendations(excludeId: string): Promise<Movie[]> {
  const catalog = await getMovieCatalog();
  return catalog.items.filter((movie) => movie.id !== excludeId).slice(0, 4);
}

export async function getSeriesRecommendations(excludeId: string): Promise<Series[]> {
  const catalog = await getTvCatalog();
  return catalog.items.filter((show) => show.id !== excludeId).slice(0, 4);
}
