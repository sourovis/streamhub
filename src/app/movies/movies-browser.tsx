"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { fallbackMovies } from "@/lib/catalog/movies-fallback";
import { posterUrl } from "@/lib/catalog/images";
import { useCatalog } from "@/lib/catalog/use-catalog";
import type { Movie } from "@/lib/catalog/types";

const filters = ["All films", "Action", "Adventure", "Drama", "Sci-Fi", "Documentary"];

function StarIcon() {
  return <svg className="h-[13px] w-[13px] fill-[#e6c172]" viewBox="0 0 20 20" aria-hidden="true"><path d="m10 1.8 2.45 5 5.52.8-3.99 3.9.94 5.51L10 14.41l-4.92 2.6.94-5.51-4-3.9 5.53-.8z" /></svg>;
}

function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center font-bold text-[#f7f6fc] no-underline ${small ? "gap-[7px] text-[15px] tracking-[-0.7px]" : "gap-[10px] text-[21px] tracking-[-0.9px] max-md:text-[19px] max-[380px]:gap-[7px] max-[380px]:text-[17px]"}`}>
      <span className={`grid rotate-[-8deg] place-items-center bg-gradient-to-br from-[#e7d3ae] to-[#a8804a] ${small ? "h-5 w-5 rounded-md" : "h-[25px] w-[25px] rounded-lg"}`}><span className={`ml-0.5 h-0 w-0 rotate-[8deg] border-y-transparent border-l-white ${small ? "border-y-[5px] border-l-[7px]" : "border-y-[6px] border-l-[9px]"}`} /></span>
      <span>stream<span className="text-[#ddb980]">hub</span></span>
    </span>
  );
}

