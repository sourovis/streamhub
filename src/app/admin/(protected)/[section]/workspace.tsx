"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { PermissionKey } from "@/lib/admin/permissions";

type RecordRow = Record<string, string | number | boolean | null | string[] | Record<string, unknown>>;
const roleOptions = ["admin", "moderator", "editor"] as const;
const permissionGroups: Array<[string, PermissionKey[]]> = [
  ["Dashboard & catalog", ["dashboard.view", "catalog.view", "catalog.create", "catalog.update", "catalog.submit", "content.approve", "content.publish", "content.archive"]],
  ["Media & site", ["episodes.manage", "media.manage", "taxonomy.manage", "banners.manage", "settings.manage", "security.manage"]],
  ["Community", ["users.view", "users.suspend", "reports.view", "reports.resolve", "community.moderate"]],
  ["Administration", ["analytics.view", "staff.manage", "roles.manage", "audit.view"]],
];

function field(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

export default function AdminModuleWorkspace({
  section,
  title,
  permissions,
}: {
  section: string;
  title: string;
  permissions: PermissionKey[];
}) {
  const [items, setItems] = useState<RecordRow[]>([]);
  const [relatedContent, setRelatedContent] = useState<RecordRow[]>([]);
  const [relatedEpisodes, setRelatedEpisodes] = useState<RecordRow[]>([]);
  const [sourceParentId, setSourceParentId] = useState("");
  const [subtitleParentId, setSubtitleParentId] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [metrics, setMetrics] = useState<Record<string, number>>({});
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [selectedPermissions, setSelectedPermissions] = useState<Record<string, string[]>>({});

  const resources = useMemo(() => {
    if (section === "episodes") return ["seasons", "episodes"];
    if (section === "media") return ["sources", "subtitles"];
    if (section === "moderation") return ["reports", "comments"];
    if (section === "staff") return ["staff", "roles"];
    if (section === "analytics") return [];
    return [section];
  }, [section]);

  const load = useCallback(async () => {
    try {
      if (section === "analytics") {
        const response = await fetch("/api/admin/analytics", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Analytics could not be loaded.");
        setError("");
        setMetrics(result.metrics);
        setUnavailable(result.unavailable || []);
        return;
      }
      const results = await Promise.all(resources.map(async (resource) => {
        const response = await fetch(`/api/admin/records/${resource}${search ? `?search=${encodeURIComponent(search)}` : ""}`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Could not load ${resource}.`);
        return { resource, items: result.items as RecordRow[] };
      }));
      setError("");
      setItems(results.flatMap((result) => result.items.map((row) => ({ ...row, _resource: result.resource }))));
      if (section === "episodes" || section === "media" || section === "banners") {
        const [contentResponse, episodesResponse] = await Promise.all([
          fetch("/api/admin/content?pageSize=100", { cache: "no-store" }),
          section === "media" ? fetch("/api/admin/records/episodes", { cache: "no-store" }) : Promise.resolve(null),
        ]);
        if (contentResponse.ok) setRelatedContent((await contentResponse.json()).items as RecordRow[]);
        if (episodesResponse?.ok) setRelatedEpisodes((await episodesResponse.json()).items as RecordRow[]);
      }
      if (section === "staff") {
        const roleRows = results.find((result) => result.resource === "roles")?.items ?? [];
        setSelectedPermissions(Object.fromEntries(roleRows.map((role) => [String(role.id), role.permissions as string[]])));
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The module could not be loaded.");
    }
  }, [resources, search, section]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => active ? load() : undefined);
    return () => {
      active = false;
    };
  }, [load]);

  async function send(resource: string, method: "POST" | "PATCH" | "DELETE", id: string | null, body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/records/${resource}${id ? `/${id}` : ""}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "DELETE" ? undefined : JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The action could not be completed.");
      setNotice("Changes saved.");
      await load();
      return result;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The action could not be completed.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function createEpisode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await send("episodes", "POST", null, {
      content_id: field(data.get("content_id")),
      season_id: field(data.get("season_id")),
      episode_number: Number(field(data.get("episode_number"))),
      absolute_number: field(data.get("absolute_number")) ? Number(field(data.get("absolute_number"))) : null,
      title: field(data.get("title")),
      description: field(data.get("description")),
      runtime_minutes: field(data.get("runtime_minutes")) ? Number(field(data.get("runtime_minutes"))) : null,
      release_date: field(data.get("release_date")),
      thumbnail_url: field(data.get("thumbnail_url")),
    });
    form.reset();
  }

  async function uploadSubtitle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/subtitles", { method: "POST", body: new FormData(form) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Subtitle upload failed.");
      setNotice("Subtitle uploaded to private storage.");
      form.reset();
      setSubtitleParentId("");
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Subtitle upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function workflowEpisode(id: string, action: string) {
    const reason = action === "reject" ? window.prompt("Add a rejection reason:") : undefined;
    if (action === "reject" && !reason) return;
    const response = await fetch(`/api/admin/records/episodes/${id}/workflow`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason }),
    });
    const result = await response.json();
    if (!response.ok) setError(result.error || "Episode workflow update failed.");
    else {
      setNotice(`Episode ${action} successful.`);
      await load();
    }
  }

  const inputClass = "w-full rounded-lg border border-white/10 bg-[#0a1015] px-3 py-2.5 text-xs text-[#e2e8ea] outline-none focus:border-[#63c9ad]/50";
  const buttonClass = "rounded-lg border border-white/10 px-3 py-2 text-[10px] text-[#c4cfd3] hover:border-[#63c9ad]/30 hover:text-white disabled:opacity-50";
  const createContentOptions = relatedContent.filter((item) => item.type === "series" || item.type === "anime");
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-[9px] font-semibold tracking-[2px] text-[#68c8a7]">PLATFORM OPERATIONS</p><h1 className="m-0 text-[27px] font-semibold">{title}</h1></div>
        {!["settings", "analytics"].includes(section) && <label className="w-full max-w-72.5 text-[10px] text-[#91a0a6]">Search records<input className={`mt-1.5 ${inputClass}`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search..." /></label>}
      </div>
      {notice && <p className="mb-4 rounded-lg border border-emerald-300/20 bg-emerald-300/6 py-3 text-xs text-emerald-100" role="status">{notice}</p>}
      {error && <p className="mb-4 rounded-lg border border-red-300/20 bg-red-300/6 px-4 py-3 text-xs text-red-100" role="alert">{error}</p>}

      {section === "episodes" && (
        <>
          <section className="mb-5 rounded-xl border border-white/8 bg-[#10171d] p-5">
            <h2 className="mb-4 text-sm font-semibold">Add a season</h2>
            <form className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto]" onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const result = await send("seasons", "POST", null, { content_id: field(data.get("content_id")), season_number: Number(field(data.get("season_number"))), title: field(data.get("title")) }); if (result) event.currentTarget.reset(); }}>
              <select className={inputClass} name="content_id" required defaultValue=""><option value="" disabled>Select series / anime</option>{createContentOptions.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.title)}</option>)}</select>
              <input className={inputClass} name="season_number" type="number" min="1" max="500" placeholder="Season #" required />
              <input className={inputClass} name="title" maxLength={200} placeholder="Season title (optional)" />
              <button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a]" disabled={busy}>Add season</button>
            </form>
          </section>
          <section className="mb-5 rounded-xl border border-white/8 bg-[#10171d] p-5">
            <h2 className="mb-4 text-sm font-semibold">Add an episode draft</h2>
            <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => void createEpisode(event)}>
              <select className={inputClass} name="content_id" required defaultValue=""><option value="" disabled>Select series / anime</option>{createContentOptions.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.title)}</option>)}</select>
              <select className={inputClass} name="season_id" defaultValue=""><option value="">No season</option>{items.filter((item) => item._resource === "seasons" && item.status !== "archived").map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.content_title)} · Season {String(item.season_number)}</option>)}</select>
              <input className={inputClass} name="episode_number" type="number" min="1" placeholder="Episode #" required />
              <input className={inputClass} name="absolute_number" type="number" min="1" placeholder="Absolute # (optional)" />
              <input className={inputClass} name="title" maxLength={200} placeholder="Episode title" required />
              <input className={inputClass} name="runtime_minutes" type="number" min="1" placeholder="Runtime minutes" />
              <input className={inputClass} name="release_date" type="date" />
              <input className={inputClass} name="thumbnail_url" type="url" placeholder="Thumbnail URL" />
              <textarea className={`${inputClass} min-h-20 sm:col-span-2 xl:col-span-3`} name="description" maxLength={5000} placeholder="Description" />
              <button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a]" disabled={busy}>Save episode draft</button>
            </form>
          </section>
          <RecordList items={items} render={(item) => item._resource === "seasons" ? <div className="flex w-full flex-wrap items-center gap-3"><strong className="text-xs">{String(item.content_title)} · Season {String(item.season_number)}</strong><span className="text-[10px] text-[#8b989f]">{String(item.title || "Untitled season")} · {String(item.episode_count)} episodes</span><Status status={String(item.status)} /><button className={buttonClass} type="button" onClick={() => { const seasonNumber = window.prompt("Set season number:", String(item.season_number)); if (seasonNumber) void send("seasons", "PATCH", String(item.id), { season_number: Number(seasonNumber) }); }}>Reorder</button><button className={buttonClass} type="button" onClick={() => { if (window.confirm("Archive this season? Its episodes will be detached.")) void send("seasons", "PATCH", String(item.id), { status: "archived" }); }}>Archive</button></div> : <div className="flex w-full flex-wrap items-center gap-2"><strong className="text-xs">{String(item.content_title)} · S{String(item.season_number || 0)} E{String(item.episode_number)}</strong><span className="text-[10px] text-[#8b989f]">{String(item.title)}</span><Status status={String(item.status)} /><div className="ml-auto flex flex-wrap gap-2">{permissions.includes("catalog.submit") && item.status === "draft" && <button className={buttonClass} type="button" onClick={() => void workflowEpisode(String(item.id), "submit")}>Submit</button>}{permissions.includes("content.approve") && item.status === "pending_review" && <><button className={buttonClass} type="button" onClick={() => void workflowEpisode(String(item.id), "reject")}>Reject</button><button className={buttonClass} type="button" onClick={() => void workflowEpisode(String(item.id), "approve")}>Approve</button></>}{permissions.includes("content.publish") && item.status === "approved" && <button className={buttonClass} type="button" onClick={() => void workflowEpisode(String(item.id), "publish")}>Publish</button>}{permissions.includes("content.publish") && item.status === "published" && <button className={buttonClass} type="button" onClick={() => void workflowEpisode(String(item.id), "unpublish")}>Unpublish</button>}{permissions.includes("episodes.manage") && !["archived", "published"].includes(String(item.status)) && <button className={buttonClass} type="button" onClick={() => void send("episodes", "PATCH", String(item.id), { status: "archived" })}>Archive</button>}{permissions.includes("episodes.manage") && !["archived", "published"].includes(String(item.status)) && <button className={buttonClass} type="button" onClick={() => { const number = window.prompt("Set episode number:", String(item.episode_number)); if (number) void send("episodes", "PATCH", String(item.id), { episode_number: Number(number) }); }}>Reorder</button>}</div></div>} />
        </>
      )}

      {section === "media" && (
        <>
          <section className="mb-5 rounded-xl border border-white/[0.08] bg-[#10171d] p-5">
            <h2 className="mb-1 text-sm font-semibold">Attach authorized video source</h2><p className="mb-4 text-[10px] text-[#829097]">Only add media you are licensed or authorized to distribute. Source references are visible only to staff with media management permission and never appear in the public catalog.</p>
            <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const result = await send("sources", "POST", null, { content_id: field(data.get("content_id")), episode_id: field(data.get("episode_id")), label: field(data.get("label")), provider: field(data.get("provider")), source_type: field(data.get("source_type")), protected_reference: field(data.get("protected_reference")), qualities: field(data.get("qualities")).split(",").map((value) => value.trim()).filter(Boolean), audio_languages: field(data.get("audio_languages")).split(",").map((value) => value.trim()).filter(Boolean) }); if (result) { event.currentTarget.reset(); setSourceParentId(""); } }}>
              <select className={inputClass} name="content_id" required value={sourceParentId} onChange={(event) => setSourceParentId(event.target.value)}><option value="" disabled>Select parent content</option>{relatedContent.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.title)} ({String(item.type)})</option>)}</select>
              <select className={inputClass} name="episode_id" defaultValue=""><option value="">Movie / series-level source</option>{relatedEpisodes.filter((item) => String(item.content_id) === sourceParentId).map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.content_title)} · E{String(item.episode_number)} {String(item.title)}</option>)}</select>
              <input className={inputClass} name="label" placeholder="Source label" required maxLength={100} />
              <input className={inputClass} name="provider" placeholder="Provider name" required maxLength={100} />
              <select className={inputClass} name="source_type"><option value="hosted_file">Hosted file</option><option value="approved_provider">Approved external provider</option><option value="hls">HLS manifest</option><option value="dash">DASH manifest</option><option value="embed">Allow-listed embed</option></select>
              <input className={inputClass} name="protected_reference" placeholder="HTTPS URL, embed URL, or private storage key" required maxLength={2048} />
              <input className={inputClass} name="qualities" placeholder="Available qualities (comma-separated)" />
              <input className={inputClass} name="audio_languages" placeholder="Audio languages (comma-separated)" />
              <button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a] sm:col-span-2 xl:col-span-4" disabled={busy}>Save source</button>
            </form>
          </section>
          <section className="mb-5 rounded-xl border border-white/[0.08] bg-[#10171d] p-5">
            <h2 className="mb-1 text-sm font-semibold">Upload subtitle file</h2><p className="mb-4 text-[10px] text-[#829097]">SRT/WebVTT only, maximum 2 MB. Files stay in server-private storage; no public file URL is created.</p>
            <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" onSubmit={(event) => void uploadSubtitle(event)}>
              <select className={inputClass} name="content_id" required value={subtitleParentId} onChange={(event) => setSubtitleParentId(event.target.value)}><option value="" disabled>Select parent content</option>{relatedContent.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.title)}</option>)}</select>
              <select className={inputClass} name="episode_id" defaultValue=""><option value="">Content-level subtitle</option>{relatedEpisodes.filter((item) => String(item.content_id) === subtitleParentId).map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.content_title)} · E{String(item.episode_number)}</option>)}</select>
              <input className={inputClass} name="label" placeholder="Track label" required maxLength={100} />
              <input className={inputClass} name="language" placeholder="Language (e.g. en-US)" required pattern="[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*" />
              <input className={`${inputClass} file:mr-2 file:rounded file:border-0 file:bg-[#24343b] file:px-2 file:py-1 file:text-[10px]`} name="file" type="file" accept=".srt,.vtt,text/vtt,text/plain" required />
              <button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a] sm:col-span-2 xl:col-span-5" disabled={busy}>{busy ? "Uploading..." : "Upload subtitle"}</button>
            </form>
          </section>
          <RecordList items={items} render={(item) => item._resource === "sources" ? (
            <div className="w-full space-y-3">
              <div className="flex w-full flex-wrap items-center gap-2">
                <strong className="text-xs">{String(item.label)}</strong>
                <span className="text-[10px] text-[#8b989f]">{String(item.provider)} · {String(item.source_type).toUpperCase()}</span>
                <span className="text-[10px] text-[#718087]">{String(item.content_title)}{item.episode_title ? ` · ${String(item.episode_title)}` : " · Content-level"}</span>
                <Status status={String(item.status)} />
                {item.is_default && <span className="rounded-full bg-emerald-300/10 px-2 py-1 text-[9px] text-emerald-100">Default</span>}
                <div className="ml-auto flex gap-2">
                  <button className={buttonClass} type="button" onClick={() => void send("sources", "PATCH", String(item.id), { status: item.status === "active" ? "inactive" : "active" })}>{item.status === "active" ? "Deactivate" : "Activate"}</button>
                  {item.status === "active" && !item.is_default && <button className={buttonClass} type="button" onClick={() => void send("sources", "PATCH", String(item.id), { is_default: true })}>Set default</button>}
                  <button className={buttonClass} type="button" onClick={() => { if (window.confirm(`Remove ${String(item.label)}?`)) void send("sources", "DELETE", String(item.id), {}); }}>Remove</button>
                </div>
              </div>
              <details className="rounded-lg border border-white/[0.06] bg-[#0d1419] p-3">
                <summary className="cursor-pointer text-[10px] text-[#9ba8ad]">Edit source details</summary>
                <form className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  void send("sources", "PATCH", String(item.id), {
                    label: field(data.get("label")),
                    provider: field(data.get("provider")),
                    source_type: field(data.get("source_type")),
                    protected_reference: field(data.get("protected_reference")),
                    qualities: field(data.get("qualities")).split(",").map((value) => value.trim()).filter(Boolean),
                    audio_languages: field(data.get("audio_languages")).split(",").map((value) => value.trim()).filter(Boolean),
                    status: field(data.get("status")),
                    is_default: data.get("is_default") === "on",
                  });
                }}>
                  <input className={inputClass} name="label" aria-label="Source label" required maxLength={100} defaultValue={String(item.label)} />
                  <input className={inputClass} name="provider" aria-label="Provider" required maxLength={100} defaultValue={String(item.provider)} />
                  <select className={inputClass} name="source_type" aria-label="Source type" defaultValue={String(item.source_type)}><option value="hosted_file">Hosted file</option><option value="approved_provider">Approved external provider</option><option value="hls">HLS</option><option value="dash">DASH</option><option value="embed">Embed</option></select>
                  <select className={inputClass} name="status" aria-label="Source status" defaultValue={String(item.status)}><option value="inactive">Inactive</option><option value="active">Active</option><option value="processing">Processing</option><option value="failed">Failed</option></select>
                  <input className={`${inputClass} sm:col-span-2 xl:col-span-4`} name="protected_reference" aria-label="Protected source URL" required maxLength={2048} defaultValue={String(item.protected_reference)} />
                  <input className={inputClass} name="qualities" aria-label="Video qualities" placeholder="Qualities (comma-separated)" defaultValue={Array.isArray(item.qualities) ? item.qualities.join(", ") : ""} />
                  <input className={inputClass} name="audio_languages" aria-label="Audio languages" placeholder="Languages (comma-separated)" defaultValue={Array.isArray(item.audio_languages) ? item.audio_languages.join(", ") : ""} />
                  <label className="flex items-center gap-2 text-[10px] text-[#b6c1c5]"><input className="accent-[#63c9ad]" name="is_default" type="checkbox" defaultChecked={Boolean(item.is_default)} />Default source (must be active)</label>
                  <button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a]" disabled={busy}>Save source changes</button>
                </form>
              </details>
            </div>
          ) : (
            <div className="flex w-full flex-wrap items-center gap-2"><strong className="text-xs">{String(item.label)}</strong><span className="text-[10px] text-[#8b989f]">{String(item.provider || item.language)} · {String(item.format || "").toUpperCase()}</span><Status status={String(item.status || "stored")} /><button className={`${buttonClass} ml-auto`} type="button" onClick={() => { if (window.confirm(`Remove ${String(item.label)}?`)) void send("subtitles", "DELETE", String(item.id), {}); }}>Remove</button></div>
          )} />
        </>
      )}

      {section === "taxonomy" && (
        <>
          <section className="mb-5 rounded-xl border border-white/[0.08] bg-[#10171d] p-5"><h2 className="mb-4 text-sm font-semibold">Add genre, category, or tag</h2><form className="grid gap-3 sm:grid-cols-[1fr_2fr_2fr_auto]" onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const name = field(data.get("name")); const result = await send("taxonomy", "POST", null, { kind: field(data.get("kind")), name, slug: field(data.get("slug")) || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }); if (result) event.currentTarget.reset(); }}><select className={inputClass} name="kind"><option value="genre">Genre</option><option value="category">Category</option><option value="tag">Tag</option></select><input className={inputClass} name="name" placeholder="Name" required maxLength={80} /><input className={inputClass} name="slug" placeholder="Slug (optional auto-generate)" maxLength={100} /><button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a]" disabled={busy}>Add</button></form></section>
          <RecordList items={items} render={(item) => <div className="flex flex-wrap items-center gap-3"><strong className="text-xs">{String(item.name)}</strong><span className="rounded bg-white/[0.05] px-2 py-1 text-[9px] capitalize text-[#aab7bb]">{String(item.kind)}</span><span className="text-[10px] text-[#819097]">/{String(item.slug)} · {String(item.usage_count)} records</span><button className={`${buttonClass} ml-auto`} type="button" onClick={() => { const name = window.prompt("Update name:", String(item.name)); if (!name) return; void send("taxonomy", "PATCH", String(item.id), { name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }); }}>Rename</button><button className={buttonClass} type="button" onClick={() => { if (window.confirm(`Delete “${String(item.name)}”?`)) void send("taxonomy", "DELETE", String(item.id), {}); }}>Delete</button></div>} />
        </>
      )}

      {section === "users" && <><p className="mb-4 rounded-lg border border-white/[0.07] bg-[#0d1419] p-4 text-[11px] leading-5 text-[#829097]">Personal user data is restricted to this role. User accounts will appear when connected to the public sign-up/account system; this project does not yet include public user authentication.</p><RecordList items={items} render={(item) => <div className="flex flex-wrap items-center gap-2"><strong className="text-xs">{String(item.display_name || item.username)}</strong><span className="text-[10px] text-[#849198]">{String(item.email || "Email not provided")}</span><Status status={String(item.status)} /><span className="ml-auto text-[10px] text-[#77858b]">{new Date(String(item.created_at)).toLocaleDateString()}</span>{permissions.includes("users.suspend") && <button className={buttonClass} type="button" onClick={() => { const next = item.status === "active" ? "suspended" : "active"; const reason = window.prompt(next === "active" ? "Reason for reactivation:" : "Reason for suspension:"); if (reason) void send("users", "PATCH", String(item.id), { status: next, reason, duration_days: next === "suspended" ? 7 : undefined }); }}>{item.status === "active" ? "Suspend 7 days" : "Reactivate"}</button>}</div>} empty="No public user accounts are connected yet." /></>}

      {section === "moderation" && <RecordList items={items} render={(item) => item._resource === "reports" ? <div className="flex flex-wrap items-center gap-2"><strong className="text-xs">{String(item.reason)}</strong><span className="text-[10px] text-[#85939a]">{String(item.reporter_username || "Anonymous")} · {String(item.target_type)} / {String(item.target_id)}</span><Status status={String(item.status)} /><p className="basis-full text-[10px] text-[#9aa7ad]">{String(item.details || "No additional details.")}</p><div className="ml-auto flex gap-2">{(["under_review", "action_taken", "dismissed", "escalated"] as const).map((status) => <button className={buttonClass} key={status} type="button" onClick={() => { const note = window.prompt(`Resolution note for ${status}:`); if (note) void send("reports", "PATCH", String(item.id), { status, resolution_note: note }); }}>{status.replace("_", " ")}</button>)}</div></div> : <div className="flex flex-wrap items-center gap-2"><strong className="text-xs">{String(item.username || "Unknown user")}</strong><span className="text-[10px] text-[#849198]">{String(item.content_title || "No linked title")}</span><p className="basis-full whitespace-pre-wrap text-[11px] text-[#c0cacf]">{String(item.body)}</p><Status status={String(item.status)} /><div className="ml-auto flex gap-2">{(["hidden", "visible", "removed"] as const).map((status) => <button className={buttonClass} type="button" key={status} onClick={() => { const reason = window.prompt(`Reason for setting comment ${status}:`); if (reason) void send("comments", "PATCH", String(item.id), { status, reason }); }}>{status}</button>)}</div></div>} empty="No reports or community comments are currently available." />}

      {section === "banners" && <><section className="mb-5 rounded-xl border border-white/[0.08] bg-[#10171d] p-5"><h2 className="mb-4 text-sm font-semibold">Create homepage banner</h2><form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const result = await send("banners", "POST", null, { title: field(data.get("title")), description: field(data.get("description")), content_id: field(data.get("content_id")), desktop_artwork: field(data.get("desktop_artwork")), mobile_artwork: field(data.get("mobile_artwork")), cta_label: field(data.get("cta_label")), position: Number(field(data.get("position")) || "0"), enabled: data.get("enabled") === "on" }); if (result) event.currentTarget.reset(); }}><input className={inputClass} name="title" placeholder="Banner heading" required maxLength={150} /><select className={inputClass} name="content_id" required defaultValue=""><option value="" disabled>Select published content</option>{relatedContent.filter((item) => item.status === "published" && item.rights_verified).map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.title)}</option>)}</select><input className={inputClass} name="desktop_artwork" type="url" placeholder="Desktop artwork URL" /><input className={inputClass} name="mobile_artwork" type="url" placeholder="Mobile artwork URL" /><input className={inputClass} name="cta_label" placeholder="CTA label" defaultValue="Explore" /><input className={inputClass} name="position" type="number" min="0" placeholder="Order" defaultValue="0" /><textarea className={`${inputClass} sm:col-span-2`} name="description" placeholder="Short description" maxLength={500} /><label className="inline-flex items-center gap-2 text-[10px] text-[#b6c1c5]"><input className="accent-[#63c9ad]" name="enabled" type="checkbox" />Enable on site</label><button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a]" disabled={busy}>Create banner</button></form></section><RecordList items={items} render={(item) => <div className="flex flex-wrap items-center gap-3"><strong className="text-xs">{String(item.title)}</strong><span className="text-[10px] text-[#86949a]">{String(item.linked_title || "No linked title")} · Order {String(item.position)}</span><Status status={item.enabled ? "enabled" : "disabled"} /><div className="ml-auto flex gap-2"><button className={buttonClass} type="button" onClick={() => void send("banners", "PATCH", String(item.id), { enabled: !item.enabled })}>{item.enabled ? "Disable" : "Enable"}</button><button className={buttonClass} type="button" onClick={() => { const position = window.prompt("New display order:", String(item.position)); if (position !== null) void send("banners", "PATCH", String(item.id), { position: Number(position) }); }}>Reorder</button></div></div>} /></>}

      {section === "analytics" && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(metrics).map(([key, value]) => <div className="rounded-xl border border-white/[0.08] bg-[#10171d] p-5" key={key}><p className="text-[10px] capitalize text-[#93a0a6]">{key.replaceAll("_", " ")}</p><p className="mt-3 text-3xl font-semibold">{value}</p></div>)}</div>{unavailable.length > 0 && <p className="mt-4 rounded-lg border border-dashed border-white/10 bg-[#0d1419] p-4 text-[11px] text-[#829097]">Views and watch time are not available because playback events are not collected. No estimates are shown.</p>}</>}

      {section === "settings" && <SettingsForm key={items.map((item) => `${item.key}:${item.value}`).join("|")} items={items} inputClass={inputClass} busy={busy} canManageSecurity={permissions.includes("security.manage")} onSave={async (settings) => { const result = await send("settings", "POST", null, { settings }); return Boolean(result); }} />}

      {section === "staff" && (
        <>
          <section className="mb-5 rounded-xl border border-white/[0.08] bg-[#10171d] p-5"><h2 className="mb-4 text-sm font-semibold">Create staff account</h2><form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={async (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const result = await send("staff", "POST", null, { name: field(data.get("name")), email: field(data.get("email")), password: field(data.get("password")), role: field(data.get("role")) }); if (result) event.currentTarget.reset(); }}><input className={inputClass} name="name" placeholder="Name" required maxLength={100} /><input className={inputClass} name="email" type="email" placeholder="Email" required maxLength={254} /><input className={inputClass} name="password" type="password" placeholder="Temporary password (12+)" required minLength={12} maxLength={256} /><select className={inputClass} name="role">{roleOptions.map((role) => <option key={role} value={role}>{role.replace("_", " ")}</option>)}</select><button className="rounded-lg bg-[#c9f3df] px-4 py-2 text-[10px] font-semibold text-[#10231a] sm:col-span-2 xl:col-span-4" disabled={busy}>Create account</button></form></section>
          <RecordList items={items.filter((item) => item._resource === "staff")} render={(item) => <div className="flex flex-wrap items-center gap-2"><strong className="text-xs">{String(item.name)}</strong><span className="text-[10px] text-[#86949a]">{String(item.email)}</span><span className="rounded bg-white/[0.05] px-2 py-1 text-[9px] capitalize text-[#acb8bd]">{String(item.role_label)}</span><Status status={item.active ? "active" : "inactive"} /><span className="ml-auto text-[9px] text-[#718087]">Last login: {item.last_login_at ? new Date(String(item.last_login_at)).toLocaleString() : "Never"}</span><button className={buttonClass} type="button" onClick={() => { const active = !item.active; if (!window.confirm(`${active ? "Reactivate" : "Deactivate"} ${String(item.email)}?`)) return; void send("staff", "PATCH", String(item.id), { active }); }}>{item.active ? "Deactivate" : "Reactivate"}</button><button className={buttonClass} type="button" onClick={() => { const role = window.prompt("Role (admin, moderator, editor):", String(item.role)); if (role && roleOptions.includes(role as typeof roleOptions[number])) void send("staff", "PATCH", String(item.id), { role }); }}>Change role</button></div>} empty="No staff accounts were found." />
          <div className="mt-6"><h2 className="mb-3 text-sm font-semibold">Role permissions</h2><p className="mb-4 text-[10px] text-[#829097]">Super Admin grants are immutable. Changes apply immediately; existing staff sessions re-read permissions on each request.</p><div className="space-y-4">{items.filter((item) => item._resource === "roles" && item.id !== "super_admin").map((role) => <section className="rounded-xl border border-white/[0.08] bg-[#10171d] p-5" key={String(role.id)}><div className="mb-4 flex items-center justify-between"><h3 className="m-0 text-sm font-semibold">{String(role.label)}</h3><button className={buttonClass} type="button" disabled={busy} onClick={() => void send("roles", "PATCH", String(role.id), { permissions: selectedPermissions[String(role.id)] || [] })}>Save permissions</button></div><div className="grid gap-4 md:grid-cols-2">{permissionGroups.map(([group, keys]) => <fieldset className="rounded-lg border border-white/[0.06] p-3" key={group}><legend className="px-1 text-[9px] font-semibold text-[#94a3a8]">{group}</legend><div className="grid gap-2 sm:grid-cols-2">{keys.map((key) => <label className="flex items-center gap-2 text-[9px] text-[#bac4c8]" key={key}><input className="accent-[#63c9ad]" type="checkbox" checked={(selectedPermissions[String(role.id)] || role.permissions as string[]).includes(key)} onChange={(event) => setSelectedPermissions((current) => { const values = current[String(role.id)] || role.permissions as string[]; return { ...current, [String(role.id)]: event.target.checked ? [...values, key] : values.filter((value) => value !== key) }; })} />{key}</label>)}</div></fieldset>)}</div></section>)}</div></div>
        </>
      )}

      {section === "audit" && <RecordList items={items} render={(item) => <div className="flex flex-wrap items-start gap-3"><div className="min-w-0 flex-1"><strong className="text-xs text-[#dce4e7]">{String(item.summary || item.action)}</strong><p className="mb-0 mt-1 text-[10px] text-[#839198]">{String(item.actor_name || "System")} · {String(item.action)} · {String(item.target_type)} {item.target_id ? `#${String(item.target_id)}` : ""}</p><details className="mt-2 text-[10px] text-[#819097]"><summary className="cursor-pointer">Event details</summary><pre className="mt-2 overflow-auto whitespace-pre-wrap break-all rounded bg-black/20 p-2">{JSON.stringify(item.details, null, 2)}</pre></details></div><time className="text-[9px] text-[#78868c]">{new Date(String(item.created_at)).toLocaleString()}</time></div>} empty="No administrative events have been recorded." />}
    </div>
  );
}

