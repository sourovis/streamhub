import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getMovieById, getSeriesById } from "@/lib/catalog/service";
import WatchExperience from "../../watch-experience";

type WatchPageProps = {
  params: Promise<{ type: string; id: string }>;
  searchParams: Promise<{ season?: string; episode?: string }>;
};

function positiveNumber(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback;
  return /^[1-9]\d{0,3}$/.test(value) ? Number(value) : null;
}

async function WatchPageContent({ params, searchParams }: WatchPageProps) {
  const [{ type, id }, query] = await Promise.all([params, searchParams]);
  if (type === "movie") {
    const movie = await getMovieById(id);
    if (!movie) notFound();
    return <WatchExperience item={movie} mediaType="movie" />;
  }
  if (type === "series") {
    const season = positiveNumber(query.season, 1);
    const episode = positiveNumber(query.episode, 1);
    if (season === null || episode === null) notFound();
    const show = await getSeriesById(id, season);
    if (!show || season > show.seasons) notFound();
    const selectedEpisode = show.episodeList.find((item) => item.number === episode);
    if (!selectedEpisode) notFound();
    return (
      <WatchExperience
        item={show}
        mediaType="series"
        season={season}
        episode={episode}
        episodeTitle={selectedEpisode.title}
      />
    );
  }
  notFound();
}

export default function WatchPage(props: WatchPageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#070a0d]" aria-label="Loading watch page" />}>
      <WatchPageContent {...props} />
    </Suspense>
  );
}
