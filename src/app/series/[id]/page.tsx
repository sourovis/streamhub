import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSeriesById, getSeriesRecommendations } from "@/lib/catalog/service";
import SeriesDetail from "./series-detail";

type SeriesPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: SeriesPageProps): Promise<Metadata> {
  const { id } = await params;
  const show = await getSeriesById(id);

  if (!show) {
    return { title: "Series not found | Streamhub" };
  }

  return {
    title: `${show.title} | Streamhub`,
    description: show.synopsis,
  };
}

async function SeriesPageContent({ params }: SeriesPageProps) {
  const { id } = await params;
  const show = await getSeriesById(id);

  if (!show) {
    notFound();
  }

  const recommendations = await getSeriesRecommendations(show.id);
  return <SeriesDetail show={show} recommendations={recommendations} />;
}

export default function SeriesPage({ params }: SeriesPageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#090d12]" />}>
      <SeriesPageContent params={params} />
    </Suspense>
  );
}