function Status({ status }: { status: string }) {
  return <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[9px] capitalize text-[#bdc8cb]">{status.replaceAll("_", " ")}</span>;
}

function RecordList({ items, render, empty = "No records found." }: { items: RecordRow[]; render: (item: RecordRow) => React.ReactNode; empty?: string }) {
  return <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#10171d]">{items.length ? <div className="divide-y divide-white/[0.05]">{items.map((item, index) => <article className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5" key={String(item.id || `${item._resource}-${index}`)}>{render(item)}</article>)}</div> : <p className="px-5 py-10 text-center text-xs text-[#829097]">{empty}</p>}</section>;
}

function SettingsForm({
  items,
  inputClass,
  busy,
  canManageSecurity,
  onSave,
}: {
  items: RecordRow[];
  inputClass: string;
  busy: boolean;
  canManageSecurity: boolean;
  onSave: (settings: Record<string, string | boolean>) => Promise<boolean>;
}) {
  const current = Object.fromEntries(items.map((item) => [String(item.key), String(item.value)]));
  const [values, setValues] = useState<Record<string, string | boolean>>({
    site_name: current.site_name || "Streamhub",
    site_description: current.site_description || "",
    default_language: current.default_language || "en",
    seo_title: current.seo_title || "",
    seo_description: current.seo_description || "",
    maintenance_mode: current.maintenance_mode === "true",
    community_enabled: current.community_enabled === "true",
  });
  const textSettings = [
    ["site_name", "Website name"],
    ["site_description", "Site description"],
    ["default_language", "Default language"],
    ["seo_title", "Default SEO title"],
    ["seo_description", "Default SEO description"],
  ] as const;
  const allowedValues = canManageSecurity ? values : Object.fromEntries(Object.entries(values).filter(([key]) => key !== "maintenance_mode"));
  return <section className="rounded-xl border border-white/[0.08] bg-[#10171d] p-5"><h2 className="mb-1 text-sm font-semibold">Public site settings</h2><p className="mb-5 text-[10px] text-[#829097]">Secrets and integration credentials are not editable here. Changes are audited.</p><form className="grid gap-4 md:grid-cols-2" onSubmit={async (event) => { event.preventDefault(); await onSave(allowedValues); }}>{textSettings.map(([key, label]) => <label className="block text-[10px] text-[#aebbc0]" key={key}>{label}<input className={`mt-1.5 ${inputClass}`} maxLength={2000} value={String(values[key])} onChange={(event) => setValues((currentValues) => ({ ...currentValues, [key]: event.target.value }))} /></label>)}<label className="flex items-center gap-2 text-[10px] text-[#bdc8cb]"><input className="accent-[#63c9ad]" type="checkbox" checked={Boolean(values.community_enabled)} onChange={(event) => setValues((currentValues) => ({ ...currentValues, community_enabled: event.target.checked }))} />Enable community comments/reviews</label>{canManageSecurity && <label className="flex items-center gap-2 text-[10px] text-[#bdc8cb]"><input className="accent-[#63c9ad]" type="checkbox" checked={Boolean(values.maintenance_mode)} onChange={(event) => setValues((currentValues) => ({ ...currentValues, maintenance_mode: event.target.checked }))} />Maintenance mode</label>}<button className="rounded-lg bg-[#c9f3df] px-4 py-2.5 text-[10px] font-semibold text-[#10231a] md:col-span-2" disabled={busy}>Save settings</button></form></section>;
}
