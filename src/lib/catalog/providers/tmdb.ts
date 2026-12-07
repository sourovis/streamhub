import "server-only";

import type { Movie, Series, Episode, CatalogProvider } from "../types";

type TmdbMedia = {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
  genres?: Array<{ id: number; name: string }>;
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: Array<{ season_number: number; episode_count?: number }>;
  tagline?: string;
  episodes?: Array<{
    episode_number: number;
    name?: string;
    overview?: string;
    runtime?: number | null;
  }>;
};

type TmdbList = {
  results: TmdbMedia[];
};

const movieGenres: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  18: "Drama",
  27: "Horror",
  35: "Comedy",
  36: "History",
  37: "Western",
  53: "Thriller",
  80: "Crime",
  99: "Documentary",
  878: "Sci-Fi",
  9648: "Mystery",
  10749: "Romance",
  10751: "Family",
  10752: "War",
  10759: "Action & Adventure",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
  10770: "TV Movie",
};

const tmdbImageBase = "https://image.tmdb.org/t/p/w780";

function isConfigured() {
  return Boolean(process.env.TMDB_ACCESS_TOKEN || process.env.TMDB_API_KEY);
}

function formatRuntime(minutes: number | null | undefined) {
  if (!minutes || minutes < 1) return "Feature film";
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours > 0
    ? `${hours}h ${String(remainingMinutes).padStart(2, "0")}m`
    : `${remainingMinutes} min`;
}

function yearFromDate(date?: string) {
  const year = Number(date?.slice(0, 4));
  return Number.isFinite(year) && year > 0 ? year : new Date().getFullYear();
}

function categoryFromIds(ids: number[] = [], genres: TmdbMedia["genres"] = []) {
  const genreName = genres?.[0]?.name;
  if (genreName) return genreName;
  return ids.map((id) => movieGenres[id]).find(Boolean) ?? "Drama";
}

function imageFromPath(path?: string | null) {
  return path ? `${tmdbImageBase}${path}` : "";
}

function mapMovie(item: TmdbMedia): Movie {
  return {
    id: `tmdb-movie-${item.id}`,
    providerId: String(item.id),
    source: "tmdb",
    title: item.title ?? "Untitled",
    category: categoryFromIds(item.genre_ids, item.genres),
    year: yearFromDate(item.release_date),
    rating: item.vote_average ? item.vote_average.toFixed(1) : "NR",
    runtime: formatRuntime(item.runtime),
    image: imageFromPath(item.poster_path),
    synopsis: item.overview ?? "",
    tagline: item.tagline || "A STORY WORTH DISCOVERING",
  };
}

function mapSeries(item: TmdbMedia): Series {
  const seasonCount = item.number_of_seasons ?? item.seasons?.filter((season) => season.season_number > 0).length ?? 0;
  return {
    id: `tmdb-tv-${item.id}`,
    providerId: String(item.id),
    source: "tmdb",
    title: item.name ?? "Untitled",
    category: categoryFromIds(item.genre_ids, item.genres),
    year: yearFromDate(item.first_air_date),
    rating: item.vote_average ? item.vote_average.toFixed(1) : "NR",
    seasons: seasonCount,
    episodes: item.number_of_episodes ?? item.seasons?.reduce((total, season) => total + (season.episode_count ?? 0), 0) ?? 0,
    image: imageFromPath(item.poster_path),
    synopsis: item.overview ?? "",
    tagline: item.tagline || "A STORY WORTH STAYING FOR",
    episodeList: (item.episodes ?? []).map(mapEpisode),
  };
}

function mapEpisode(episode: NonNullable<TmdbMedia["episodes"]>[number]): Episode {
  return {
    number: episode.episode_number,
    title: episode.name ?? `Episode ${episode.episode_number}`,
    runtime: formatRuntime(episode.runtime),
    synopsis: episode.overview ?? "Episode details are not available.",
  };
}

async function request<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const baseUrl = (process.env.TMDB_BASE_URL || "https://api.themoviedb.org/3").replace(/\/+$/, "");
  const url = new URL(`${baseUrl}/${path.replace(/^\/+/, "")}`);
  url.searchParams.set("language", "en-US");

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const accessToken = process.env.TMDB_ACCESS_TOKEN;
  if (!accessToken && process.env.TMDB_API_KEY) {
    url.searchParams.set("api_key", process.env.TMDB_API_KEY);
  }

  const response = await fetch(url, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`TMDB request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

function parseId(id: string, mediaType: "movie" | "tv") {
  const match = id.match(new RegExp(`^tmdb-${mediaType}-(\\d+)$`));
  return match?.[1] ?? null;
}

export const tmdbProvider: CatalogProvider = {
  name: "tmdb",
  async listMovies() {
    if (!isConfigured()) return [];
    const data = await request<TmdbList>("movie/popular", { page: "1" });
    return data.results.map(mapMovie);
  },
  async listSeries() {
    if (!isConfigured()) return [];
    const data = await request<TmdbList>("tv/popular", { page: "1" });
    return data.results.map(mapSeries);
  },
  async getMovie(id) {
    const providerId = parseId(id, "movie");
    if (!providerId || !isConfigured()) return null;
    const data = await request<TmdbMedia>(`movie/${providerId}`);
    return mapMovie(data);
  },
  async getSeries(id, season = 1) {
    const providerId = parseId(id, "tv");
    if (!providerId || !isConfigured()) return null;
    const [details, requestedSeason] = await Promise.all([
      request<TmdbMedia>(`tv/${providerId}`),
      request<TmdbMedia>(`tv/${providerId}/season/${season}`).catch((error: unknown) => {
        console.error(`[catalog:tmdb] Could not load season ${season} episodes.`, error);
        return null;
      }),
    ]);
    return mapSeries({ ...details, episodes: requestedSeason?.episodes });
  },
};

export { isConfigured as isTmdbConfigured };
