import { getMovieCatalog } from "@/lib/catalog/service";

export async function GET(request: Request) {
  void new URL(request.url).search;
  return Response.json(await getMovieCatalog());
}
