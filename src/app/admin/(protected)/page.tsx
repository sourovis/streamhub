import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaffPermission } from "@/lib/admin/auth";
import { db } from "@/lib/admin/database";

type CountRow = { count: number };
type RecentContent = { id: string; title: string; type: string; status: string; updated_at: string };
type RecentAudit = { id: string; action: string; summary: string; created_at: string; actor_name: string };

function count(sql: string) {
  return (db.prepare(sql).get() as CountRow).count;
}

function MetricCard({ title, value, href, detail }: { title: string; value: string | number; href?: string; detail?: string }) {
  const content = (
    <div className={`h-full rounded-xl border border-white/[0.08] bg-[#10171d] p-5 transition ${href ? "hover:border-[#63c9ad]/30 hover:bg-[#121d21]" : ""}`}>
      <p className="text-[11px] font-medium text-[#95a2a9]">{title}</p>
      <p className="mt-3 text-[27px] font-semibold tracking-tight text-[#edf3f4]">{value}</p>
      {detail && <p className="mt-1 text-[10px] text-[#78868d]">{detail}</p>}
    </div>
  );
  return href ? <Link className="block text-inherit no-underline" href={href}>{content}</Link> : content;
}

export default async function AdminOverviewPage() {
  const staff = await requireStaffPermission("dashboard.view");
  const canViewCatalog = staff.permissions.includes("catalog.view");
  const canViewUsers = staff.permissions.includes("users.view");
  const canViewReports = staff.permissions.includes("reports.view");
  const canReview = staff.permissions.includes("content.approve");
  const canViewAudit = staff.permissions.includes("audit.view");

  const contentCounts = canViewCatalog
    ? (db.prepare("SELECT type, COUNT(*) AS count FROM catalog_content WHERE status != 'archived' GROUP BY type").all() as Array<{ type: string; count: number }>)
    : [];
  const movies = contentCounts.find((row) => row.type === "movie")?.count ?? 0;
  const series = contentCounts.find((row) => row.type === "series")?.count ?? 0;
  const anime = contentCounts.find((row) => row.type === "anime")?.count ?? 0;
  const episodeTotal = canViewCatalog
    ? count("SELECT COUNT(*) AS count FROM episodes WHERE status != 'archived'")
    : 0;
  const userTotal = canViewUsers ? count("SELECT COUNT(*) AS count FROM public_users") : null;
  const pendingTotal = canReview ? count("SELECT COUNT(*) AS count FROM catalog_content WHERE status = 'pending_review'") : null;
  const openReports = canViewReports ? count("SELECT COUNT(*) AS count FROM reports WHERE status IN ('open', 'under_review', 'escalated')") : null;
  const recentContent = canViewCatalog
    ? (db.prepare("SELECT id, title, type, status, updated_at FROM catalog_content WHERE status != 'archived' ORDER BY updated_at DESC LIMIT 6").all() as RecentContent[])
    : [];
  const recentAudit = canViewAudit
    ? (db.prepare(
        `SELECT a.id, a.action, a.summary, a.created_at, COALESCE(s.name, 'System') AS actor_name
         FROM audit_logs a LEFT JOIN staff_users s ON s.id = a.actor_id
         ORDER BY a.created_at DESC LIMIT 6`,
      ).all() as RecentAudit[])
    : [];

  if (!staff.permissions.includes("analytics.view") && !canViewCatalog && !canViewUsers && !canViewReports) {
    redirect("/admin/moderation");
  }

  const metricCards = [
    ...(canViewCatalog ? [
      { title: "Movies", value: movies, href: "/admin/content?type=movie" },
      { title: "Series", value: series, href: "/admin/content?type=series" },
      { title: "Anime", value: anime, href: "/admin/content?type=anime" },
      { title: "Episodes", value: episodeTotal, href: "/admin/episodes" },
    ] : []),
    ...(canViewUsers ? [{ title: "Registered users", value: userTotal ?? 0, href: "/admin/users" }] : []),
    ...(canReview ? [{ title: "Pending approvals", value: pendingTotal ?? 0, href: "/admin/approvals" }] : []),
    ...(canViewReports ? [{ title: "Open reports", value: openReports ?? 0, href: "/admin/moderation" }] : []),
  ];

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div><p className="mb-2 text-[9px] font-semibold tracking-[2px] text-[#68c8a7]">STUDIO OVERVIEW</p><h1 className="m-0 text-[28px] font-semibold tracking-tight text-[#f0f4f4]">Good to see you, {staff.name.split(" ")[0]}</h1><p className="mb-0 mt-2 text-xs text-[#8b989f]">Here’s the current state of your platform workspace.</p></div>
        {staff.permissions.includes("catalog.create") && <Link className="rounded-lg bg-[#c9f3df] px-4 py-2.5 text-xs font-semibold text-[#10231a] no-underline hover:bg-white" href="/admin/content?new=1">+ Add content</Link>}
      </div>

      {metricCards.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metricCards.map((metric) => <MetricCard key={metric.title} {...metric} />)}
        </div>
      ) : (
        <div className="rounded-xl border border-white/[0.08] bg-[#10171d] p-6 text-sm text-[#9ba7ae]">No dashboard metrics are available for this role.</div>
      )}

      {staff.permissions.includes("analytics.view") && (
        <div className="mt-4 rounded-xl border border-dashed border-white/10 bg-[#0d1419] p-4 text-[11px] text-[#829098]">
          Playback views and watch time are unavailable: this project does not yet collect playback events.
        </div>
      )}

      <div className="mt-7 grid gap-5 xl:grid-cols-2">
        {canViewCatalog && (
          <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#10171d]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4"><div><h2 className="m-0 text-sm font-semibold">Recently updated content</h2><p className="mb-0 mt-1 text-[10px] text-[#819098]">Catalog records in this workspace</p></div><Link className="text-[10px] text-[#89d9b8] no-underline hover:text-white" href="/admin/content">View catalog →</Link></div>
            {recentContent.length ? <ul className="m-0 list-none divide-y divide-white/[0.05] p-0">{recentContent.map((item) => <li className="flex items-center justify-between gap-3 px-5 py-3.5" key={item.id}><div className="min-w-0"><p className="truncate text-xs font-medium text-[#dce4e7]">{item.title}</p><p className="mb-0 mt-1 text-[10px] capitalize text-[#829097]">{item.type} · {new Date(item.updated_at).toLocaleDateString()}</p></div><span className="shrink-0 rounded-full bg-white/[0.06] px-2.5 py-1 text-[9px] capitalize text-[#b4c1c5]">{item.status.replace("_", " ")}</span></li>)}</ul> : <p className="px-5 py-7 text-xs text-[#829097]">No catalog records yet. Create a draft to start building your library.</p>}
          </section>
        )}
        {canReview && (
          <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#10171d]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4"><div><h2 className="m-0 text-sm font-semibold">Approval queue</h2><p className="mb-0 mt-1 text-[10px] text-[#819098]">Submissions awaiting review</p></div><Link className="text-[10px] text-[#89d9b8] no-underline hover:text-white" href="/admin/approvals">Review queue →</Link></div>
            {pendingTotal ? <div className="px-5 py-6"><p className="text-3xl font-semibold text-[#e9f2ee]">{pendingTotal}</p><p className="text-xs text-[#92a09f]">submission{pendingTotal === 1 ? "" : "s"} need a decision.</p><Link className="inline-block rounded-lg border border-[#63c9ad]/25 px-3 py-2 text-[10px] text-[#9be2c4] no-underline hover:bg-[#63c9ad]/10" href="/admin/approvals">Open review queue</Link></div> : <p className="px-5 py-7 text-xs text-[#829097]">The approval queue is clear.</p>}
          </section>
        )}
        {canViewReports && (
          <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#10171d]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4"><div><h2 className="m-0 text-sm font-semibold">Moderation reports</h2><p className="mb-0 mt-1 text-[10px] text-[#819098]">Open, in review, or escalated</p></div><Link className="text-[10px] text-[#89d9b8] no-underline hover:text-white" href="/admin/moderation">Open moderation →</Link></div>
            <div className="px-5 py-6"><p className="text-3xl font-semibold text-[#e9f2ee]">{openReports}</p><p className="text-xs text-[#92a09f]">report{openReports === 1 ? "" : "s"} require attention.</p></div>
          </section>
        )}
        {canViewAudit && (
          <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#10171d]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4"><div><h2 className="m-0 text-sm font-semibold">Recent staff activity</h2><p className="mb-0 mt-1 text-[10px] text-[#819098]">Append-only administrative events</p></div><Link className="text-[10px] text-[#89d9b8] no-underline hover:text-white" href="/admin/audit">View activity →</Link></div>
            {recentAudit.length ? <ul className="m-0 list-none divide-y divide-white/[0.05] p-0">{recentAudit.map((item) => <li className="px-5 py-3" key={item.id}><p className="text-xs text-[#d4dfe2]">{item.summary || item.action}</p><p className="mb-0 mt-1 text-[10px] text-[#819098]">{item.actor_name} · {new Date(item.created_at).toLocaleString()}</p></li>)}</ul> : <p className="px-5 py-7 text-xs text-[#829097]">No staff actions recorded yet.</p>}
          </section>
        )}
      </div>
    </div>
  );
}
