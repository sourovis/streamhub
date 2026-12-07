import { requireStaffPermission } from "@/lib/admin/auth";
import { db } from "@/lib/admin/database";
import ContentWorkspace, { type AdminContent } from "../content/workspace";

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

export default async function ApprovalQueuePage() {
  const staff = await requireStaffPermission("content.approve");
  const rows = db.prepare("SELECT * FROM catalog_content WHERE status = 'pending_review' ORDER BY updated_at ASC").all();
  return <ContentWorkspace initialItems={(rows as ContentRow[]).map(decodeContent)} permissions={staff.permissions} mode="approvals" />;
}
