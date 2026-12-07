"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fallbackSeries } from "@/lib/catalog/series-fallback";
import { seriesImageUrl } from "@/lib/catalog/images";
import { useCatalog } from "@/lib/catalog/use-catalog";
import type { Series } from "@/lib/catalog/types";

const filters = ["All series", "Drama", "Adventure", "Sci-Fi", "Mystery"];
function StarIcon() {
  return <svg className="h-[13px] w-[13px] fill-[#f2c56f]" viewBox="0 0 20 20" aria-hidden="true"><path d="m10 1.8 2.45 5 5.52.8-3.99 3.9.94 5.51L10 14.41l-4.92 2.6.94-5.51-4-3.9 5.53-.8z" /></svg>;
}

function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center font-bold text-[#f7f6fc] no-underline ${small ? "gap-[7px] text-[15px] tracking-[-0.7px]" : "gap-[10px] text-[21px] tracking-[-0.9px] max-md:text-[19px] max-[380px]:gap-[7px] max-[380px]:text-[17px]"}`}>
      <span className={`grid rotate-[-8deg] place-items-center bg-gradient-to-br from-[#bef3df] to-[#2d9a83] ${small ? "h-5 w-5 rounded-md" : "h-[25px] w-[25px] rounded-lg"}`}><span className={`ml-0.5 h-0 w-0 rotate-[8deg] border-y-transparent border-l-white ${small ? "border-y-[5px] border-l-[7px]" : "border-y-[6px] border-l-[9px]"}`} /></span>
      <span>stream<span className="text-[#63c9ad]">hub</span></span>
    </span>
  );
}

