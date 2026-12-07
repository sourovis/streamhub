"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import PublicBanner from "./public-banner";
import { catalogImageUrl } from "@/lib/catalog/images";
import { fallbackMovies } from "@/lib/catalog/movies-fallback";
import { fallbackSeries } from "@/lib/catalog/series-fallback";
import { useCatalog } from "@/lib/catalog/use-catalog";
import type { Movie, Series } from "@/lib/catalog/types";

type Title = {
  id: string;
  name: string;
  genre: string;
  year: number;
  rating: string;
  duration: string;
  type: "Movie" | "Series";
  image: string;
  description: string;
  badge?: string;
  watchHref: string;
};

function movieTitle(movie: Movie): Title {
  return {
    id: movie.id,
    name: movie.title,
    genre: movie.category,
    year: movie.year,
    rating: movie.rating,
    duration: movie.runtime,
    type: "Movie",
    image: catalogImageUrl(movie.image, 960),
    description: movie.synopsis,
    badge: movie.tag,
    watchHref: `/watch/movie/${encodeURIComponent(movie.id)}`,
  };
}

function seriesTitle(show: Series): Title {
  return {
    id: show.id,
    name: show.title,
    genre: show.category,
    year: show.year,
    rating: show.rating,
    duration: `${show.episodes} Episodes`,
    type: "Series",
    image: catalogImageUrl(show.image, 960),
    description: show.synopsis,
    badge: show.tag,
    watchHref: `/watch/series/${encodeURIComponent(show.id)}`,
  };
}

const genres = ["All", "Action", "Adventure", "Drama", "Sci-Fi"];
const navigation = ["Home", "Movies", "Series", "My List"];

function Icon({ name, size = 20 }: { name: "search" | "play" | "plus" | "check" | "star" | "close" | "menu"; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "search") return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>;
  if (name === "play") return <svg {...common} fill="currentColor" stroke="none"><path d="M7 4.8c0-.8.9-1.3 1.6-.9l11 6.7a1.6 1.6 0 0 1 0 2.8l-11 6.7c-.7.4-1.6-.1-1.6-.9z" /></svg>;
  if (name === "plus") return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
  if (name === "check") return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
  if (name === "star") return <svg {...common} fill="currentColor" stroke="none"><path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L2.9 9.4l6.3-.9z" /></svg>;
  if (name === "close") return <svg {...common}><path d="m18 6-12 12M6 6l12 12" /></svg>;
  return <svg {...common}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
}

function WatchlistButton({ saved, onClick, label, compact = false }: { saved: boolean; onClick: () => void; label: string; compact?: boolean }) {
  return (
    <button className={`inline-flex min-h-9 items-center justify-center gap-[7px] rounded-[7px] border border-white/15 bg-white/[0.075] px-[11px] text-[11px] font-semibold text-[#e7e5ee] transition-colors hover:border-[#c4b5fd]/50 hover:bg-[#a78bfa]/15 hover:text-[#d5c9ff] ${compact ? "h-[35px] min-h-[35px] w-[35px] shrink-0 rounded-full bg-[#0f0f16]/40 p-0 backdrop-blur-md" : ""} ${saved ? "border-[#c4b5fd]/50 bg-[#a78bfa]/15 text-[#d5c9ff]" : ""}`} type="button" onClick={onClick} aria-label={saved ? `Remove ${label} from My List` : `Add ${label} to My List`} title={saved ? "Remove from My List" : "Add to My List"}>
      <Icon name={saved ? "check" : "plus"} size={compact ? 17 : 19} />
      {!compact && <span>{saved ? "In My List" : "My List"}</span>}
    </button>
  );
}

function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-[10px] font-bold text-[#f7f6fc] no-underline ${small ? "gap-[7px] text-[15px] tracking-[-0.7px]" : "text-[21px] tracking-[-0.9px] max-md:text-[19px] max-[380px]:gap-[7px] max-[380px]:text-[17px]"}`}>
      <span className={`grid rotate-[-8deg] place-items-center rounded-lg bg-gradient-to-br from-[#c4b5fd] to-[#7c3aed] ${small ? "h-5 w-5 rounded-md" : "h-[25px] w-[25px] max-md:h-[23px] max-md:w-[23px]"}`}>
        <span className={`ml-0.5 h-0 w-0 rotate-[8deg] border-y-transparent border-l-white ${small ? "border-y-[5px] border-l-[7px]" : "border-y-[6px] border-l-[9px]"}`} />
      </span>
      <span>stream<span className="text-[#a78bfa]">hub</span></span>
    </span>
  );
}

