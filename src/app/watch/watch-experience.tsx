import Link from "next/link";
import type { Movie, Series } from "@/lib/catalog/types";
import WatchPlayer from "./watch-player";

type WatchExperienceProps =
  | { item: Movie; mediaType: "movie" }
  | { item: Series; mediaType: "series"; season: number; episode: number; episodeTitle: string };

function Brand() {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-[-0.4px] text-white">
      <span className="grid h-7 w-7 rotate-[-8deg] place-items-center rounded-lg bg-gradient-to-br from-[#f0dfc0] to-[#a8804a]">
        <span className="ml-0.5 h-0 w-0 rotate-[8deg] border-y-[5px] border-y-transparent border-l-[7px] border-l-[#17130e]" />
      </span>
      stream<span className="-ml-2 text-[#d9bd8e]">hub</span>
    </span>
  );
}

export default function WatchExperience(props: WatchExperienceProps) {
  const { item, mediaType } = props;
  const title = mediaType === "series"
    ? `${item.title} · S${String(props.season).padStart(2, "0")}:E${String(props.episode).padStart(2, "0")} — ${props.episodeTitle}`
    : item.title;
  const detailHref = mediaType === "movie"
    ? `/movies/${encodeURIComponent(item.id)}`
    : `/series/${encodeURIComponent(item.id)}`;

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_55%_-20%,rgba(180,151,108,.12),transparent_50%),#080b0f] text-[#e9eeee]">
      <header className="sticky top-0 z-10 border-b border-white/[0.07] bg-[#080b0f]/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-[1500px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <Link className="no-underline" href="/" aria-label="Streamhub home"><Brand /></Link>
          <div className="hidden items-center gap-2 text-[10px] tracking-[1.4px] text-[#849095] sm:flex">
            <Link className="text-inherit no-underline transition hover:text-white" href={mediaType === "movie" ? "/movies" : "/series"}>{mediaType === "movie" ? "FILMS" : "SERIES"}</Link>
            <span className="text-white/25">/</span><span className="max-w-56 truncate text-[#d9c7a8]">{item.title.toUpperCase()}</span>
          </div>
          <Link className="rounded-full border border-white/10 px-3.5 py-2 text-[10px] text-[#c2ccce] no-underline transition hover:border-white/25 hover:text-white" href={detailHref}>Title details <span aria-hidden="true">↗</span></Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-6 sm:px-7 sm:pt-9 lg:px-12 lg:pt-11">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-[9px] font-semibold tracking-[2.4px] text-[#c8aa79]">NOW SHOWING</p>
            <h1 className="m-0 max-w-4xl text-xl font-medium leading-snug tracking-[-0.5px] text-white sm:text-[26px]">{title}</h1>
            <p className="mb-0 mt-2 text-[11px] text-[#919da0]">{item.year} <span className="mx-1.5 text-white/20">·</span> {item.category} <span className="mx-1.5 text-white/20">·</span> <span className="text-[#d6c7a8]">★</span> {item.rating}</p>
          </div>
          <p className="mb-1 hidden max-w-[250px] text-right text-[10px] leading-5 text-[#748186] lg:block">A quieter place to settle in.<br />Make the most of the moment.</p>
        </div>

        <div className={`grid items-start gap-6 ${mediaType === "series" ? "xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
          <div className="min-w-0">
            <WatchPlayer
              key={`${mediaType}:${item.id}:${mediaType === "series" ? `${props.season}:${props.episode}` : ""}`}
              contentId={item.id}
              mediaType={mediaType}
              title={title}
              poster={item.image}
              {...(mediaType === "series" ? { season: props.season, episode: props.episode } : {})}
            />
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="mb-1 text-[9px] font-semibold tracking-[1.7px] text-[#b8a47f]">{mediaType === "movie" ? "THE FEATURE" : `SEASON ${String(props.season).padStart(2, "0")} · EPISODE ${String(props.episode).padStart(2, "0")}`}</p>
                <h2 className="m-0 text-sm font-medium text-[#eef1ef]">{mediaType === "movie" ? item.title : props.episodeTitle}</h2>
              </div>
              {mediaType === "movie" && <span className="rounded-full border border-white/10 px-3 py-1.5 text-[10px] text-[#9ba6a7]">{item.runtime}</span>}
            </div>
            <p className="mb-0 mt-3 max-w-3xl text-[12px] leading-6 text-[#929ea0]">{mediaType === "movie" ? item.synopsis : item.episodeList.find((episode) => episode.number === props.episode)?.synopsis ?? item.synopsis}</p>
            {mediaType === "movie" && (
              <div className="mt-6 flex flex-wrap gap-2">
                <span className="rounded-full border border-white/[0.09] bg-white/[0.025] px-3 py-1.5 text-[9px] text-[#aeb9ba]">{item.category}</span>
                <span className="rounded-full border border-white/[0.09] bg-white/[0.025] px-3 py-1.5 text-[9px] text-[#aeb9ba]">{item.year}</span>
                <span className="rounded-full border border-white/[0.09] bg-white/[0.025] px-3 py-1.5 text-[9px] text-[#aeb9ba]">Rated {item.rating} / 10</span>
              </div>
            )}
          </div>

          {mediaType === "series" && (
            <aside className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c1115]" aria-label="Episode guide">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-4">
                <div><p className="mb-1 text-[8px] font-semibold tracking-[1.6px] text-[#a18d6a]">EPISODE GUIDE</p><h2 className="m-0 text-xs font-medium text-white">{item.title}</h2></div>
                {item.seasons > 1 && <span className="text-[9px] text-[#8c9899]">{item.seasons} seasons</span>}
              </div>
              {item.seasons > 1 && (
                <nav className="flex gap-1 overflow-x-auto border-b border-white/[0.06] px-3 py-2" aria-label="Choose season">
                  {Array.from({ length: item.seasons }, (_, index) => {
                    const season = index + 1;
                    return (
                      <Link
                        key={season}
                        className={`shrink-0 rounded-md px-2.5 py-1.5 text-[9px] no-underline transition ${season === props.season ? "bg-[#d6c29d]/15 text-[#e6d1aa]" : "text-[#899597] hover:bg-white/[0.05] hover:text-white"}`}
                        href={`/watch/series/${encodeURIComponent(item.id)}?season=${season}&episode=1`}
                        aria-current={season === props.season ? "page" : undefined}
                      >S{String(season).padStart(2, "0")}</Link>
                    );
                  })}
                </nav>
              )}
              <div className="max-h-[570px] space-y-1 overflow-y-auto p-2">
                {item.episodeList.length ? item.episodeList.map((episode) => {
                  const selected = episode.number === props.episode;
                  return (
                    <Link
                      className={`group flex gap-3 rounded-lg p-2.5 no-underline transition ${selected ? "bg-[#d6c29d]/10 ring-1 ring-inset ring-[#d6c29d]/20" : "hover:bg-white/[0.04]"}`}
                      href={`/watch/series/${encodeURIComponent(item.id)}?season=${props.season}&episode=${episode.number}`}
                      key={episode.number}
                      aria-current={selected ? "page" : undefined}
                    >
                      <span className="grid h-[58px] w-[92px] shrink-0 place-items-center rounded-md bg-[linear-gradient(135deg,#18221f,#101413)] text-[10px] text-[#cbb890]">
                        {selected ? "PLAYING" : `EP ${String(episode.number).padStart(2, "0")}`}
                      </span>
                      <span className="min-w-0 py-1">
                        <span className={`block truncate text-[10px] font-medium ${selected ? "text-[#ead7b3]" : "text-[#cbd3d2] group-hover:text-white"}`}>{episode.title}</span>
                        <span className="mt-1 block text-[9px] text-[#788587]">{episode.runtime}</span>
                        <span className="mt-1 line-clamp-2 text-[9px] leading-4 text-[#899496]">{episode.synopsis}</span>
                      </span>
                    </Link>
                  );
                }) : <p className="px-3 py-6 text-center text-[10px] leading-5 text-[#849092]">Episode details are not available for this season.</p>}
              </div>
            </aside>
          )}
        </div>
        <div className="mt-8 border-t border-white/[0.07] pt-5">
          <Link className="text-[10px] text-[#c7b38e] no-underline transition hover:text-white" href={detailHref}>← Back to {mediaType === "movie" ? "film" : "series"} details</Link>
          <span className="ml-3 text-[9px] text-[#667275]">Only use playback sources you are licensed to distribute.</span>
        </div>
      </div>
    </main>
  );
}
