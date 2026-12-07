import { getMovieById } from "@/lib/catalog/service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const movie = await getMovieById(id);

  if (!movie) {
    return Response.json({ error: "Movie not found" }, { status: 404 });
  }

  return Response.json(movie);
}
