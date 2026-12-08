"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { PlaybackSource } from "@/lib/playback/config";
import { catalogImageUrl } from "@/lib/catalog/images";

type WatchPlayerProps = {
  contentId: string;
  mediaType: "movie" | "series";
  title: string;
  poster: string;
  season?: number;
  episode?: number;
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remaining = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

export default function WatchPlayer({
  contentId,
  mediaType,
  title,
  poster,
  season,
  episode,
}: WatchPlayerProps) {
  const playerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cleanupEngineRef = useRef<(() => void) | null>(null);
  const [sources, setSources] = useState<PlaybackSource[]>([]);
  const [activeSourceId, setActiveSourceId] = useState("");
  const [loadingSources, setLoadingSources] = useState(true);
  const [sourceError, setSourceError] = useState("");
  const [engineError, setEngineError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  const sourceEndpoint = `/api/playback/${mediaType}/${encodeURIComponent(contentId)}${
    mediaType === "series" ? `?season=${season ?? 1}&episode=${episode ?? 1}` : ""
  }`;
  const activeSource = sources.find((source) => source.id === activeSourceId) ?? null;

  useEffect(() => {
    const controller = new AbortController();

    async function loadSources() {
      try {
        const response = await fetch(sourceEndpoint, {
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
        const result = await response.json() as { sources?: PlaybackSource[]; error?: string };
        if (!response.ok) throw new Error(result.error || "Playback sources could not be loaded.");
        if (!Array.isArray(result.sources)) throw new Error("The playback service returned an invalid response.");
        const orderedSources = [...result.sources].sort(
          (left, right) => Number(Boolean(right.isDefault)) - Number(Boolean(left.isDefault)),
        );
        setSources(orderedSources);
        setActiveSourceId(orderedSources.find((source) => source.isDefault)?.id ?? orderedSources[0]?.id ?? "");
      } catch (error) {
        if (controller.signal.aborted) return;
        setSourceError(error instanceof Error ? error.message : "Playback sources could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setLoadingSources(false);
      }
    }

    void loadSources();
    return () => controller.abort();
  }, [sourceEndpoint]);

  useEffect(() => {
    const video = videoRef.current;
    const source = activeSource;
    cleanupEngineRef.current?.();
    cleanupEngineRef.current = null;
    if (!video) return;
    if (!source || source.kind === "embed") {
      video.pause();
      video.removeAttribute("src");
      video.load();
      return;
    }
    const activeVideo: HTMLVideoElement = video;
    const playbackSource: PlaybackSource = source;

    let cancelled = false;
    async function attachSource() {
      try {
        if (playbackSource.kind === "mp4") {
          activeVideo.src = playbackSource.url;
          activeVideo.load();
          return;
        }

        if (playbackSource.kind === "hls") {
          if (activeVideo.canPlayType("application/vnd.apple.mpegurl")) {
            activeVideo.src = playbackSource.url;
            activeVideo.load();
            return;
          }
          const { default: Hls } = await import("hls.js");
          if (cancelled) return;
          if (!Hls.isSupported()) throw new Error("This browser cannot play HLS streams.");
          const player = new Hls({ enableWorker: true });
          player.loadSource(playbackSource.url);
          player.attachMedia(activeVideo);
          cleanupEngineRef.current = () => player.destroy();
          return;
        }

        const dashjs = await import("dashjs");
        if (cancelled) return;
        const player = dashjs.MediaPlayer().create();
        player.initialize(activeVideo, playbackSource.url, false);
        cleanupEngineRef.current = () => player.reset();
      } catch (error) {
        if (!cancelled) {
          setEngineError(error instanceof Error ? error.message : "This source could not be prepared.");
        }
      }
    }

    void attachSource();
    return () => {
      cancelled = true;
      cleanupEngineRef.current?.();
      cleanupEngineRef.current = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [activeSource]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setEngineError("Playback was blocked. Press play to try again."));
    else video.pause();
  }

  function handleKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (event.key === " " || event.key.toLowerCase() === "k") {
      event.preventDefault();
      togglePlayback();
    } else if (event.key === "ArrowRight" && videoRef.current) {
      videoRef.current.currentTime += 10;
    } else if (event.key === "ArrowLeft" && videoRef.current) {
      videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
    } else if (event.key.toLowerCase() === "f") {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void playerRef.current?.requestFullscreen();
    } else if (event.key.toLowerCase() === "m") {
      const video = videoRef.current;
      if (video) video.muted = !video.muted;
    }
  }

  const posterUrl = catalogImageUrl(poster, 1600);

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1116] shadow-[0_28px_90px_rgba(0,0,0,0.42)]" aria-label="Video player">
      <div
        ref={playerRef}
        className="group relative aspect-video overflow-hidden bg-[#030507] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#cfb98e]"
        tabIndex={0}
        onKeyDown={handleKeyboard}
      >
        {activeSource?.kind === "embed" ? (
          <iframe
            className="absolute inset-0 h-full w-full border-0"
            src={activeSource.url}
            title={`${title} licensed video player`}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
          />
        ) : (
          <>
            <video
              ref={videoRef}
              className="absolute inset-0 h-full w-full bg-black object-contain"
              playsInline
              preload="metadata"
              poster={posterUrl}
              onPlay={() => { setPlaying(true); setBuffering(false); }}
              onPause={() => setPlaying(false)}
              onWaiting={() => setBuffering(true)}
              onCanPlay={() => setBuffering(false)}
              onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
              onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
              onVolumeChange={(event) => {
                setVolume(event.currentTarget.volume);
                setMuted(event.currentTarget.muted);
              }}
              onError={() => {
                if (activeSource) setEngineError("This video source could not be played. Try another source or check its availability.");
              }}
            />
            {(!activeSource || loadingSources || buffering || engineError) && (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center bg-cover bg-center px-6 text-center"
                style={{ backgroundImage: `linear-gradient(180deg,rgba(4,8,10,.55),rgba(4,8,10,.94)),url("${posterUrl}")` }}
              >
                {loadingSources || buffering ? (
                  <>
                    <span className="mb-4 h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-[#d8c29a]" aria-hidden="true" />
                    <p className="text-sm text-white/75">{loadingSources ? "Preparing your screening…" : "Buffering…"}</p>
                  </>
                ) : engineError ? (
                  <div className="max-w-md">
                    <span className="mb-3 block text-2xl text-[#e2c99e]" aria-hidden="true">!</span>
                    <p className="font-medium text-white">This source is unavailable</p>
                    <p className="mt-2 text-sm leading-6 text-white/60">{engineError}</p>
                  </div>
                ) : (
                  <div className="max-w-md">
                    <span className="mb-4 mx-auto grid h-14 w-14 place-items-center rounded-full border border-white/20 bg-white/[0.06] text-[#e1c99b]">
                      <svg className="ml-1 h-5 w-5 fill-current" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 2.8a1 1 0 0 1 1.5-.86l11 6.35a2 2 0 0 1 0 3.46L6 18.1a1 1 0 0 1-1.5-.86z" /></svg>
                    </span>
                    <p className="text-base font-medium text-white">Your screening room is ready</p>
                    <p className="mt-2 text-sm leading-6 text-white/60">A licensed video URL or embed has not been configured for this title yet.</p>
                  </div>
                )}
              </div>
            )}
            {activeSource && !loadingSources && !engineError && (
              <button
                className={`absolute inset-0 z-[1] grid place-items-center bg-black/10 transition-opacity ${playing ? "opacity-0 group-hover:opacity-100" : "opacity-100"}`}
                type="button"
                onClick={togglePlayback}
                aria-label={playing ? "Pause playback" : "Start playback"}
              >
                {!playing && <span className="grid h-16 w-16 place-items-center rounded-full border border-white/50 bg-black/35 text-white shadow-xl backdrop-blur-md"><svg className="ml-1 h-5 w-5 fill-current" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 2.8a1 1 0 0 1 1.5-.86l11 6.35a2 2 0 0 1 0 3.46L6 18.1a1 1 0 0 1-1.5-.86z" /></svg></span>}
              </button>
            )}
          </>
        )}
        {activeSource && activeSource.kind !== "embed" && !engineError && (
          <div className="absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-black/95 via-black/65 to-transparent px-4 pb-4 pt-12 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <input
              className="mb-3 block h-1 w-full cursor-pointer accent-[#dbc69e]"
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
              aria-label="Seek video"
              onChange={(event) => {
                if (videoRef.current) videoRef.current.currentTime = Number(event.target.value);
              }}
            />
            <div className="flex items-center gap-3 text-white">
              <button className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/10" type="button" onClick={togglePlayback} aria-label={playing ? "Pause" : "Play"}>{playing ? "Ⅱ" : "▶"}</button>
              <button className="grid h-8 w-8 place-items-center rounded-full text-sm hover:bg-white/10" type="button" onClick={() => { if (videoRef.current) videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10); }} aria-label="Back 10 seconds">↶</button>
              <button className="grid h-8 w-8 place-items-center rounded-full text-sm hover:bg-white/10" type="button" onClick={() => { if (videoRef.current) videoRef.current.currentTime += 10; }} aria-label="Forward 10 seconds">↷</button>
              <span className="min-w-[88px] text-[11px] tabular-nums text-white/75">{formatTime(currentTime)} <span className="text-white/35">/</span> {formatTime(duration)}</span>
              <button className="grid h-8 w-8 place-items-center rounded-full text-sm hover:bg-white/10" type="button" onClick={() => { if (videoRef.current) videoRef.current.muted = !videoRef.current.muted; }} aria-label={muted ? "Unmute" : "Mute"}>{muted ? "×" : "◖"}</button>
              <input className="hidden w-20 accent-[#dbc69e] sm:block" type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} aria-label="Volume" onChange={(event) => { if (videoRef.current) videoRef.current.volume = Number(event.target.value); }} />
              <button className="ml-auto grid h-8 w-8 place-items-center rounded-full text-lg hover:bg-white/10" type="button" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void playerRef.current?.requestFullscreen(); }} aria-label="Toggle fullscreen">⛶</button>
            </div>
          </div>
        )}
        {loadingSources && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/35" role="status">
            <span className="sr-only">Loading playback sources</span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-[#dfe5e5]">{title}</p>
          <p className="mt-1 text-[9px] text-[#829096]">
            {sourceError || (activeSource
              ? [activeSource.provider, activeSource.quality, activeSource.language].filter(Boolean).join(" · ") || "Licensed playback source"
              : sources.length ? "Licensed playback source" : "Streamhub player")}
          </p>
        </div>
        {sources.length > 1 && (
          <label className="flex items-center gap-2 text-[9px] text-[#9ba7ac]">
            Source
            <select className="max-w-40 rounded-md border border-white/10 bg-[#11181d] px-2.5 py-2 text-[10px] text-white outline-none focus:border-[#d8c29a]/60" value={activeSourceId} onChange={(event) => {
              setActiveSourceId(event.target.value);
              setEngineError("");
              setCurrentTime(0);
              setDuration(0);
              setPlaying(false);
            }} aria-label="Choose playback source">
              {sources.map((source) => <option key={source.id} value={source.id}>{source.label}{source.provider ? ` · ${source.provider}` : ""}{source.quality ? ` · ${source.quality}` : ""}{source.isDefault ? " · Default" : ""}</option>)}
            </select>
          </label>
        )}
        {activeSource && sources.length === 1 && <span className="rounded-full border border-white/10 px-2.5 py-1 text-[9px] text-[#bbc4c5]">{activeSource.label}{activeSource.quality ? ` · ${activeSource.quality}` : ""}{activeSource.language ? ` · ${activeSource.language}` : ""}</span>}
        {!loadingSources && sourceError && <p className="w-full text-[10px] text-rose-200" role="alert">{sourceError}</p>}
      </div>
    </section>
  );
}
