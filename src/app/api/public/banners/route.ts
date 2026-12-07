import { db } from "@/lib/admin/database";

type BannerRow = {
  id: string;
  title: string;
  description: string;
  content_id: string;
  type: "movie" | "series" | "anime";
  desktop_artwork: string;
  mobile_artwork: string;
  cta_label: string;
};

export async function GET(request: Request) {
  const search = new URL(request.url).search;
  void search;
  const items = db.prepare(
    `SELECT b.id, b.title, b.description, b.content_id, c.type,
      b.desktop_artwork, b.mobile_artwork, b.cta_label
     FROM banners b
     JOIN catalog_content c ON c.id = b.content_id
     WHERE b.enabled = 1 AND c.status = 'published' AND c.rights_verified = 1
     ORDER BY b.position, b.updated_at DESC LIMIT 10`,
  ).all() as BannerRow[];
  return Response.json({
    items: items.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      image: item.desktop_artwork,
      mobileImage: item.mobile_artwork || item.desktop_artwork,
      ctaLabel: item.cta_label,
      href: item.type === "movie" ? `/movies/admin-${item.content_id}` : `/series/admin-${item.content_id}`,
    })),
  });
}
