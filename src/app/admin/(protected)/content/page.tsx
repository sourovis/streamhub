import { requireStaffPermission } from "@/lib/admin/auth";
import { db } from "@/lib/admin/database";
import ContentWorkspace, { type AdminContent } from "./workspace";

type ContentRow = Omit<AdminContent, "genres" | "tags" | "audio_languages" | "subtitle_languages" | "rights_verified" | "featured" | "trending"> & {
  genres: string;
  tags: string;
  audio_languages: string;
  subtitle_languages: string;
  rights_verified: number;
  featured: number;
  trending: number;
};

function decodeContent(row: ContentRow) {
  return {
    ...row,
    genres: JSON.parse(row.genres || "[]") as string[],
    tags: JSON.parse(row.tags || "[]") as string[],
    audio_languages: JSON.parse(row.audio_languages || "[]") as string[],
    subtitle_languages: JSON.parse(row.subtitle_languages || "[]") as string[],
    rights_verified: Boolean(row.rights_verified),
    featured: Boolean(row.featured),
    trending: Boolean(row.trending),
  };
}

export default async function AdminContentPage({ searchParams }: { searchParams: Promise<{ type?: string | string[] }> }) {
  const staff = await requireStaffPermission("catalog.view");
  const query = await searchParams;
  const typeValue = Array.isArray(query.type) ? query.type[0] : query.type;
  const selectedType = ["movie", "series", "anime"].includes(typeValue || "") ? typeValue : "";
  const rows = selectedType
    ? db.prepare("SELECT * FROM catalog_content WHERE type = ? AND status != 'archived' ORDER BY updated_at DESC LIMIT 100").all(selectedType)
    : db.prepare("SELECT * FROM catalog_content WHERE status != 'archived' ORDER BY updated_at DESC LIMIT 100").all();
  return <ContentWorkspace key={selectedType || "all"} initialItems={(rows as ContentRow[]).map(decodeContent)} permissions={staff.permissions} initialType={selectedType || "movie"} />;
}
