import { notFound } from "next/navigation";
import { getCurrentStaff } from "@/lib/admin/auth";
import type { PermissionKey } from "@/lib/admin/permissions";
import AdminModuleWorkspace from "./workspace";

export const instant = false;

const modules: Record<string, { title: string; permission: PermissionKey }> = {
  episodes: { title: "Seasons & episodes", permission: "episodes.manage" },
  media: { title: "Video & subtitles", permission: "media.manage" },
  taxonomy: { title: "Genres & categories", permission: "taxonomy.manage" },
  users: { title: "User management", permission: "users.view" },
  moderation: { title: "Moderation", permission: "reports.view" },
  banners: { title: "Homepage banners", permission: "banners.manage" },
  analytics: { title: "Analytics", permission: "analytics.view" },
  staff: { title: "Staff & roles", permission: "staff.manage" },
  settings: { title: "Website settings", permission: "settings.manage" },
  audit: { title: "Activity log", permission: "audit.view" },
};

export default async function AdminModulePage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const sectionConfig = modules[section];
  if (!sectionConfig) notFound();
  const staff = await getCurrentStaff();
  if (!staff) notFound();
  if (!staff.permissions.includes(sectionConfig.permission)) {
    return <main className="rounded-xl border border-rose-300/20 bg-rose-300/[0.05] p-6"><h1 className="text-lg font-semibold">Access not permitted</h1><p className="mb-0 text-sm text-[#9ba7ae]">Your staff account does not have permission to access this module.</p></main>;
  }
  return <AdminModuleWorkspace section={section} title={sectionConfig.title} permissions={staff.permissions} />;
}