export default function MoviesBrowser() {
  const { items: movies, warning } = useCatalog<Movie>("/api/catalog/movies", fallbackMovies);
  const [activeFilter, setActiveFilter] = useState("All films");
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState("Featured");
  const [saved, setSaved] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleMovies = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = movies.filter((movie) => {
      const matchesFilter = activeFilter === "All films" || movie.category === activeFilter;
      const matchesSearch = !query || `${movie.title} ${movie.category} ${movie.year}`.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
    if (sortOrder === "Top rated") return [...filtered].sort((a, b) => Number(b.rating) - Number(a.rating));
    if (sortOrder === "Newest") return [...filtered].sort((a, b) => b.year - a.year);
    return filtered;
  }, [activeFilter, movies, search, sortOrder]);

  const toggleSaved = (id: string) => setSaved((current) => current.includes(id) ? current.filter((savedId) => savedId !== id) : [...current, id]);
  const featured = movies[0] ?? fallbackMovies[0];

  return (
    <main className="min-h-screen overflow-hidden">
      <header className="relative z-[3] flex h-[76px] items-center gap-[42px] border-b border-white/[0.055] bg-[#090b12] px-[6.1%] max-[1000px]:gap-[25px] max-md:h-16 max-md:gap-3 max-md:px-[5%] max-[380px]:gap-[9px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand /></Link>
        <nav className={`flex h-full shrink-0 items-stretch gap-[30px] max-[1000px]:gap-5 ${menuOpen ? "max-md:absolute max-md:top-[63px] max-md:right-0 max-md:left-0 max-md:z-[4] max-md:flex max-md:flex-col max-md:items-stretch max-md:gap-0 max-md:border-b max-md:border-white/10 max-md:bg-[#0c0e16] max-md:px-[5%] max-md:pt-2 max-md:pb-[13px] max-md:shadow-xl" : "max-md:hidden"}`} aria-label="Main navigation">
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/">Home</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-white no-underline after:absolute after:right-0 after:bottom-[-1px] after:left-0 after:h-0.5 after:rounded-t after:bg-[#ddb980] after:content-[''] max-md:min-h-[42px] max-md:after:right-auto max-md:after:bottom-[7px] max-md:after:w-[22px]" href="/movies" aria-current="page">Movies</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/series">Series</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/#my-list">My List</Link>
        </nav>
        <label className="ml-auto flex h-[38px] w-[min(218px,22vw)] min-w-0 items-center gap-[9px] rounded-lg border border-white/10 bg-white/[0.035] px-[11px] text-[#898d9e] transition-colors focus-within:border-[#ddb980]/60 max-md:h-[35px] max-md:w-[min(215px,42vw)] max-md:ml-auto max-[380px]:w-[37vw] max-[380px]:px-2">
          <svg className="h-[18px] w-[18px] shrink-0 fill-none stroke-current stroke-[1.8]" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
          <input className="w-full min-w-0 bg-transparent text-xs text-[#f4f2fb] outline-none placeholder:text-[#898d9e]" type="search" placeholder="Find a movie..." aria-label="Search movies" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button className="hidden h-[22px] w-[22px] shrink-0 place-items-center bg-transparent p-0 max-md:grid" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <svg className="h-[19px] w-[19px] fill-none stroke-current stroke-[1.8]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <button className="h-[33px] w-[33px] shrink-0 rounded-full border border-white/20 bg-gradient-to-br from-[#51447b] to-[#272338] text-xs font-bold text-[#e6deff] max-md:h-[30px] max-md:w-[30px]" type="button" aria-label="Your profile">S</button>
      </header>

      {warning && <p className="mx-auto max-w-[1500px] px-[6.1%] pt-4 text-[11px] text-[#cbb98f] max-md:px-[5%]" role="status">{warning}</p>}

      <section className="relative flex h-[min(610px,58vw)] min-h-[530px] items-center bg-[#11131a] bg-cover bg-[center_43%] max-[1000px]:h-[57vw] max-[1000px]:min-h-[490px] max-md:h-[83vw] max-md:min-h-[515px] max-md:max-h-[630px] max-md:items-end max-md:bg-[58%_center]" style={{ backgroundImage: `url("${posterUrl(featured.image, 1800)}")` }} aria-labelledby="movies-hero-title">
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#090b12_0%,rgba(9,11,18,0.94)_27%,rgba(9,11,18,0.64)_49%,rgba(9,11,18,0.08)_100%),linear-gradient(0deg,#090b12_0%,transparent_28%,rgba(9,11,18,0.12)_100%)] max-md:bg-[linear-gradient(90deg,rgba(9,11,18,0.55),rgba(9,11,18,0.08)),linear-gradient(0deg,#090b12_0%,rgba(9,11,18,0.85)_24%,rgba(9,11,18,0.04)_86%)]" />
        <div className="relative z-[1] mb-[3px] ml-[9.5%] w-[min(510px,47%)] animate-rise-in max-[1000px]:w-[54%] max-md:mb-[54px] max-md:ml-[6%] max-md:w-[88%]">
          <span className="flex items-center gap-[9px] text-[9px] font-bold tracking-[2.2px] text-[#ddb980]"><i className="h-px w-[23px] bg-[#ddb980]" /> THE MOVIE COLLECTION</span>
          <p className="mt-[34px] mb-2 text-[9px] font-bold tracking-[2px] text-[#e7d3ae] max-md:mt-6">{featured.tag}</p>
          <h1 id="movies-hero-title" className="m-0 font-serif text-[clamp(54px,7vw,88px)] font-normal leading-[0.98] tracking-[-4px] text-[#f7f4ed] max-md:text-[clamp(55px,12vw,75px)]">{featured.title}</h1>
          <p className="mt-[11px] mb-[17px] text-[10px] font-semibold tracking-[2.6px] text-[#c5b8a7]">{featured.tagline}</p>
          <div className="flex items-center gap-[13px] text-[11px] text-[#d3d0c8] max-[380px]:gap-2">
            <span className="font-bold text-[#a9e6c1]">98% for you</span><span>{featured.year}</span><span className="inline-flex items-center gap-1"><StarIcon /> {featured.rating}</span>
            <span className="rounded-[2px] border border-white/30 px-[5px] py-[3px] text-[8px] font-bold tracking-wide">4K UHD</span>
          </div>
          <p className="mt-[18px] mb-[21px] max-w-[395px] text-xs leading-[1.8] text-[#c0bec0] max-md:mt-[13px] max-md:mb-[17px]">{featured.synopsis}</p>
          <div className="flex items-center gap-[17px] max-[380px]:gap-[11px]">
            <Link className="inline-flex min-h-[42px] items-center justify-center gap-[9px] rounded-[7px] bg-[#e9d4b0] px-[17px] text-xs font-bold text-[#17130e] no-underline transition hover:-translate-y-px hover:bg-[#f5e3c4] max-[380px]:px-3" href={`/movies/${featured.id}`}><span className="h-0 w-0 border-y-[5px] border-y-transparent border-l-[7px] border-l-current" /> Explore film</Link>
            <button className={`inline-flex min-h-[38px] items-center gap-2 bg-transparent text-[11px] text-[#e5e0d9] transition hover:text-[#ddb980] ${saved.includes(featured.id) ? "text-[#ddb980]" : ""}`} type="button" onClick={() => toggleSaved(featured.id)}>
              <span className={`grid h-[27px] w-[27px] place-items-center rounded-full border border-white/40 text-[17px] font-light ${saved.includes(featured.id) ? "border-[#ddb980] bg-[#ddb980]/15 text-[#ddb980]" : ""}`}>{saved.includes(featured.id) ? "✓" : "+"}</span>{saved.includes(featured.id) ? "Added to My List" : "Add to My List"}
            </button>
          </div>
        </div>
        <div className="absolute right-[6.1%] bottom-10 z-[1] text-[10px] tracking-[1px] text-white/60 max-md:right-[6%] max-md:bottom-[23px]"><span className="text-white">01</span> / 08 <i className="ml-[10px] inline-block h-px w-9 align-middle bg-white/40" /></div>
        <span className="absolute top-1/2 right-[2.5%] -translate-y-1/2 rotate-180 text-[8px] tracking-[2px] text-white/45 [writing-mode:vertical-rl] max-md:hidden">A STREAMHUB ORIGINAL</span>
      </section>

      <section className="mx-auto max-w-[1500px] px-[6.1%] pt-[39px] pb-[70px] max-md:px-[5%] max-md:pt-[30px] max-md:pb-[50px]" aria-label="Browse movies">
        <div className="flex items-end justify-between gap-6 max-md:items-start max-md:flex-col max-md:gap-[10px]">
          <div><p className="mb-[10px] text-[8px] font-bold tracking-[2px] text-[#b6a58e]">PICK YOUR NEXT ESCAPE</p><h2 className="m-0 font-serif text-[clamp(25px,3.2vw,37px)] font-normal tracking-[-0.8px] text-[#f0eee9]">Movies for <span className="text-[#c5a77d] italic">every mood.</span></h2></div>
          <p className="m-0 mb-[3px] text-right text-[11px] leading-[1.8] text-[#9999a0] max-md:text-left">Big-screen stories, ready when you are.<br />Handpicked for the moments that matter.</p>
        </div>
        <div className="mt-[27px] flex items-center justify-between gap-5 border-y border-white/[0.08] py-[13px] max-md:items-start max-md:flex-col max-md:gap-[11px]">
          <div className="flex items-center gap-[5px] overflow-auto [scrollbar-width:none] max-md:w-full">
            {filters.map((filter) => <button className={`min-h-[30px] shrink-0 rounded-full border px-3 text-[10px] transition-colors ${activeFilter === filter ? "border-[#ddb980]/30 bg-[#ddb980]/10 text-[#e6c898]" : "border-transparent text-[#9c9ba0] hover:text-[#f1eee8]"}`} key={filter} type="button" onClick={() => setActiveFilter(filter)}>{filter}</button>)}
          </div>
          <label className="flex shrink-0 items-center gap-2 text-[10px] text-[#85858d] max-md:self-end"><span>Sort by</span><select className="rounded-[5px] border border-white/10 bg-[#11131a] px-2 py-1.5 text-[10px] text-[#e3e1dc] outline-none focus:border-[#ddb980]/50" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option>Featured</option><option>Top rated</option><option>Newest</option></select></label>
        </div>
        <div className="mt-[26px] mb-[15px] flex items-center justify-between">
          <div className="flex items-center gap-[10px]"><span className="h-px w-[15px] bg-[#c4a477]" /><h3 className="m-0 text-[13px] font-semibold text-[#e7e4de]">{activeFilter === "All films" ? "The collection" : activeFilter}</h3></div>
          <span className="text-[9px] tracking-[1px] text-[#777780]">{String(visibleMovies.length).padStart(2, "0")} FILMS</span>
        </div>
        {visibleMovies.length > 0 ? (
          <div className="grid grid-cols-4 gap-x-[17px] gap-y-[26px] max-[1000px]:grid-cols-3 max-md:grid-cols-2 max-md:gap-x-[13px] max-md:gap-y-[22px]">
            {visibleMovies.map((movie, index) => (
              <article className="group min-w-0 animate-card-in" key={movie.id}>
                <Link className="relative block aspect-[0.78/1] overflow-hidden rounded-[5px] bg-[#171820] bg-cover bg-center no-underline transition duration-200 hover:-translate-y-1 hover:shadow-[0_13px_27px_rgba(0,0,0,0.35)] max-md:aspect-[0.76/1]" style={{ backgroundImage: `url("${posterUrl(movie.image, 700)}")` }} href={`/movies/${movie.id}`} aria-label={`View ${movie.title}`}>
                  <span className="absolute top-[10px] left-[11px] z-[1] text-[8px] font-bold tracking-[1px] text-white/80">{String(index + 1).padStart(2, "0")}</span>
                  {movie.tag && <span className={`absolute top-[10px] right-[9px] z-[1] rounded-[2px] border border-white/35 bg-[#0a0a0d]/40 px-1.5 py-[5px] text-[8px] font-bold tracking-[1px] text-[#f7f3e9] backdrop-blur-sm ${index % 4 === 0 ? "border-[#ddb980]/60 text-[#f0d7ab]" : ""}`}>{movie.tag}</span>}
                  <span className="absolute inset-0 z-[2] flex items-center justify-center gap-[9px] bg-[#090a0d]/40 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"><span className="grid h-8 w-8 place-items-center rounded-full border border-white/75"><span className="h-0 w-0 border-y-[5px] border-y-transparent border-l-[7px] border-l-current" /></span>View film</span>
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 top-[35%] bg-[linear-gradient(0deg,rgba(6,7,11,0.46),transparent)]" />
                </Link>
                <div className="px-px pt-[10px]">
                  <div className="flex items-center justify-between gap-2">
                    <Link className="overflow-hidden text-ellipsis whitespace-nowrap text-xs font-semibold text-[#e6e3dd] no-underline hover:text-[#e2c497]" href={`/movies/${movie.id}`}>{movie.title}</Link>
                    <button className={`h-6 w-6 shrink-0 rounded-full border text-[15px] transition-colors ${saved.includes(movie.id) ? "border-[#ddb980]/50 bg-[#ddb980]/15 text-[#e5c494]" : "border-white/10 bg-white/[0.035] text-[#aaa9ad] hover:border-[#ddb980]/50 hover:text-[#e5c494]"}`} type="button" onClick={() => toggleSaved(movie.id)} aria-label={saved.includes(movie.id) ? `Remove ${movie.title} from My List` : `Add ${movie.title} to My List`}>{saved.includes(movie.id) ? "✓" : "+"}</button>
                  </div>
                  <div className="mt-1 flex items-center gap-[6px] text-[9px] text-[#8d8c92] max-md:gap-[5px] max-md:text-[8px]"><span>{movie.category}</span><i className="h-0.5 w-0.5 rounded-full bg-[#64636a]" /><span>{movie.year}</span><i className="h-0.5 w-0.5 rounded-full bg-[#64636a]" /><span className="inline-flex items-center gap-1 text-[#c4bdaf]"><StarIcon /> {movie.rating}</span><span className="ml-auto max-md:hidden">{movie.runtime}</span></div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex min-h-[230px] flex-col items-center justify-center text-center text-[#e6e3dd]">
            <span className="font-serif text-[23px]">Nothing in this frame.</span><p className="mt-2 mb-[14px] text-[11px] text-[#929198]">Try a different title or genre.</p>
            <button className="rounded border border-[#ddb980]/30 bg-[#ddb980]/10 px-[13px] py-2 text-[10px] text-[#e3c69d]" type="button" onClick={() => { setSearch(""); setActiveFilter("All films"); }}>Clear filters</button>
          </div>
        )}
      </section>

      <footer className="flex min-h-[76px] items-center gap-[22px] border-t border-white/[0.08] px-[6.1%] text-[8px] tracking-[1px] text-[#777780] max-md:min-h-[68px] max-md:gap-3 max-md:px-[5%] max-md:text-[7px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand small /></Link><span className="max-md:hidden">MADE FOR THE LOVE OF A GOOD STORY</span><span className="ml-auto">© 2025 STREAMHUB</span>
      </footer>
    </main>
  );
}
