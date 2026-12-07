export type CatalogSource = "tmdb" | "jikan" | "admin" | "fallback";

export type CatalogItem = {
  id: string;
  providerId: string;
  source: CatalogSource;
  title: string;
  category: string;
  year: number;
  rating: string;
  image: string;
  synopsis: string;
  tagline: string;
  tag?: string;
};

export type Movie = CatalogItem & {
  runtime: string;
};

export type Episode = {
  number: number;
  title: string;
  runtime: string;
  synopsis: string;
};

export type Series = CatalogItem & {
  seasons: number;
  episodes: number;
  episodeList: Episode[];
};

export type CatalogResult<T> = {
  items: T[];
  source: "live" | "mixed" | "fallback";
  warning?: string;
};

export type CatalogProvider = {
  readonly name: "tmdb" | "jikan";
  listMovies(): Promise<Movie[]>;
  listSeries(): Promise<Series[]>;
  getMovie(id: string): Promise<Movie | null>;
  getSeries(id: string, season?: number): Promise<Series | null>;
};