export default function SeriesPage() {
  const { items: television, warning: televisionWarning, isLoading: loadingTelevision } = useCatalog<Series>("/api/catalog/series", fallbackSeries);
  const { items: anime, warning: animeWarning } = useCatalog<Series>("/api/catalog/anime", []);
  const series = useMemo(() => [...television, ...anime], [anime, television]);
  const warning = [televisionWarning, animeWarning].filter(Boolean).join(" ");
  const isLoading = loadingTelevision;
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeFilter, setActiveFilter] = useState("All series");
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState("Featured");
  const [menuOpen, setMenuOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const featuredSeries = series.slice(0, 4);
  const featuredIndex = activeIndex % featuredSeries.length;

  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % featuredSeries.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [featuredSeries.length, paused]);

  const visibleSeries = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = series.filter((show) => {
      const matchesFilter = activeFilter === "All series" || show.category === activeFilter;
      const matchesSearch = !query || `${show.title} ${show.category} ${show.year}`.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    });
    if (sortOrder === "Top rated") return [...filtered].sort((a, b) => Number(b.rating) - Number(a.rating));
    if (sortOrder === "Newest") return [...filtered].sort((a, b) => b.year - a.year);
    return filtered;
  }, [activeFilter, search, series, sortOrder]);

  const featured = featuredSeries[featuredIndex];
  const previous = () => setActiveIndex((index) => (index - 1 + featuredSeries.length) % featuredSeries.length);
  const next = () => setActiveIndex((index) => (index + 1) % featuredSeries.length);

  return (
    <main className="min-h-screen overflow-hidden">
      <header className="relative z-[3] flex h-[76px] items-center gap-[42px] border-b border-white/[0.055] bg-[#090d12] px-[6.1%] max-[1000px]:gap-[25px] max-md:h-16 max-md:gap-3 max-md:px-[5%] max-[380px]:gap-[9px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand /></Link>
        <nav className={`flex h-full shrink-0 items-stretch gap-[30px] max-[1000px]:gap-5 ${menuOpen ? "max-md:absolute max-md:top-[63px] max-md:right-0 max-md:left-0 max-md:z-[4] max-md:flex max-md:flex-col max-md:items-stretch max-md:gap-0 max-md:border-b max-md:border-white/10 max-md:bg-[#0c1116] max-md:px-[5%] max-md:pt-2 max-md:pb-[13px] max-md:shadow-xl" : "max-md:hidden"}`} aria-label="Main navigation">
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/">Home</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/movies">Movies</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-white no-underline after:absolute after:right-0 after:bottom-[-1px] after:left-0 after:h-0.5 after:bg-[#63c9ad] after:content-[''] max-md:min-h-[42px] max-md:after:right-auto max-md:after:bottom-[7px] max-md:after:w-[22px]" href="/series" aria-current="page">Series</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/#my-list">My List</Link>
        </nav>
        <label className="ml-auto flex h-[38px] w-[min(218px,22vw)] min-w-0 items-center gap-[9px] rounded-lg border border-white/10 bg-white/[0.035] px-[11px] text-[#898d9e] transition-colors focus-within:border-[#63c9ad]/60 max-md:h-[35px] max-md:w-[min(215px,42vw)] max-[380px]:w-[37vw] max-[380px]:px-2">
          <svg className="h-[18px] w-[18px] shrink-0 fill-none stroke-current stroke-[1.8]" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>
          <input className="w-full min-w-0 bg-transparent text-xs text-[#f4f2fb] outline-none placeholder:text-[#898d9e]" type="search" placeholder="Find a series..." aria-label="Search series" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button className="hidden h-[22px] w-[22px] shrink-0 place-items-center bg-transparent p-0 max-md:grid" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <svg className="h-[19px] w-[19px] fill-none stroke-current stroke-[1.8]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <button className="h-[33px] w-[33px] shrink-0 rounded-full border border-white/20 bg-gradient-to-br from-[#285b58] to-[#222f35] text-xs font-bold text-[#cbf2e6] max-md:h-[30px] max-md:w-[30px]" type="button" aria-label="Your profile">S</button>
      </header>

      {(warning || isLoading) && <p className="mx-auto max-w-[1500px] px-[6.1%] pt-4 text-[11px] text-[#a9cdbf] max-md:px-[5%]" role="status">{warning || "Connecting to TV and anime catalogs…"}</p>}

      <section
        className="group relative flex h-[min(640px,62vw)] min-h-[530px] items-center overflow-hidden bg-[#101814] bg-cover bg-[center_45%] transition-all duration-700 max-[1000px]:h-[58vw] max-[1000px]:min-h-[490px] max-md:h-[88vw] max-md:min-h-[540px] max-md:max-h-[670px] max-md:items-end max-md:bg-[58%_center]"
        style={{ backgroundImage: `url("${seriesImageUrl(featured.image, 1800)}")` }}
        aria-roledescription="carousel"
        aria-label="Featured series"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
        }}
      >
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#09110f_0%,rgba(9,17,15,0.93)_27%,rgba(9,17,15,0.66)_52%,rgba(9,17,15,0.1)_100%),linear-gradient(0deg,#090d12_0%,rgba(9,13,18,0.28)_25%,transparent_65%)] max-md:bg-[linear-gradient(90deg,rgba(9,17,15,0.45),rgba(9,17,15,0.07)),linear-gradient(0deg,#090d12_0%,rgba(9,13,18,0.88)_25%,rgba(9,13,18,0.05)_95%)]" />
        <div key={featured.id} className="relative z-[1] mb-[2px] ml-[9.5%] w-[min(540px,50%)] animate-rise-in max-[1000px]:w-[56%] max-md:mb-[68px] max-md:ml-[6%] max-md:w-[88%]">
          <span className="flex items-center gap-[9px] text-[9px] font-bold tracking-[2.4px] text-[#8de1c7]"><i className="h-px w-[23px] bg-[#63c9ad]" /> THE SERIES COLLECTION</span>
          <p className="mt-[30px] mb-2 text-[9px] font-bold tracking-[2px] text-[#a9e3cf] max-md:mt-6">{featured.tag ?? "STREAMHUB SERIES"}</p>
          <h1 className="m-0 font-serif text-[clamp(54px,7vw,88px)] font-normal leading-[0.98] tracking-[-3.5px] text-[#f3f5ef] max-md:text-[clamp(49px,11vw,74px)]">{featured.title}</h1>
          <p className="mt-[11px] mb-[17px] text-[9px] font-semibold tracking-[2.5px] text-[#bacbc4]">{featured.tagline}</p>
          <div className="flex flex-wrap items-center gap-[13px] text-[11px] text-[#d3d9d4] max-[380px]:gap-2">
            <span className="font-bold text-[#a9e6c1]">98% for you</span><span>{featured.year}</span>
            <span className="inline-flex items-center gap-1"><StarIcon /> {featured.rating}</span>
            <span>{featured.seasons} {featured.seasons === 1 ? "Season" : "Seasons"}</span>
            <span className="rounded-[2px] border border-white/30 px-[5px] py-[3px] text-[8px] font-bold tracking-wide">4K UHD</span>
          </div>
          <p className="mt-[18px] mb-[21px] max-w-[410px] text-xs leading-[1.8] text-[#c0c9c4] max-md:mt-[13px] max-md:mb-[17px]">{featured.synopsis}</p>
          <div className="flex items-center gap-[17px]">
            <Link className="inline-flex min-h-[42px] items-center justify-center gap-[9px] rounded-[7px] bg-[#d9f6e9] px-[17px] text-xs font-bold text-[#10231d] no-underline transition hover:-translate-y-px hover:bg-white" href={`/series/${featured.id}`}><span className="h-0 w-0 border-y-[5px] border-y-transparent border-l-[7px] border-l-current" /> Explore series</Link>
            <span className="text-[10px] text-[#c0c9c4]">New episodes weekly</span>
          </div>
        </div>

        <div className="absolute right-[6.1%] bottom-[36px] z-[2] flex items-center gap-[10px] max-md:right-[5%] max-md:bottom-[20px]">
          <span className="mr-2 text-[9px] tracking-[1px] text-white/65">{String(featuredIndex + 1).padStart(2, "0")} <i className="mx-1 text-white/35">/</i> {String(featuredSeries.length).padStart(2, "0")}</span>
          <button className="grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-black/20 text-white transition hover:border-[#63c9ad] hover:text-[#8de1c7]" type="button" onClick={previous} aria-label="Previous featured series">←</button>
          <button className="grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-black/20 text-white transition hover:border-[#63c9ad] hover:text-[#8de1c7]" type="button" onClick={next} aria-label="Next featured series">→</button>
          <button className="ml-1 grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-black/20 text-[10px] text-white transition hover:border-[#63c9ad] hover:text-[#8de1c7]" type="button" onClick={() => setPaused((current) => !current)} aria-label={paused ? "Play featured slider" : "Pause featured slider"}>{paused ? "▶" : "Ⅱ"}</button>
        </div>
        <div className="absolute right-[6.1%] bottom-[85px] z-[2] flex gap-2 max-md:right-[5%] max-md:bottom-[68px]">
          {featuredSeries.map((show, index) => (
            <button key={show.id} className={`h-1 rounded-full transition-all duration-300 ${featuredIndex === index ? "w-8 bg-[#82ddc0]" : "w-3 bg-white/40 hover:bg-white/70"}`} type="button" onClick={() => setActiveIndex(index)} aria-label={`Show ${show.title}`} aria-current={featuredIndex === index ? "true" : undefined} />
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1500px] px-[6.1%] pt-[39px] pb-[70px] max-md:px-[5%] max-md:pt-[30px] max-md:pb-[50px]" aria-label="Browse series">
        <div className="flex items-end justify-between gap-6 max-md:items-start max-md:flex-col max-md:gap-[10px]">
          <div><p className="mb-[10px] text-[8px] font-bold tracking-[2px] text-[#78b8a2]">YOUR NEXT LONG STORY</p><h2 className="m-0 font-serif text-[clamp(25px,3.2vw,37px)] font-normal tracking-[-0.8px] text-[#f0f3ef]">Stay for <span className="text-[#79c7ab] italic">one more episode.</span></h2></div>
          <p className="m-0 mb-[3px] text-right text-[11px] leading-[1.8] text-[#999fa0] max-md:text-left">Characters you’ll miss. Worlds you’ll return to.<br />Find a series worth settling into.</p>
        </div>
        <div className="mt-[27px] flex items-center justify-between gap-5 border-y border-white/[0.08] py-[13px] max-md:items-start max-md:flex-col max-md:gap-[11px]">
          <div className="flex items-center gap-[5px] overflow-auto [scrollbar-width:none] max-md:w-full">
            {filters.map((filter) => <button className={`min-h-[30px] shrink-0 rounded-full border px-3 text-[10px] transition-colors ${activeFilter === filter ? "border-[#63c9ad]/30 bg-[#63c9ad]/10 text-[#a9e3cf]" : "border-transparent text-[#9c9fa0] hover:text-[#f1f3ef]"}`} key={filter} type="button" onClick={() => setActiveFilter(filter)}>{filter}</button>)}
          </div>
          <label className="flex shrink-0 items-center gap-2 text-[10px] text-[#858b8a] max-md:self-end"><span>Sort by</span><select className="rounded-[5px] border border-white/10 bg-[#111715] px-2 py-1.5 text-[10px] text-[#e3e7e3] outline-none focus:border-[#63c9ad]/50" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option>Featured</option><option>Top rated</option><option>Newest</option></select></label>
        </div>
        <div className="mt-[26px] mb-[15px] flex items-center justify-between">
          <div className="flex items-center gap-[10px]"><span className="h-px w-[15px] bg-[#63c9ad]" /><h3 className="m-0 text-[13px] font-semibold text-[#e5e9e5]">{activeFilter === "All series" ? "All series" : activeFilter + " series"}</h3></div>
          <span className="text-[9px] tracking-[1px] text-[#777e7c]">{String(visibleSeries.length).padStart(2, "0")} SHOWS</span>
        </div>
        {visibleSeries.length > 0 ? (
          <div className="grid grid-cols-4 gap-x-[17px] gap-y-[26px] max-[1000px]:grid-cols-3 max-md:grid-cols-2 max-md:gap-x-[13px] max-md:gap-y-[22px]">
            {visibleSeries.map((show, index) => (
              <article className="group min-w-0 animate-card-in" key={show.id}>
                <Link className="relative block aspect-[0.78/1] overflow-hidden rounded-[5px] bg-[#171d1b] bg-cover bg-center no-underline transition duration-200 hover:-translate-y-1 hover:shadow-[0_13px_27px_rgba(0,0,0,0.35)] max-md:aspect-[0.76/1]" style={{ backgroundImage: `url("${seriesImageUrl(show.image, 700)}")` }} href={`/series/${show.id}`} aria-label={`View ${show.title}`}>
                  <span className="absolute top-[10px] left-[11px] z-[1] text-[8px] font-bold tracking-[1px] text-white/80">{String(index + 1).padStart(2, "0")}</span>
                  {show.tag && <span className="absolute top-[10px] right-[9px] z-[1] rounded-[2px] border border-[#8de1c7]/45 bg-[#07120f]/45 px-1.5 py-[5px] text-[8px] font-bold tracking-[1px] text-[#d5f3e7] backdrop-blur-sm">{show.tag}</span>}
                  <span className="absolute inset-0 z-[2] flex items-center justify-center gap-[9px] bg-[#080e0c]/45 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"><span className="grid h-8 w-8 place-items-center rounded-full border border-white/75"><span className="h-0 w-0 border-y-[5px] border-y-transparent border-l-[7px] border-l-current" /></span>View series</span>
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 top-[35%] bg-[linear-gradient(0deg,rgba(6,10,8,0.48),transparent)]" />
                </Link>
                <div className="px-px pt-[10px]">
                  <div className="flex items-center justify-between gap-2"><Link className="overflow-hidden text-ellipsis whitespace-nowrap text-xs font-semibold text-[#e6e9e5] no-underline hover:text-[#8de1c7]" href={`/series/${show.id}`}>{show.title}</Link><span className="shrink-0 rounded border border-white/10 px-1.5 py-1 text-[8px] text-[#a4aaa7]">{show.seasons} {show.seasons === 1 ? "S" : "S"}</span></div>
                  <div className="mt-1 flex items-center gap-[6px] text-[9px] text-[#8d9491] max-md:gap-[5px] max-md:text-[8px]"><span>{show.category}</span><i className="h-0.5 w-0.5 rounded-full bg-[#646b68]" /><span>{show.year}</span><i className="h-0.5 w-0.5 rounded-full bg-[#646b68]" /><span className="inline-flex items-center gap-1 text-[#c4c6bf]"><StarIcon /> {show.rating}</span><span className="ml-auto max-md:hidden">{show.episodes} episodes</span></div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex min-h-[230px] flex-col items-center justify-center text-center text-[#e6e9e5]"><span className="font-serif text-[23px]">No series in this chapter.</span><p className="mt-2 mb-[14px] text-[11px] text-[#929998]">Try a different title or genre.</p><button className="rounded border border-[#63c9ad]/30 bg-[#63c9ad]/10 px-[13px] py-2 text-[10px] text-[#a9e3cf]" type="button" onClick={() => { setSearch(""); setActiveFilter("All series"); }}>Clear filters</button></div>
        )}
      </section>

      <footer className="flex min-h-[76px] items-center gap-[22px] border-t border-white/[0.08] px-[6.1%] text-[8px] tracking-[1px] text-[#777e7c] max-md:min-h-[68px] max-md:gap-3 max-md:px-[5%] max-md:text-[7px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand small /></Link><span className="max-md:hidden">MADE FOR THE LOVE OF A GOOD STORY</span><span className="ml-auto">© 2025 STREAMHUB</span>
      </footer>
    </main>
  );
}
