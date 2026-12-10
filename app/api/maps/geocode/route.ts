import { NextRequest, NextResponse } from "next/server";
import { geocodePlaceServer } from "@/lib/maps/geocode";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`geocode:${ip}`, 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many geocoding requests. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.resetAfterSeconds) },
      }
    );
  }

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json(
      { error: "Provide at least 2 characters to search a location." },
      { status: 400 }
    );
  }

  try {
    const results = await geocodePlaceServer(q, 5);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "Unable to geocode location right now." },
      { status: 502 }
    );
  }
}
