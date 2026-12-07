import "server-only";

import type { CatalogProvider, Episode, Series } from "../types";

type JikanAnime = {
  mal_id: number;
  title?: string;
  title_english?: string | null;
  synopsis?: string | null;
  images?: {
    jpg?: { large_image_url?: string; image_url?: string };
    webp?: { large_image_url?: string; image_url?: string };
  };
  year?: number | null;
  aired?: { from?: string | null };
  score?: number | null;
  episodes?: number | null;
  season?: string | null;
  year_aired?: number | null;
  type?: string | null;
  genres?: Array<{ name: string }>;
  themes?: Array<{ name: string }>;
  status?: string;
};

type JikanEpisode = {
  mal_id: number;
  title?: string | null;
  title_japanese?: string | null;
  synopsis?: string | null;
  duration?: string | null;
};

type JikanResponse<T> = {
  data: T;
};

const jikanImageFallback = "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=780&q=85";

function isConfigured() {
  return true;
}

function animeImage(anime: JikanAnime) {
  return anime.images?.webp?.large_image_url
    ?? anime.images?.jpg?.large_image_url
    ?? anime.images?.webp?.image_url
    ?? anime.images?.jpg?.image_url
    ?? jikanImageFallback;
}

function categoryFrom(anime: JikanAnime) {
  return anime.genres?.[0]?.name ?? anime.themes?.[0]?.name ?? "Anime";
}

function yearFrom(anime: JikanAnime) {
  const year = anime.year ?? anime.year_aired ?? Number(anime.aired?.from?.slice(0, 4));
  return Number.isFinite(year) && year ? year : new Date().getFullYear();
}

function mapAnime(anime: JikanAnime, episodeList: Episode[] = []): Series {
  return {
    id: `jikan-anime-${anime.mal_id}`,
    providerId: String(anime.mal_id),
    source: "jikan",
    title: anime.title_english || anime.title || "Untitled anime",
    category: categoryFrom(anime),
    year: yearFrom(anime),
    rating: anime.score ? anime.score.toFixed(1) : "NR",
    seasons: 1,
    episodes: anime.episodes ?? episodeList.length,
    image: animeImage(anime),
    synopsis: anime.synopsis?.trim() || "Synopsis not available.",
    tagline: anime.season && anime.year
      ? `${anime.season} ${anime.year} ANIME`
      : "ANIME SERIES",
    tag: "JIKAN ANIME",
    episodeList,
  };
}

function mapEpisode(episode: JikanEpisode, index: number): Episode {
  return {
    number: index + 1,
    title: episode.title || episode.title_japanese || `Episode ${index + 1}`,
    runtime: episode.duration?.trim() || "Episode",
    synopsis: episode.synopsis?.trim() || "Episode details are not available.",
  };
}

async function request<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const baseUrl = (process.env.JIKAN_BASE_URL || "https://api.jikan.moe/v4").replace(/\/+$/, "");
  const url = new URL(`${baseUrl}/${path.replace(/^\/+/, "")}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Jikan request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

function parseAnimeId(id: string) {
  return id.match(/^jikan-anime-(\d+)$/)?.[1] ?? null;
}

export const jikanProvider: CatalogProvider = {
  name: "jikan",
  async listMovies() {
    return [];
  },
  async listSeries() {
    const data = await request<JikanResponse<JikanAnime[]>>("top/anime", {
      filter: "airing",
      limit: "18",
      page: "1",
    });
    return data.data.map((anime) => mapAnime(anime));
  },
  async getMovie() {
    return null;
  },
  async getSeries(id) {
    const providerId = parseAnimeId(id);
    if (!providerId) return null;

    const [details, episodes] = await Promise.all([
      request<JikanResponse<JikanAnime>>(`anime/${providerId}/full`),
      request<JikanResponse<JikanEpisode[]>>(`anime/${providerId}/episodes`, {
        page: "1",
      }),
    ]);

    return mapAnime(
      details.data,
      episodes.data.map((episode, index) => mapEpisode(episode, index)),
    );
  },
};

export { isConfigured as isJikanConfigured };
