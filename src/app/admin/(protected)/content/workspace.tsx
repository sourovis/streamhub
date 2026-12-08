"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import type { PermissionKey } from "@/lib/admin/permissions";

export type AdminContent = {
  id: string;
  type: "movie" | "series" | "anime";
  title: string;
  slug: string;
  original_title: string;
  description: string;
  poster_url: string;
  backdrop_url: string;
  thumbnail_url: string;
  release_year: number | null;
  runtime_minutes: number | null;
  genres: string[];
  tags: string[];
  content_rating: string;
  country: string;
  language: string;
  audio_languages: string[];
  subtitle_languages: string[];
  anime_type: string;
  rights_verified: boolean;
  featured: boolean;
  trending: boolean;
  status: string;
  rejection_reason: string;
  updated_at: string;
  embed_sources?: EmbedSourceDraft[];
};

type EmbedSourceDraft = {
  id?: string;
  label: string;
  provider: string;
  url: string;
  quality: string;
  language: string;
  status: "active" | "inactive" | "processing" | "failed";
  is_default: boolean;
};

type Draft = Omit<AdminContent, "id" | "status" | "rejection_reason" | "updated_at"> & { id?: string };
const emptyDraft: Draft = {
  type: "movie",
  title: "",
  slug: "",
  original_title: "",
  description: "",
  poster_url: "",
  backdrop_url: "",
  thumbnail_url: "",
  release_year: null,
  runtime_minutes: null,
  genres: [],
  tags: [],
  content_rating: "",
  country: "",
  language: "",
  audio_languages: [],
  subtitle_languages: [],
  anime_type: "",
  rights_verified: false,
  featured: false,
  trending: false,
  embed_sources: [],
};

const statusStyles: Record<string, string> = {
  draft: "bg-slate-400/10 text-slate-300",
  pending_review: "bg-amber-300/10 text-amber-200",
  approved: "bg-sky-300/10 text-sky-200",
  published: "bg-emerald-300/10 text-emerald-200",
  rejected: "bg-rose-300/10 text-rose-200",
  archived: "bg-slate-500/10 text-slate-400",
};

function toDraft(item: AdminContent): Draft {
  return { ...item, embed_sources: item.embed_sources || [] };
}

function toPayload(draft: Draft, canManageMedia: boolean) {
  const { embed_sources, ...content } = draft;
  return {
    ...content,
    release_year: draft.release_year || null,
    runtime_minutes: draft.runtime_minutes || null,
    ...(canManageMedia ? { embed_sources: embed_sources || [] } : {}),
  };
}

