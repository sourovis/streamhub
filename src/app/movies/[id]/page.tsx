import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getMovieById, getMovieRecommendations } from "@/lib/catalog/service";
import MovieDetail from "./movie-detail";

type MoviePageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: MoviePageProps): Promise<Metadata> {
  const { id } = await params;
  const movie = await getMovieById(id);

  if (!movie) {
    return { title: "Movie not found | Streamhub" };
  }

  return {
    title: `${movie.title} | Streamhub`,
    description: movie.synopsis,
  };
}

async function MoviePageContent({ params }: MoviePageProps) {
  const { id } = await params;
  const movie = await getMovieById(id);

  if (!movie) {
    notFound();
  }

  const recommendations = await getMovieRecommendations(movie.id);
  return <MovieDetail movie={movie} recommendations={recommendations} />;
}

export default function MoviePage({ params }: MoviePageProps) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#090b12]" />}>
      <MoviePageContent params={params} />
    </Suspense>
  );
}
