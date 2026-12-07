"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { seriesImageUrl } from "@/lib/catalog/images";
import type { Episode, Series } from "@/lib/catalog/types";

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

export default function SeriesDetail({ show, recommendations }: { show: Series; recommendations: Series[] }) {
  const [saved, setSaved] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [season, setSeason] = useState(1);
  const [seasonData, setSeasonData] = useState<{ season: number; episodes: Episode[]; error?: string } | null>(null);
  const loadRemoteSeason = season > 1 && show.source === "tmdb";
  const currentSeasonData = seasonData?.season === season ? seasonData : null;
  const episodes = loadRemoteSeason ? currentSeasonData?.episodes ?? [] : show.episodeList;
  const episodesLoading = loadRemoteSeason && !currentSeasonData;
  const episodesError = currentSeasonData?.error ?? "";

  useEffect(() => {
    if (!loadRemoteSeason) return;

    const controller = new AbortController();
    async function loadSeason() {
      try {
        const response = await fetch(`/api/catalog/series/${encodeURIComponent(show.id)}?season=${season}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json() as { episodeList?: Series["episodeList"]; error?: string };
        if (!response.ok || !Array.isArray(result.episodeList)) {
          throw new Error(result.error || "Season episodes could not be loaded.");
        }
        setSeasonData({ season, episodes: result.episodeList });
      } catch (error) {
        if (controller.signal.aborted) return;
        setSeasonData({
          season,
          episodes: [],
          error: error instanceof Error ? error.message : "Season episodes could not be loaded.",
        });
      }
    }

    void loadSeason();
    return () => controller.abort();
  }, [loadRemoteSeason, season, show.id]);

  return (
    <main className="min-h-screen overflow-hidden">
      <header className="relative z-[3] flex h-[76px] items-center gap-[38px] border-b border-white/[0.055] bg-[#090d12] px-[6.1%] max-[1000px]:gap-[22px] max-md:h-16 max-md:gap-3 max-md:px-[5%] max-[380px]:gap-[9px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand /></Link>
        <nav className={`flex h-full shrink-0 items-stretch gap-7 max-[1000px]:gap-[19px] ${menuOpen ? "max-md:absolute max-md:top-[63px] max-md:right-0 max-md:left-0 max-md:z-[4] max-md:flex max-md:flex-col max-md:items-stretch max-md:gap-0 max-md:border-b max-md:border-white/10 max-md:bg-[#0c1116] max-md:px-[5%] max-md:pt-2 max-md:pb-[13px] max-md:shadow-xl" : "max-md:hidden"}`} aria-label="Main navigation">
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/">Home</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/movies">Movies</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-white no-underline after:absolute after:right-0 after:bottom-[-1px] after:left-0 after:h-0.5 after:bg-[#63c9ad] after:content-[''] max-md:min-h-[42px] max-md:after:right-auto max-md:after:bottom-[7px] max-md:after:w-[22px]" href="/series" aria-current="page">Series</Link>
          <Link className="relative flex h-full items-center px-px text-[13px] font-medium text-[#989bab] no-underline hover:text-white max-md:min-h-[42px]" href="/#my-list">My List</Link>
        </nav>
        <Link className="ml-auto inline-flex items-center gap-2 text-[11px] text-[#b6bdb8] no-underline transition hover:text-[#8de1c7] max-md:hidden" href="/series">All series <span className="text-[#8de1c7]" aria-hidden="true">↗</span></Link>
        <button className="hidden h-[22px] w-[22px] shrink-0 place-items-center bg-transparent p-0 max-md:grid" type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <svg className="h-[19px] w-[19px] fill-none stroke-current stroke-[1.8]" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <button className="h-[33px] w-[33px] shrink-0 rounded-full border border-white/20 bg-gradient-to-br from-[#285b58] to-[#222f35] text-xs font-bold text-[#cbf2e6] max-md:h-[30px] max-md:w-[30px]" type="button" aria-label="Your profile">S</button>
      </header>

      <section className="relative flex h-[min(690px,67vw)] min-h-[570px] items-center overflow-hidden bg-[#101814] bg-cover bg-[center_45%] max-[1000px]:h-[65vw] max-[1000px]:min-h-[550px] max-md:h-[100vw] max-md:min-h-[570px] max-md:max-h-[690px] max-md:items-end max-md:bg-[58%_center]" style={{ backgroundImage: `url("${seriesImageUrl(show.image, 1800)}")` }} aria-labelledby="series-title">
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#09110f_0%,rgba(9,17,15,0.94)_27%,rgba(9,17,15,0.68)_52%,rgba(9,17,15,0.1)_100%),linear-gradient(0deg,#090d12_0%,rgba(9,13,18,0.32)_20%,transparent_62%)] max-md:bg-[linear-gradient(90deg,rgba(9,17,15,0.42),rgba(9,17,15,0.06)),linear-gradient(0deg,#090d12_0%,rgba(9,13,18,0.91)_28%,rgba(9,13,18,0.07)_95%)]" />
        <div className="relative z-[1] ml-[9.5%] w-[min(610px,56%)] animate-rise-in max-[1000px]:w-[61%] max-md:mb-[58px] max-md:ml-[6%] max-md:w-[88%]">
          <div className="mb-[35px] flex items-center gap-[10px] text-[8px] font-semibold tracking-[1.6px] text-white/50 max-md:mb-[22px]">
            <Link className="text-[#8de1c7] no-underline hover:text-white" href="/series">SERIES</Link><span>/</span><span>{show.category.toUpperCase()}</span>
          </div>
          <span className="text-[9px] font-bold tracking-[2px] text-[#a9e3cf]">{show.tag ?? "A STREAMHUB SERIES"}</span>
          <h1 id="series-title" className="mt-[13px] mb-[6px] max-w-[700px] font-serif text-[clamp(52px,7vw,86px)] font-normal leading-none tracking-[-3.4px] text-[#f3f5ef] max-md:text-[clamp(49px,11vw,71px)] max-md:tracking-[-2px]">{show.title}</h1>
          <p className="mt-3 mb-[18px] text-[9px] font-semibold tracking-[2.5px] text-[#bacbc4]">{show.tagline}</p>
          <div className="flex flex-wrap items-center gap-[13px] text-[11px] text-[#d3d9d4] max-[380px]:gap-2 max-[380px]:text-[10px]">
            <span className="font-bold text-[#a9e6c1]">98% for you</span><span>{show.year}</span><span className="inline-flex items-center gap-1"><StarIcon /> {show.rating}</span>
            <span>{show.seasons} {show.seasons === 1 ? "Season" : "Seasons"}</span><span>{show.episodes} Episodes</span><span className="rounded-[2px] border border-white/30 px-[5px] py-[3px] text-[8px] font-bold tracking-wide">4K UHD</span>
          </div>
          <p className="mt-[19px] mb-[22px] max-w-[455px] text-xs leading-[1.85] text-[#c3c9c5] max-md:mt-[13px] max-md:mb-[18px] max-md:max-w-[470px] max-md:text-[11px]">{show.synopsis}</p>
          <div className="flex items-center gap-[18px] max-[380px]:gap-3">
            <a className="inline-flex min-h-[43px] items-center gap-[9px] rounded-[5px] border border-[#63c9ad]/50 bg-[#63c9ad]/15 px-[14px] text-[11px] font-semibold text-[#c8f2e2] no-underline transition hover:bg-[#c8f2e2] hover:text-[#10231d]" href="#episodes">
              <span className="h-0 w-0 border-y-[5px] border-y-transparent border-l-[7px] border-l-current" /> Browse episodes
            </a>
            <Link className="inline-flex min-h-[43px] items-center gap-[9px] rounded-[5px] bg-[#d9f6e9] px-[14px] text-[11px] font-semibold text-[#10231d] no-underline transition hover:bg-white" href={`/watch/series/${encodeURIComponent(show.id)}?season=1&episode=1`}>
              Watch now <span aria-hidden="true">→</span>
            </Link>
            <button className={`inline-flex min-h-[38px] items-center gap-2 bg-transparent text-[11px] text-[#d9e0db] transition hover:text-[#8de1c7] ${saved ? "text-[#8de1c7]" : ""}`} type="button" onClick={() => setSaved((current) => !current)}><span className={`grid h-[27px] w-[27px] place-items-center rounded-full border border-white/40 text-[17px] font-light ${saved ? "border-[#63c9ad] bg-[#63c9ad]/15 text-[#8de1c7]" : ""}`}>{saved ? "✓" : "+"}</span>{saved ? "Added to My List" : "Add to My List"}</button>
          </div>
        </div>
        <div className="absolute right-[6.1%] bottom-9 flex items-center gap-[11px] text-[8px] tracking-[1.2px] text-white/55 max-md:right-[6%] max-md:bottom-[22px]"><span className="text-[#a9e3cf]">STREAMHUB SERIES</span><i className="h-px w-6 bg-white/35" />{String(show.id).padStart(2, "0")}</div>
      </section>

      <section className="mx-auto grid max-w-[1200px] grid-cols-[minmax(0,1.5fr)_minmax(220px,0.7fr)] gap-[clamp(50px,10vw,150px)] px-[6.1%] pt-[59px] pb-[56px] max-md:grid-cols-1 max-md:gap-[27px] max-md:px-[6%] max-md:pt-[40px] max-md:pb-[42px]">
        <div>
          <p className="mb-[14px] text-[8px] font-bold tracking-[2px] text-[#78b8a2]">THE SERIES</p>
          <h2 className="m-0 font-serif text-[clamp(31px,4vw,45px)] font-normal leading-[1.16] tracking-[-0.8px] text-[#f1f3ef]">There’s always<br /><em className="text-[#79c7ab]">another chapter.</em></h2>
          <p className="mt-[17px] max-w-[515px] text-xs leading-[1.85] text-[#b8bfbb]">{show.synopsis}</p>
          <p className="mt-[10px] max-w-[515px] text-[11px] leading-[1.85] text-[#858d89]">Settle into {show.seasons} {show.seasons === 1 ? "season" : "seasons"} and {show.episodes} episodes of {show.category.toLowerCase()} storytelling.</p>
        </div>
        <aside className="self-center border-t border-white/10 max-md:w-full" aria-label="Series information">
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#858d89]">GENRE</span><strong className="text-right text-[10px] font-medium text-[#e5e9e5]">{show.category}</strong></div>
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#858d89]">FIRST RELEASE</span><strong className="text-right text-[10px] font-medium text-[#e5e9e5]">{show.year}</strong></div>
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#858d89]">SEASONS</span><strong className="text-right text-[10px] font-medium text-[#e5e9e5]">{show.seasons}</strong></div>
          <div className="flex min-h-[49px] items-center justify-between gap-4 border-b border-white/10"><span className="text-[8px] tracking-[1px] text-[#858d89]">STREAMHUB RATING</span><strong className="inline-flex items-center gap-[5px] text-right text-[10px] font-medium text-[#dce4de]"><StarIcon /> {show.rating} <small className="text-[8px] text-[#888f8c]">/ 10</small></strong></div>
        </aside>
      </section>

      <section className="border-t border-white/[0.08] px-[6.1%] pt-[37px] pb-[55px] max-md:px-[5%] max-md:pt-[30px] max-md:pb-[42px]" id="episodes" aria-labelledby="episodes-title">
        <div className="mx-auto max-w-[1300px]">
          <div className="mb-[19px] flex items-end justify-between gap-5">
            <div><p className="mb-[7px] text-[8px] font-bold tracking-[2px] text-[#78b8a2]">YOUR NEXT WATCH</p><h2 id="episodes-title" className="m-0 font-serif text-[25px] font-normal text-[#edf0ec] max-md:text-[22px]">Episodes</h2></div>
            <label className="flex items-center gap-2 text-[9px] text-[#898f8c]"><span>SEASON</span><select className="rounded border border-white/10 bg-[#111715] px-2 py-1.5 text-[10px] text-[#e3e7e3] outline-none focus:border-[#63c9ad]/50" value={season} onChange={(event) => setSeason(Number(event.target.value))}>{Array.from({ length: show.seasons }, (_, index) => <option key={index + 1} value={index + 1}>Season {index + 1}</option>)}</select></label>
          </div>
          <div className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-2 max-md:grid-cols-1 max-md:gap-3">
            {episodes.map((episode) => (
              <article className="overflow-hidden rounded-md border border-white/[0.08] bg-[#101612] transition-colors hover:border-[#63c9ad]/35" key={`${season}-${episode.number}`}>
                <div className="relative flex aspect-video items-center justify-center bg-cover bg-center" style={{ backgroundImage: `url("${seriesImageUrl(show.image, 720)}")` }}>
                  <div className="absolute inset-0 bg-[#07100c]/55" />
                  <Link className="relative grid h-11 w-11 place-items-center rounded-full border border-white/60 bg-black/20 text-white no-underline transition hover:scale-105 hover:bg-[#63c9ad]/50" href={`/watch/series/${encodeURIComponent(show.id)}?season=${season}&episode=${episode.number}`} aria-label={`Watch ${episode.title}`}><span className="ml-1 h-0 w-0 border-y-[6px] border-y-transparent border-l-[8px] border-l-current" /></Link>
                  <span className="absolute left-3 top-3 text-[9px] font-bold tracking-[1px] text-white/80">S{String(season).padStart(2, "0")} · E{String(episode.number).padStart(2, "0")}</span>
                  <span className="absolute right-3 bottom-3 rounded bg-black/55 px-1.5 py-1 text-[9px] text-white">{episode.runtime}</span>
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3"><h3 className="m-0 text-[13px] font-semibold text-[#e8ece8]">{episode.title}</h3>
                    <Link className="shrink-0 rounded border border-[#63c9ad]/30 bg-[#63c9ad]/10 px-2 py-1 text-[9px] font-semibold text-[#a9e3cf] no-underline transition-colors hover:bg-[#63c9ad]/20" href={`/watch/series/${encodeURIComponent(show.id)}?season=${season}&episode=${episode.number}`}>Watch</Link>
                  </div>
                  <p className="mb-0 mt-2 text-[10px] leading-[1.7] text-[#9ba39e]">{episode.synopsis}</p>
                </div>
              </article>
            ))}
          </div>
          {episodesLoading && <p className="mt-4 text-[10px] text-[#9ba39e]" role="status">Loading season {season}…</p>}
          {episodesError && <p className="mt-4 text-[10px] text-rose-200" role="alert">{episodesError}</p>}
          {!episodesLoading && !episodesError && episodes.length === 0 && <p className="mt-4 text-[10px] text-[#9ba39e]" role="status">No episode details are available for this season.</p>}
        </div>
      </section>

      <section className="border-t border-white/[0.08] bg-[radial-gradient(ellipse_at_75%_0%,rgba(67,160,130,0.05),transparent_38%),#0b0f11] px-[6.1%] pt-[37px] pb-16 max-md:px-[5%] max-md:pt-[30px] max-md:pb-12" aria-labelledby="more-series-title">
        <div className="mx-auto mb-[19px] flex max-w-[1300px] items-end justify-between gap-5">
          <div><p className="mb-[7px] text-[8px] font-bold tracking-[2px] text-[#78b8a2]">KEEP EXPLORING</p><h2 id="more-series-title" className="m-0 font-serif text-[25px] font-normal text-[#edf0ec] max-md:text-[22px]">More series to get lost in</h2></div>
          <Link className="mb-0.5 text-[10px] text-[#8de1c7] no-underline hover:text-white" href="/series">View all series <span aria-hidden="true">→</span></Link>
        </div>
        <div className="mx-auto grid max-w-[1300px] grid-cols-4 gap-4 max-[1000px]:gap-3 max-md:grid-cols-2 max-md:gap-x-3 max-md:gap-y-[18px]">
          {recommendations.map((recommendation, index) => (
            <Link className="group min-w-0 text-inherit no-underline" href={`/series/${recommendation.id}`} key={recommendation.id}>
              <div className="relative aspect-[1.3/1] overflow-hidden rounded bg-[#161c19] bg-cover bg-center transition duration-200 group-hover:-translate-y-[3px] group-hover:brightness-110 max-md:aspect-[1.22/1]" style={{ backgroundImage: `url("${seriesImageUrl(recommendation.image, 600)}")` }}>
                <span className="absolute top-[9px] left-[10px] text-[8px] font-bold tracking-[1px] text-white [text-shadow:0_1px_5px_rgba(0,0,0,0.7)]">{String(index + 1).padStart(2, "0")}</span>
                <span className="absolute right-[9px] bottom-[9px] grid h-[26px] w-[26px] place-items-center rounded-full border border-white/60 bg-[#0a0a0d]/35 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">↗</span>
              </div>
              <div className="flex items-center justify-between gap-2 px-px pt-[9px] max-md:items-start max-md:flex-col max-md:gap-1">
                <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-medium text-[#e4e9e5]">{recommendation.title}</strong>
                <span className="shrink-0 text-[8px] text-[#858d89]">{recommendation.category} <i className="mx-1 inline-block h-0.5 w-0.5 rounded-full bg-[#777e7a] align-middle" /> {recommendation.year}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <footer className="flex min-h-[76px] items-center gap-[22px] border-t border-white/[0.08] px-[6.1%] text-[8px] tracking-[1px] text-[#777e7c] max-md:min-h-[68px] max-md:gap-3 max-md:px-[5%] max-md:text-[7px]">
        <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand small /></Link><span className="max-md:hidden">MADE FOR THE LOVE OF A GOOD STORY</span><span className="ml-auto">© 2025 STREAMHUB</span>
      </footer>
    </main>
  );
}
