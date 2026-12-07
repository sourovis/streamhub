"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { StaffIdentity } from "@/lib/admin/auth";
import type { PermissionKey } from "@/lib/admin/permissions";

const navigation: Array<{ label: string; href: string; permission: PermissionKey; section: string }> = [
  { label: "Overview", href: "/admin", permission: "dashboard.view", section: "MAIN" },
  { label: "Movies", href: "/admin/content?type=movie", permission: "catalog.view", section: "CATALOG" },
  { label: "Series", href: "/admin/content?type=series", permission: "catalog.view", section: "CATALOG" },
  { label: "Anime", href: "/admin/content?type=anime", permission: "catalog.view", section: "CATALOG" },
  { label: "Seasons & episodes", href: "/admin/episodes", permission: "episodes.manage", section: "CATALOG" },
  { label: "Video & subtitles", href: "/admin/media", permission: "media.manage", section: "CATALOG" },
  { label: "Genres & tags", href: "/admin/taxonomy", permission: "taxonomy.manage", section: "CATALOG" },
  { label: "Approval queue", href: "/admin/approvals", permission: "content.approve", section: "WORKSPACE" },
  { label: "Users", href: "/admin/users", permission: "users.view", section: "COMMUNITY" },
  { label: "Moderation", href: "/admin/moderation", permission: "reports.view", section: "COMMUNITY" },
  { label: "Banners", href: "/admin/banners", permission: "banners.manage", section: "SITE" },
  { label: "Analytics", href: "/admin/analytics", permission: "analytics.view", section: "SITE" },
  { label: "Staff & roles", href: "/admin/staff", permission: "staff.manage", section: "ADMINISTRATION" },
  { label: "Settings", href: "/admin/settings", permission: "settings.manage", section: "ADMINISTRATION" },
  { label: "Activity log", href: "/admin/audit", permission: "audit.view", section: "ADMINISTRATION" },
];

const roleLabels = {
  super_admin: "Super Admin",
  admin: "Admin",
  moderator: "Moderator",
  editor: "Editor",
} as const;

export default function AdminShell({ staff, children }: { staff: StaffIdentity; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const visible = navigation.filter((item) => staff.permissions.includes(item.permission));
  const sections = [...new Set(visible.map((item) => item.section))];

  async function logout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#090e13] text-[#e8edf1]">
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-[260px] flex-col border-r border-white/[0.07] bg-[#0d141a] transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-[72px] items-center justify-between border-b border-white/[0.07] px-6">
          <Link className="text-[15px] font-bold tracking-tight text-[#e1f8eb] no-underline" href="/admin">stream<span className="text-[#63c9ad]">hub</span><span className="ml-2 text-[9px] font-semibold tracking-[1.7px] text-[#8d9aa2]">STUDIO</span></Link>
          <button className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-[#aeb9bf] lg:hidden" type="button" onClick={() => setOpen(false)} aria-label="Close navigation">×</button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Admin navigation">
          {sections.map((section) => (
            <section className="mb-5" key={section} aria-label={section}>
              <p className="px-3 pb-2 text-[9px] font-semibold tracking-[1.8px] text-[#718087]">{section}</p>
              <div className="space-y-1">
                {visible.filter((item) => item.section === section).map((item) => {
                  const targetPath = item.href.split("?")[0];
                  const filter = new URL(item.href, "http://localhost").searchParams.get("type");
                  const active = pathname === targetPath && (!filter || searchParams.get("type") === filter);
                  return <Link key={item.href} href={item.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className={`flex min-h-10 items-center rounded-lg px-3 text-[12px] no-underline transition ${active ? "bg-[#63c9ad]/10 font-semibold text-[#9de4c8]" : "text-[#a2adb3] hover:bg-white/[0.04] hover:text-white"}`}>{item.label}</Link>;
                })}
              </div>
            </section>
          ))}
        </nav>
        <div className="border-t border-white/[0.07] p-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.035] p-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#1e554a] text-xs font-bold text-[#c2f4dc]">{staff.name.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{staff.name}</p><p className="mt-1 text-[10px] text-[#87949b]">{roleLabels[staff.role]}</p></div>
            <button type="button" className="text-[10px] text-[#aab6bc] hover:text-white" onClick={logout} aria-label="Sign out">↗</button>
          </div>
        </div>
      </aside>
      {open && <button className="fixed inset-0 z-20 bg-black/60 lg:hidden" type="button" aria-label="Close navigation overlay" onClick={() => setOpen(false)} />}
      <div className="min-h-screen lg:pl-[260px]">
        <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-white/[0.07] bg-[#090e13]/95 px-5 backdrop-blur md:px-8">
          <button className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-[#c0cbd0] lg:hidden" type="button" onClick={() => setOpen(true)} aria-label="Open navigation">☰</button>
          <p className="ml-3 text-xs text-[#85939a] lg:ml-0">Administration <span className="px-1 text-[#46545b]">/</span> <span className="text-[#dce4e8]">{pathname.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") || "overview"}</span></p>
          <Link className="text-[11px] text-[#a0b0b7] no-underline hover:text-white" href="/" target="_blank" rel="noreferrer">View site ↗</Link>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-5 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
