import { getPlaybackSources } from "@/lib/playback/service";
import { PlaybackConfigurationError } from "@/lib/playback/config";

type RouteContext = {
  params: Promise<{ type: string; id: string }>;
};

function positiveQueryInteger(value: string | null, label: string) {
  if (value === null) return undefined;
  if (!/^[1-9]\d{0,3}$/.test(value)) {
    throw new Error(`${label} must be a positive integer.`);
  }
  return Number(value);
}

export async function GET(request: Request, { params }: RouteContext) {
  const { type, id } = await params;
  if (type !== "movie" && type !== "series") {
    return Response.json({ error: "Playback type must be movie or series." }, { status: 400 });
  }

  const url = new URL(request.url);
  let season: number | undefined;
  let episode: number | undefined;
  try {
    season = positiveQueryInteger(url.searchParams.get("season"), "Season");
    episode = positiveQueryInteger(url.searchParams.get("episode"), "Episode");
    if ((season === undefined) !== (episode === undefined)) {
      return Response.json({ error: "Season and episode must be provided together." }, { status: 400 });
    }
    if (type === "series" && season === undefined) {
      return Response.json({ error: "Series playback requires a season and episode." }, { status: 400 });
    }
    if (type === "movie" && season !== undefined) {
      return Response.json({ error: "Movie playback does not accept a season or episode." }, { status: 400 });
    }

    const sources = getPlaybackSources({
      contentId: id,
      mediaType: type,
      ...(season !== undefined && episode !== undefined ? { season, episode } : {}),
    });
    return Response.json(
      { sources },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof Error && !(error instanceof PlaybackConfigurationError)) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error("[playback] Could not load configured playback sources.", error);
    return Response.json({ error: "Playback sources are not configured correctly." }, { status: 500 });
  }
}
