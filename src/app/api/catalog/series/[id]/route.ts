import { getSeriesById } from "@/lib/catalog/service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const seasonParam = new URL(request.url).searchParams.get("season");
  if (seasonParam !== null && !/^[1-9]\d{0,3}$/.test(seasonParam)) {
    return Response.json({ error: "Season must be a positive integer." }, { status: 400 });
  }
  const show = await getSeriesById(id, seasonParam ? Number(seasonParam) : 1);

  if (!show) {
    return Response.json({ error: "Series not found" }, { status: 404 });
  }

  return Response.json(show);
}
