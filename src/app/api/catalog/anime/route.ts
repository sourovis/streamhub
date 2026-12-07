import { getAnimeCatalog } from "@/lib/catalog/service";

export async function GET() {
  return Response.json(await getAnimeCatalog());
}
