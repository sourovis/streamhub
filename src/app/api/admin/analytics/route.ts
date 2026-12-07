import { requireStaffPermission } from "@/lib/admin/auth";
import { db } from "@/lib/admin/database";
import { jsonError } from "@/lib/admin/http";

type CountRow = { count: number };
function count(sql: string) {
  return (db.prepare(sql).get() as CountRow).count;
}

export async function GET(request: Request) {
  if (!request.headers.has("cookie")) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  try {
    const staff = await requireStaffPermission("analytics.view");
    const content = db.prepare(
      "SELECT type, status, COUNT(*) AS count FROM catalog_content GROUP BY type, status",
    ).all() as Array<{ type: string; status: string; count: number }>;
    const metrics: Record<string, number> = {
      movies: content.filter((row) => row.type === "movie" && row.status !== "archived").reduce((sum, row) => sum + row.count, 0),
      series: content.filter((row) => row.type === "series" && row.status !== "archived").reduce((sum, row) => sum + row.count, 0),
      anime: content.filter((row) => row.type === "anime" && row.status !== "archived").reduce((sum, row) => sum + row.count, 0),
      published_movies: content.filter((row) => row.type === "movie" && row.status === "published").reduce((sum, row) => sum + row.count, 0),
      published_series: content.filter((row) => row.type === "series" && row.status === "published").reduce((sum, row) => sum + row.count, 0),
      published_anime: content.filter((row) => row.type === "anime" && row.status === "published").reduce((sum, row) => sum + row.count, 0),
      episodes: count("SELECT COUNT(*) AS count FROM episodes WHERE status != 'archived'"),
      published_episodes: count("SELECT COUNT(*) AS count FROM episodes WHERE status = 'published'"),
    };
    if (staff.permissions.includes("users.view")) metrics.registered_users = count("SELECT COUNT(*) AS count FROM public_users");
    return Response.json({
      metrics,
      unavailable: ["views", "watch_time"],
      note: "Playback events are not collected by this project. Views and watch time are intentionally unavailable.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
