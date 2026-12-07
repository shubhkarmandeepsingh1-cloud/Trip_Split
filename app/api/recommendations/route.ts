import { NextRequest, NextResponse } from "next/server";
import { generateStopRecommendations } from "@/lib/recommendations";

export async function GET(request: NextRequest) {
  const stop = request.nextUrl.searchParams.get("stop") ?? "Destination";
  const recommendations = generateStopRecommendations(stop);
  return NextResponse.json(recommendations);
}