export default function Home() {
  const { items: movies, warning: movieWarning, isLoading: loadingMovies } = useCatalog<Movie>("/api/catalog/movies", fallbackMovies);
  const { items: television, warning: televisionWarning, isLoading: loadingTelevision } = useCatalog<Series>("/api/catalog/series", fallbackSeries);
  const { items: anime, warning: animeWarning } = useCatalog<Series>("/api/catalog/anime", []);
  const series = useMemo(() => [...television, ...anime], [anime, television]);
  const titles = useMemo(() => [...movies.slice(0, 12).map(movieTitle), ...series.slice(0, 12).map(seriesTitle)], [movies, series]);
  const warning = [movieWarning, televisionWarning, animeWarning].filter(Boolean).join(" ");
  const isLoading = loadingMovies || loadingTelevision;
  const [activeNav, setActiveNav] = useState("Home");
  const [activeGenre, setActiveGenre] = useState("All");
  const [search, setSearch] = useState("");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [selectedTitle, setSelectedTitle] = useState<Title | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleTitles = useMemo(() => {
    const query = search.trim().toLowerCase();
    return titles.filter((title) => {
      const matchesNav = activeNav === "Home" || (activeNav === "My List" ? savedIds.includes(title.id) : title.type === (activeNav === "Movies" ? "Movie" : "Series"));
      const matchesGenre = activeGenre === "All" || title.genre === activeGenre;
      const matchesSearch = !query || `${title.name} ${title.genre} ${title.type}`.toLowerCase().includes(query);
      return matchesNav && matchesGenre && matchesSearch;
    });
  }, [activeGenre, activeNav, savedIds, search, titles]);

  const toggleSaved = (id: string) => setSavedIds((current) => current.includes(id) ? current.filter((savedId) => savedId !== id) : [...current, id]);
  const featured = titles[0];

  return (
    <main className="min-h-screen overflow-hidden">
      <header className="relative z-[3] flex h-[76px] items-center gap-[42px] border-b border-white/[0.055] bg-[#090b12] px-[6.1%] max-[1000px]:gap-[25px] max-md:h-16 max-md:gap-[15px] max-md:px-[5%] max-[380px]:gap-[10px]">
        <a className="no-underline" href="#home" onClick={() => { setActiveNav("Home"); setActiveGenre("All"); }} aria-label="Streamhub home"><Brand /></a>
        <nav className={`flex h-full shrink-0 items-stretch gap-[31px] max-[1000px]:gap-[21px] ${menuOpen ? "max-md:absolute max-md:top-[63px] max-md:right-0 max-md:left-0 max-md:z-[4] max-md:flex max-md:flex-col max-md:items-stretch max-md:gap-0 max-md:border-b max-md:border-white/10 max-md:bg-[#0c0e16] max-md:px-[5%] max-md:pt-2 max-md:pb-[13px] max-md:shadow-xl" : "max-md:hidden"}`} aria-label="Main navigation">
          {navigation.map((item) => item === "Movies" || item === "Series" ? (
            <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline transition-colors hover:text-white max-md:min-h-[42px]" href={item === "Movies" ? "/movies" : "/series"} key={item}>{item}</Link>
          ) : (
            <button className={`relative flex h-full items-center px-px text-[13px] font-medium transition-colors hover:text-white max-md:min-h-[42px] ${activeNav === item ? "text-white after:absolute after:right-0 after:bottom-[-1px] after:left-0 after:h-0.5 after:rounded-t after:bg-[#a78bfa] after:content-[''] max-md:after:right-auto max-md:after:bottom-[7px] max-md:after:w-[22px]" : "text-[#989bab]"}`} key={item} type="button" onClick={() => { setActiveNav(item); setActiveGenre("All"); setMenuOpen(false); }}>
              {item}{item === "My List" && savedIds.length > 0 && <span className="ml-1.5 inline-grid h-[17px] min-w-[17px] place-items-center rounded-full bg-[#a78bfa]/20 px-1 text-[10px] text-[#c4b5fd]">{savedIds.length}</span>}
            </button>
          ))}
        </nav>
        <label className="ml-auto flex h-[38px] w-[min(230px,23vw)] min-w-0 items-center gap-[9px] rounded-lg border border-white/10 bg-white/[0.035] px-[11px] text-[#898d9e] transition-colors focus-within:border-[#a78bfa]/65 focus-within:bg-white/[0.06] max-md:h-[35px] max-md:w-[min(210px,38vw)] max-md:gap-[7px] max-[380px]:w-[35vw] max-[380px]:px-2">
          <Icon name="search" size={19} /><input className="w-full min-w-0 bg-transparent text-xs text-[#f4f2fb] outline-none placeholder:text-[#898d9e] max-[380px]:text-[11px]" type="search" placeholder="Search titles..." aria-label="Search titles" value={search} onChange={(event) => setSearch(event.target.value)} />
          <span className="shrink-0 text-[10px] text-[#717586] max-md:hidden">⌘ K</span>
        </label>
        <button className="hidden place-items-center bg-transparent p-0 max-md:grid" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}><Icon name="menu" /></button>
        <button className="h-[33px] w-[33px] shrink-0 rounded-full border border-white/20 bg-gradient-to-br from-[#51447b] to-[#272338] text-xs font-bold text-[#e6deff] max-md:h-[30px] max-md:w-[30px]" type="button" aria-label="Your profile">S</button>
      </header>

      <PublicBanner />
      {(warning || isLoading) && <p className="mx-auto w-full max-w-[1460px] px-[6.1%] pt-3 text-[11px] text-[#c8b99a] max-md:px-[5%]" role="status">{warning || "Connecting to live catalog providers…"}</p>}

      <section className="relative flex h-[min(560px,57vw)] min-h-[490px] items-center bg-cover bg-[center_43%] max-[1000px]:h-[54vw] max-[1000px]:min-h-[455px] max-md:h-[74vw] max-md:min-h-[475px] max-md:max-h-[590px] max-md:items-end max-md:bg-[59%_center]" id="home" style={{ backgroundImage: `url("${featured.image}")` }} aria-labelledby="featured-title">
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(9,11,18,0.96)_0%,rgba(9,11,18,0.76)_34%,rgba(9,11,18,0.18)_77%,rgba(9,11,18,0.15)_100%),linear-gradient(0deg,#090b12_0%,rgba(9,11,18,0.16)_25%,transparent_62%),linear-gradient(180deg,rgba(9,11,18,0.17),transparent_30%)] max-md:bg-[linear-gradient(90deg,rgba(9,11,18,0.63),rgba(9,11,18,0.1)),linear-gradient(0deg,#090b12_0%,rgba(9,11,18,0.78)_23%,rgba(9,11,18,0.08)_80%)]" />
        <div className="relative z-[1] mb-[2px] ml-[9.4%] w-[min(520px,52%)] animate-rise-in max-md:mb-12 max-md:ml-[6%] max-md:w-[88%]">
          <div className="flex items-center gap-[9px] text-[10px] font-bold tracking-[2px] text-[#c5b5ff]"><span className="h-0.5 w-[21px] rounded-sm bg-[#a78bfa]" /> STREAMHUB ORIGINAL</div>
          <h1 id="featured-title" className="my-[17px] text-[clamp(45px,6vw,73px)] font-bold leading-[0.99] tracking-[-3.4px] text-white max-md:my-[13px] max-md:text-[clamp(48px,11vw,65px)]">The Last<br />Horizon</h1>
          <div className="flex items-center gap-[14px] text-xs text-[#d3d4dc] max-[380px]:gap-[9px]">
            <span className="font-bold text-[#a9e6c1]">98% Match</span><span>2025</span>
            <span className="inline-flex items-center gap-1 text-[#efc96b]"><Icon name="star" size={15} /> 8.9</span>
            <span className="rounded-[3px] border border-white/30 px-[5px] py-[3px] text-[9px] font-semibold tracking-[0.3px] text-[#f0eff5]">4K UHD</span>
          </div>
          <p className="my-[17px] mb-[22px] max-w-[410px] text-[13px] leading-[1.75] text-[#c0c1cb] max-md:my-[13px] max-md:mb-[17px] max-md:max-w-[460px] max-md:text-xs">{featured.description}</p>
          <div className="flex items-center gap-[10px] max-[380px]:gap-[7px]">
            <Link className="inline-flex min-h-[42px] items-center justify-center gap-[9px] rounded-[7px] bg-[#f6f3ff] px-[17px] text-xs font-bold text-[#15111e] no-underline transition hover:-translate-y-px hover:bg-[#dcd0ff] max-[380px]:px-3" href={featured.watchHref}><Icon name="play" size={17} /> Watch now</Link>
            <button className="inline-flex min-h-[42px] items-center justify-center gap-[9px] rounded-[7px] bg-white/[0.13] px-[17px] text-xs font-bold text-white backdrop-blur-lg transition hover:-translate-y-px hover:bg-white/[0.21] max-[380px]:px-3" type="button" onClick={() => setSelectedTitle(featured)}>More info <span aria-hidden="true">→</span></button>
            <WatchlistButton saved={savedIds.includes(featured.id)} onClick={() => toggleSaved(featured.id)} label={featured.name} compact />
          </div>
        </div>
        <div className="absolute right-[6.1%] bottom-[42px] z-[1] flex items-center gap-[10px] text-[10px] text-[#aeb0bc] max-md:right-[6%] max-md:bottom-[22px]"><span className="text-white">01</span><i className="h-px w-10 bg-white/50" /><span>04</span></div>
        <div className="absolute right-0 bottom-0 left-0 h-0.5 bg-white/[0.08]"><span className="block h-full w-1/4 bg-[#a78bfa]" /></div>
      </section>

      <section className="mx-auto max-w-[1460px] px-[6.1%] pt-[30px] pb-16 max-md:px-[5%] max-md:pt-[25px] max-md:pb-12" aria-label="Browse titles">
        <div className="flex items-end justify-between gap-5 max-md:items-start max-md:flex-col max-md:gap-[17px]">
          <div><p className="mb-2 text-[9px] font-bold tracking-[1.8px] text-[#8f92a2]">YOUR NEXT FAVORITE</p><h2 className="m-0 text-[22px] tracking-[-0.65px] text-[#f6f5f9]">{activeNav === "My List" ? "My List" : "Made for your mood"}</h2></div>
          <div className="flex items-center gap-[7px] max-md:w-full max-md:overflow-auto max-md:pb-[3px]" aria-label="Filter by genre">
            {genres.map((genre) => <button type="button" key={genre} className={`min-h-[31px] shrink-0 rounded-full border px-3 text-[11px] transition-colors ${activeGenre === genre ? "border-[#a78bfa]/25 bg-[#a78bfa]/15 text-[#d5caff]" : "border-transparent bg-transparent text-[#999cab] hover:text-white"}`} onClick={() => setActiveGenre(genre)}>{genre}</button>)}
          </div>
        </div>
        <div className="mt-7 mb-[14px] flex items-center justify-between max-md:mt-[22px]">
          <h3 className="m-0 text-sm font-semibold tracking-[-0.2px] text-[#e8e7ed]">{search ? `Results for "${search}"` : activeNav === "Home" ? "Trending this week" : activeNav === "My List" ? "Saved for later" : `Popular ${activeNav.toLowerCase()}`}</h3>
          <span className="text-[10px] text-[#737789]">{visibleTitles.length} titles</span>
        </div>
        {visibleTitles.length > 0 ? (
          <div className="grid grid-cols-4 gap-x-[18px] gap-y-6 max-[1000px]:grid-cols-3 max-md:grid-cols-2 max-md:gap-x-[13px] max-md:gap-y-[21px]">
            {visibleTitles.map((title) => (
              <article className="group min-w-0 animate-card-in" key={title.id}>
                <button type="button" className="block w-full overflow-hidden rounded-[9px] bg-[#171923] p-0 text-left" onClick={() => setSelectedTitle(title)} aria-label={`View ${title.name}`}>
                  <div className="relative aspect-[1.58/1] overflow-hidden bg-cover bg-center after:absolute after:inset-x-0 after:bottom-0 after:top-[38%] after:bg-[linear-gradient(0deg,rgba(7,8,13,0.55),transparent)] after:content-[''] max-md:aspect-[1.34/1]" style={{ backgroundImage: `url("${title.image}")` }}>
                    <div className="absolute inset-0 z-[1] grid place-items-center bg-[#090a0f]/20 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"><span className="grid h-[43px] w-[43px] place-items-center rounded-full border border-white/75 bg-[#0e0e15]/60 pl-0.5 text-white backdrop-blur-sm"><Icon name="play" size={19} /></span></div>
                    {title.badge && <span className="absolute top-[10px] left-[10px] z-[1] rounded bg-[#b7a3ff] px-[7px] py-[5px] text-[8px] font-bold tracking-[0.8px] text-[#16111f] max-md:top-[7px] max-md:left-[7px]">{title.badge}</span>}
                    <span className="absolute top-[10px] right-[10px] z-[1] rounded border border-white/30 bg-[#090a0f]/40 px-[7px] py-[5px] text-[8px] font-bold tracking-[0.8px] text-white backdrop-blur-sm max-md:top-[7px] max-md:right-[7px]">{title.type}</span>
                  </div>
                </button>
                <div className="px-px pt-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <button className="overflow-hidden p-0 text-left text-[13px] font-semibold text-[#ecebf0] hover:text-[#c4b5fd]" type="button" onClick={() => setSelectedTitle(title)}>{title.name}</button>
                    <WatchlistButton saved={savedIds.includes(title.id)} onClick={() => toggleSaved(title.id)} label={title.name} compact />
                  </div>
                  <div className="mt-1 flex items-center gap-[7px] text-[10px] text-[#8d91a0]"><span>{title.genre}</span><i className="h-0.5 w-0.5 rounded-full bg-[#656a79]" /><span>{title.year}</span><i className="h-0.5 w-0.5 rounded-full bg-[#656a79]" /><span className="inline-flex items-center gap-1 text-[#c7c1af]"><Icon name="star" size={12} /> {title.rating}</span></div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex min-h-[250px] flex-col items-center justify-center text-center">
            <span className="mb-3 grid h-12 w-12 place-items-center rounded-full border border-[#a78bfa]/25 bg-[#a78bfa]/10 text-[#c4b5fd]"><Icon name="search" size={25} /></span>
            <h3 className="m-0 text-base">{activeNav === "My List" && !search ? "Your list is waiting" : "No titles found"}</h3>
            <p className="mt-2 text-xs text-[#9295a3]">{activeNav === "My List" && !search ? "Save something you love and it will be right here." : "Try another search or choose a different genre."}</p>
            {activeNav === "My List" && !search && <button className="mt-[15px] bg-transparent p-[7px] text-xs font-semibold text-[#c4b5fd]" type="button" onClick={() => setActiveNav("Home")}>Explore titles <span aria-hidden="true">→</span></button>}
          </div>
        )}
      </section>

      <footer className="flex min-h-[75px] items-center gap-[21px] border-t border-white/[0.09] px-[6.1%] text-[10px] text-[#757989] max-md:min-h-[68px] max-md:gap-3 max-md:px-[5%]">
        <a className="no-underline" href="#home" aria-label="Streamhub home"><Brand small /></a>
        <p className="m-0 max-md:hidden">Stories worth staying in for.</p><span className="ml-auto">© 2025 Streamhub</span>
      </footer>

      {selectedTitle && (
        <div className="fixed inset-0 z-[5] grid place-items-center bg-[#040509]/80 p-[22px] backdrop-blur-lg animate-fade-in" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedTitle(null); }}>
          <section className="w-full max-w-[570px] overflow-hidden rounded-[13px] border border-white/10 bg-[#11131c] shadow-[0_22px_90px_rgba(0,0,0,0.55)] animate-modal-in" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div className="relative flex min-h-[275px] items-end bg-cover bg-center p-[25px] max-md:min-h-[240px] max-md:p-5" style={{ backgroundImage: `url("${selectedTitle.image}")` }}>
              <button className="absolute top-[13px] right-[13px] z-[2] grid h-[34px] w-[34px] place-items-center rounded-full border border-white/20 bg-[#0c0c11]/60" type="button" onClick={() => setSelectedTitle(null)} aria-label="Close details"><Icon name="close" /></button>
              <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(10,11,17,0.97),rgba(10,11,17,0.12))]" />
              <div className="relative z-[1]">
                <span className="text-[9px] font-bold tracking-[1.5px] text-[#c4b5fd]">STREAMHUB {selectedTitle.type.toUpperCase()}</span>
                <h2 id="modal-title" className="my-[7px] mb-[14px] text-[34px] tracking-[-1px]">{selectedTitle.name}</h2>
                <Link className="inline-flex min-h-[42px] items-center justify-center gap-[9px] rounded-[7px] bg-[#f6f3ff] px-[17px] text-xs font-bold text-[#15111e] no-underline" href={selectedTitle.watchHref}><Icon name="play" size={17} /> Start watching</Link>
              </div>
            </div>
            <div className="px-[25px] pt-[19px] pb-6 max-md:px-5 max-md:pt-[17px] max-md:pb-[21px]">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#d3d4dc]">
                <span className="font-bold text-[#a9e6c1]">98% Match</span><span>{selectedTitle.year}</span><span>{selectedTitle.duration}</span>
                <span className="inline-flex items-center gap-1 text-[#efc96b]"><Icon name="star" size={15} /> {selectedTitle.rating}</span>
                <WatchlistButton saved={savedIds.includes(selectedTitle.id)} onClick={() => toggleSaved(selectedTitle.id)} label={selectedTitle.name} />
              </div>
              <p className="my-[17px] text-xs leading-[1.75] text-[#c2c3cc]">{selectedTitle.description}</p>
              <div className="flex gap-3 text-[11px] text-[#e7e6ed]"><span className="text-[#858998]">Genre</span>{selectedTitle.genre}</div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