function ContentForm({
  initial,
  busy,
  canVerifyRights,
  canManageMedia,
  onCancel,
  onSave,
}: {
  initial: Draft;
  busy: boolean;
  canVerifyRights: boolean;
  canManageMedia: boolean;
  onCancel: () => void;
  onSave: (draft: Draft) => Promise<void>;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      await onSave(draft);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this content.");
    }
  }

  function textField<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updateEmbedSource(index: number, patch: Partial<EmbedSourceDraft>) {
    const sources = draft.embed_sources || [];
    textField("embed_sources", sources.map((source, sourceIndex) => ({
      ...source,
      ...(sourceIndex === index ? patch : patch.is_default ? { is_default: false } : {}),
    })));
  }

  const inputClass = "mt-1.5 w-full rounded-lg border border-white/10 bg-[#0a1015] px-3 py-2.5 text-xs text-[#e4ebed] outline-none focus:border-[#63c9ad]/60";
  const labelClass = "block text-[10px] font-medium text-[#aebbc0]";

  return (
    <form className="space-y-5" onSubmit={submit}>
      <div className="flex items-start justify-between gap-5">
        <div><h2 className="m-0 text-lg font-semibold">{draft.id ? "Edit catalog entry" : "Create content draft"}</h2><p className="mb-0 mt-1 text-[11px] text-[#829097]">Drafts are private until reviewed, approved, and published.</p></div>
        <button className="text-xl text-[#89969d] hover:text-white" type="button" onClick={onCancel} aria-label="Close form">×</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {!draft.id && <label className={labelClass}>Content type<select className={inputClass} value={draft.type} onChange={(event) => textField("type", event.target.value as Draft["type"])}><option value="movie">Movie</option><option value="series">Series</option><option value="anime">Anime</option></select></label>}
        <label className={labelClass}>Title *<input className={inputClass} required maxLength={200} value={draft.title} onChange={(event) => textField("title", event.target.value)} /></label>
        <label className={labelClass}>Slug *<input className={inputClass} required maxLength={180} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={draft.slug} onChange={(event) => textField("slug", event.target.value)} /><span className="mt-1 block text-[9px] text-[#77868d]">Lowercase letters, numbers, and hyphens.</span></label>
        <label className={labelClass}>Original / Japanese title<input className={inputClass} maxLength={200} value={draft.original_title} onChange={(event) => textField("original_title", event.target.value)} /></label>
        <label className={labelClass}>Release year<input className={inputClass} type="number" min={1888} max={2200} value={draft.release_year ?? ""} onChange={(event) => textField("release_year", event.target.value ? Number(event.target.value) : null)} /></label>
        {draft.type === "movie" && <label className={labelClass}>Runtime (minutes)<input className={inputClass} type="number" min={1} max={2000} value={draft.runtime_minutes ?? ""} onChange={(event) => textField("runtime_minutes", event.target.value ? Number(event.target.value) : null)} /></label>}
        {draft.type === "anime" && <label className={labelClass}>Anime type<select className={inputClass} value={draft.anime_type} onChange={(event) => textField("anime_type", event.target.value)}><option value="">Select type</option>{["TV", "Film", "OVA", "ONA", "Special"].map((item) => <option key={item}>{item}</option>)}</select></label>}
        <label className={labelClass}>Genres (comma-separated)<input className={inputClass} value={draft.genres.join(", ")} onChange={(event) => textField("genres", event.target.value.split(",").map((part) => part.trim()).filter(Boolean))} /></label>
        <label className={labelClass}>Tags (comma-separated)<input className={inputClass} value={draft.tags.join(", ")} onChange={(event) => textField("tags", event.target.value.split(",").map((part) => part.trim()).filter(Boolean))} /></label>
        <label className={labelClass}>Content rating<input className={inputClass} maxLength={30} placeholder="e.g. PG-13" value={draft.content_rating} onChange={(event) => textField("content_rating", event.target.value)} /></label>
        <label className={labelClass}>Country / region<input className={inputClass} maxLength={100} value={draft.country} onChange={(event) => textField("country", event.target.value)} /></label>
        <label className={labelClass}>Original language<input className={inputClass} maxLength={50} value={draft.language} onChange={(event) => textField("language", event.target.value)} /></label>
        <label className={labelClass}>Audio languages<input className={inputClass} value={draft.audio_languages.join(", ")} onChange={(event) => textField("audio_languages", event.target.value.split(",").map((part) => part.trim()).filter(Boolean))} /></label>
        <label className={labelClass}>Subtitle languages<input className={inputClass} value={draft.subtitle_languages.join(", ")} onChange={(event) => textField("subtitle_languages", event.target.value.split(",").map((part) => part.trim()).filter(Boolean))} /></label>
      </div>
      {canManageMedia && (
        <section className="space-y-3 rounded-xl border border-white/[0.08] bg-[#0c1318] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="m-0 text-xs font-semibold">Content-level embed providers</h3><p className="mb-0 mt-1 text-[9px] text-[#829097]">HTTPS URLs must match an exact hostname in PLAYBACK_EMBED_HOSTS. Sources play only after the title is published and rights are verified.</p></div>
            <button className="rounded-md border border-white/10 px-3 py-2 text-[10px] text-[#c4cfd3] hover:text-white" type="button" onClick={() => textField("embed_sources", [...(draft.embed_sources || []), { label: "", provider: "", url: "", quality: "", language: "", status: "inactive", is_default: false }])}>+ Add provider</button>
          </div>
          {(draft.embed_sources || []).map((source, index) => (
            <div className="grid gap-2 rounded-lg border border-white/[0.06] bg-[#10181e] p-3 sm:grid-cols-2 xl:grid-cols-4" key={source.id || `embed-${index}`}>
              <input className={inputClass} aria-label="Provider label" placeholder="Label (e.g. Server 1)" maxLength={100} required value={source.label} onChange={(event) => updateEmbedSource(index, { label: event.target.value })} />
              <input className={inputClass} aria-label="Provider name" placeholder="Provider" maxLength={100} required value={source.provider} onChange={(event) => updateEmbedSource(index, { provider: event.target.value })} />
              <input className={`${inputClass} sm:col-span-2`} aria-label="HTTPS embed URL" placeholder="https://approved-host.example/embed/..." type="url" required maxLength={2048} value={source.url} onChange={(event) => updateEmbedSource(index, { url: event.target.value })} />
              <input className={inputClass} aria-label="Video quality" placeholder="Quality (e.g. 1080p)" maxLength={30} value={source.quality} onChange={(event) => updateEmbedSource(index, { quality: event.target.value })} />
              <input className={inputClass} aria-label="Audio language" placeholder="Language (e.g. en)" maxLength={35} value={source.language} onChange={(event) => updateEmbedSource(index, { language: event.target.value })} />
              <select className={inputClass} aria-label="Provider status" value={source.status} onChange={(event) => updateEmbedSource(index, { status: event.target.value as EmbedSourceDraft["status"], is_default: event.target.value === "active" && source.is_default })}><option value="inactive">Inactive</option><option value="active">Active</option><option value="processing">Processing</option><option value="failed">Failed</option></select>
              <label className="flex items-center gap-2 text-[10px] text-[#b6c1c5]"><input className="accent-[#63c9ad]" type="checkbox" checked={source.is_default} disabled={source.status !== "active"} onChange={(event) => updateEmbedSource(index, { is_default: event.target.checked })} />Default source</label>
              <button className="justify-self-start rounded-md border border-rose-300/20 px-3 py-2 text-[10px] text-rose-100 hover:bg-rose-300/10" type="button" onClick={() => textField("embed_sources", (draft.embed_sources || []).filter((_, sourceIndex) => sourceIndex !== index))}>Remove provider</button>
            </div>
          ))}
        </section>
      )}
      <label className={labelClass}>Synopsis<textarea className={`${inputClass} min-h-24 resize-y`} maxLength={5000} value={draft.description} onChange={(event) => textField("description", event.target.value)} /></label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={labelClass}>Poster image URL<input className={inputClass} type="url" maxLength={2000} value={draft.poster_url} onChange={(event) => textField("poster_url", event.target.value)} /></label>
        <label className={labelClass}>Backdrop image URL<input className={inputClass} type="url" maxLength={2000} value={draft.backdrop_url} onChange={(event) => textField("backdrop_url", event.target.value)} /></label>
        <label className={labelClass}>Thumbnail URL<input className={inputClass} type="url" maxLength={2000} value={draft.thumbnail_url} onChange={(event) => textField("thumbnail_url", event.target.value)} /></label>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-3">
        {([
          ["rights_verified", "I confirm the platform has permission to use this content."],
          ["featured", "Feature on the public homepage"],
          ["trending", "Mark as trending"],
        ] as const).map(([field, label]) => <label className="inline-flex items-center gap-2 text-[10px] text-[#b6c1c5]" key={field}><input className="accent-[#63c9ad]" type="checkbox" checked={draft[field]} disabled={field === "rights_verified" && !canVerifyRights} onChange={(event) => textField(field, event.target.checked)} />{label}{field === "rights_verified" && !canVerifyRights && <span className="text-[9px] text-[#75858b]">(reviewer verification required)</span>}</label>)}
      </div>
      {error && <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200" role="alert">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.07] pt-4">
        <button className="rounded-lg border border-white/10 px-4 py-2.5 text-[11px] text-[#c3cdd1] hover:bg-white/[0.05]" type="button" onClick={onCancel}>Cancel</button>
        <button className="rounded-lg bg-[#c9f3df] px-4 py-2.5 text-[11px] font-semibold text-[#10231a] hover:bg-white disabled:opacity-60" type="submit" disabled={busy}>{busy ? "Saving..." : "Save draft"}</button>
      </div>
    </form>
  );
}

export default function ContentWorkspace({
  initialItems,
  permissions,
  initialType = "",
  mode = "catalog",
}: {
  initialItems: AdminContent[];
  permissions: PermissionKey[];
  initialType?: string;
  mode?: "catalog" | "approvals";
}) {
  const [items, setItems] = useState(initialItems);
  const [selected, setSelected] = useState<AdminContent | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState(initialType);
  const canCreate = permissions.includes("catalog.create");
  const canUpdate = permissions.includes("catalog.update");
  const canSubmit = permissions.includes("catalog.submit");
  const canApprove = permissions.includes("content.approve");
  const canPublish = permissions.includes("content.publish");
  const canArchive = permissions.includes("content.archive");
  const canManageMedia = permissions.includes("media.manage");

  const filtered = useMemo(() => items.filter((item) => {
    const matchesType = mode === "approvals" || !type || item.type === type;
    const matchesSearch = !search || `${item.title} ${item.slug} ${item.type}`.toLowerCase().includes(search.toLowerCase());
    return matchesType && matchesSearch;
  }), [items, mode, search, type]);

  async function openEditor(item: AdminContent) {
    setCreating(false);
    setError("");
    if (!canManageMedia) {
      setSelected(item);
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(`/api/admin/content/${item.id}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load content details.");
      setSelected(result as AdminContent);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load content details.");
    } finally {
      setBusy(false);
    }
  }

  async function save(draft: Draft) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(draft.id ? `/api/admin/content/${draft.id}` : "/api/admin/content", {
        method: draft.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(draft, canManageMedia)),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save content.");
      const saved = result as AdminContent;
      setItems((current) => draft.id
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [saved, ...current]);
      setSelected(null);
      setCreating(false);
      setNotice(draft.id ? "Content changes saved." : "Draft created.");
    } finally {
      setBusy(false);
    }
  }

  async function workflow(item: AdminContent, action: string) {
    const reason = action === "reject" ? window.prompt("Add a rejection reason:") : undefined;
    if (action === "reject" && !reason) return;
    if (action === "archive" && !window.confirm(`Archive “${item.title}”? It will no longer appear in the catalog.`)) return;
    if (action === "publish" && !window.confirm(`Publish “${item.title}” to the public catalog?`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/content/${item.id}/workflow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Workflow update failed.");
      if (mode === "approvals" || action === "archive") {
        setItems((current) => current.filter((entry) => entry.id !== item.id));
      } else {
        setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, ...result } : entry));
      }
      setNotice(`Content ${action} successful.`);
    } catch (reasonError) {
      setError(reasonError instanceof Error ? reasonError.message : "Workflow update failed.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "approvals" ? "Content approval queue" : "Catalog";
  const description = mode === "approvals"
    ? "Review content submissions. Rejections must include clear feedback."
    : "Create and maintain movies, series, and anime. Records are private until approved and published.";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><p className="mb-2 text-[9px] font-semibold tracking-[2px] text-[#68c8a7]">{mode === "approvals" ? "EDITORIAL REVIEW" : "CONTENT MANAGEMENT"}</p><h1 className="m-0 text-[27px] font-semibold">{title}</h1><p className="mb-0 mt-2 text-xs text-[#8b989f]">{description}</p></div>
        {mode === "catalog" && canCreate && <button className="rounded-lg bg-[#c9f3df] px-4 py-2.5 text-[11px] font-semibold text-[#10231a] hover:bg-white" type="button" onClick={() => { setSelected(null); setCreating(true); }}>+ New content</button>}
      </div>
      {notice && <p className="mb-4 rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] px-4 py-3 text-xs text-emerald-100" role="status">{notice}</p>}
      {error && <p className="mb-4 rounded-lg border border-red-300/20 bg-red-300/[0.06] px-4 py-3 text-xs text-red-100" role="alert">{error}</p>}

      {(creating || selected) && (
        <section className="mb-6 rounded-xl border border-[#63c9ad]/20 bg-[#10181e] p-5 md:p-6">
          <ContentForm
            key={selected?.id || "create"}
            initial={selected ? toDraft(selected) : { ...emptyDraft, type: (type || "movie") as Draft["type"] }}
            busy={busy}
            canVerifyRights={permissions.includes("content.approve")}
            canManageMedia={canManageMedia}
            onCancel={() => { setSelected(null); setCreating(false); }}
            onSave={save}
          />
        </section>
      )}

      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#10171d]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-4">
          <div className="flex flex-wrap items-center gap-2">
            {mode === "catalog" && <select className="rounded-lg border border-white/10 bg-[#0a1015] px-3 py-2 text-[11px] text-[#cbd6da] outline-none focus:border-[#63c9ad]/50" value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by content type"><option value="">All types</option><option value="movie">Movies</option><option value="series">Series</option><option value="anime">Anime</option></select>}
            <label className="sr-only" htmlFor="catalog-search">Search catalog</label><input id="catalog-search" className="w-[min(280px,70vw)] rounded-lg border border-white/10 bg-[#0a1015] px-3 py-2 text-[11px] text-[#e2e8ea] outline-none placeholder:text-[#65747b] focus:border-[#63c9ad]/50" placeholder="Search title or slug..." value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <span className="text-[10px] text-[#819097]">{filtered.length} record{filtered.length === 1 ? "" : "s"}</span>
        </div>
        {filtered.length ? (
          <div className="divide-y divide-white/[0.05]">
            {filtered.map((item) => (
              <article className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5" key={item.id}>
                <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#1a2429] bg-cover bg-center text-[10px] uppercase text-[#85969b]" style={item.poster_url ? { backgroundImage: `url("${item.poster_url}")` } : undefined} aria-hidden="true">{item.poster_url ? null : item.type.slice(0, 1)}</div>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="m-0 truncate text-xs font-semibold text-[#e0e8ea]">{item.title}</h2><span className="rounded bg-white/[0.05] px-2 py-1 text-[9px] capitalize text-[#a0adb1]">{item.type}</span><span className={`rounded-full px-2 py-1 text-[9px] capitalize ${statusStyles[item.status] || statusStyles.draft}`}>{item.status.replace("_", " ")}</span>{!item.rights_verified && <span className="rounded bg-amber-300/10 px-2 py-1 text-[9px] text-amber-200">Rights not confirmed</span>}</div><p className="mb-0 mt-1 truncate text-[10px] text-[#7f8e94]">/{item.slug} · Updated {new Date(item.updated_at).toLocaleDateString()}</p>{item.rejection_reason && <p className="mb-0 mt-1 text-[10px] text-rose-200">Review note: {item.rejection_reason}</p>}</div>
                <div className="flex flex-wrap items-center gap-2">
                  {canUpdate && item.status !== "archived" && mode === "catalog" && <button className="rounded-md border border-white/10 px-2.5 py-2 text-[10px] text-[#c4cfd3] hover:border-white/20 hover:text-white" type="button" disabled={busy} onClick={() => void openEditor(item)}>Edit</button>}
                  {canSubmit && ["draft", "rejected"].includes(item.status) && <button className="rounded-md border border-sky-300/20 px-2.5 py-2 text-[10px] text-sky-100 hover:bg-sky-300/10 disabled:opacity-50" disabled={busy || !item.rights_verified} type="button" onClick={() => void workflow(item, "submit")}>Submit</button>}
                  {canApprove && item.status === "pending_review" && <><button className="rounded-md border border-rose-300/20 px-2.5 py-2 text-[10px] text-rose-100 hover:bg-rose-300/10" disabled={busy} type="button" onClick={() => void workflow(item, "reject")}>Reject</button><button className="rounded-md border border-emerald-300/20 px-2.5 py-2 text-[10px] text-emerald-100 hover:bg-emerald-300/10" disabled={busy} type="button" onClick={() => void workflow(item, "approve")}>Approve</button></>}
                  {canPublish && item.status === "approved" && <button className="rounded-md border border-emerald-300/20 px-2.5 py-2 text-[10px] text-emerald-100 hover:bg-emerald-300/10" disabled={busy || !item.rights_verified} type="button" onClick={() => void workflow(item, "publish")}>Publish</button>}
                  {canPublish && item.status === "published" && <button className="rounded-md border border-amber-300/20 px-2.5 py-2 text-[10px] text-amber-100 hover:bg-amber-300/10" disabled={busy} type="button" onClick={() => void workflow(item, "unpublish")}>Unpublish</button>}
                  {canArchive && !["archived", "published"].includes(item.status) && mode === "catalog" && <button className="rounded-md border border-white/10 px-2.5 py-2 text-[10px] text-[#9ba8ad] hover:border-rose-300/30 hover:text-rose-100" disabled={busy} type="button" onClick={() => void workflow(item, "archive")}>Archive</button>}
                  {item.type !== "movie" && permissions.includes("episodes.manage") && <Link className="rounded-md border border-white/10 px-2.5 py-2 text-[10px] text-[#a9ddd0] no-underline hover:border-[#63c9ad]/30" href={`/admin/episodes?content=${item.id}`}>Episodes</Link>}
                </div>
              </article>
            ))}
          </div>
        ) : <div className="px-5 py-12 text-center"><p className="text-sm font-medium text-[#d3dcdf]">{mode === "approvals" ? "Nothing waiting for review" : "No content found"}</p><p className="mb-0 mt-2 text-xs text-[#819097]">{mode === "approvals" ? "New submissions will appear here." : "Create a draft to start building your catalog."}</p></div>}
      </section>
      <p className="mt-4 text-[10px] text-[#728087]">Movie/series metadata and artwork fields are managed here. Public display requires an approved, published record with rights verification.</p>
    </div>
  );
}
