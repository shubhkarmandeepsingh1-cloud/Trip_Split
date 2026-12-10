import { NextRequest, NextResponse } from "next/server";

const ALLOWED_STYLES = new Set(["streets-v2", "streets-v2-dark", "outdoor-v2"]);

export async function GET(
  _request: NextRequest,
  context: {
    params: Promise<{ style: string; z: string; x: string; y: string }>;
  }
) {
  const key = process.env.MAPTILER_API_KEY?.trim();
  if (!key) {
    return NextResponse.json(
      { error: "MAPTILER_API_KEY is not configured" },
      { status: 503 }
    );
  }

  const { style, z, x, y } = await context.params;
  if (!ALLOWED_STYLES.has(style)) {
    return NextResponse.json({ error: "Invalid map style" }, { status: 400 });
  }

  const cleanY = y.replace(/\.png$/i, "");
  if (!/^\d+$/.test(z) || !/^\d+$/.test(x) || !/^\d+$/.test(cleanY)) {
    return NextResponse.json(
      { error: "Invalid tile coordinates" },
      { status: 400 }
    );
  }

  const upstreamUrl = `https://api.maptiler.com/maps/${style}/256/${z}/${x}/${cleanY}.png?key=${encodeURIComponent(
    key
  )}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(upstreamUrl, {
      signal: controller.signal,
      next: { revalidate: 86400 },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to load tile from MapTiler" },
        { status: res.status }
      );
    }

    const buffer = await res.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "image/png",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "MapTiler tile request timed out" },
      { status: 504 }
    );
  }
}
