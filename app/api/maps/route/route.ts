import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateRouteLeg } from "@/lib/maps/routing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const routeRequestSchema = z.object({
  segments: z
    .array(
      z.object({
        segmentId: z.string().min(1),
        fromStopId: z.string().min(1),
        toStopId: z.string().min(1),
        from: z.tuple([z.number().finite(), z.number().finite()]),
        to: z.tuple([z.number().finite(), z.number().finite()]),
        transportMode: z.enum([
          "CAR",
          "CAB",
          "BUS",
          "TRAIN",
          "FLIGHT",
          "BIKE",
          "WALK",
        ]),
      })
    )
    .max(30),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`route:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Routing rate limit reached. Please retry shortly." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.resetAfterSeconds) },
      }
    );
  }

  try {
    const body = await request.json();
    const parsed = routeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid route calculation payload",
        },
        { status: 400 }
      );
    }

    const legs = await Promise.all(
      parsed.data.segments.map((seg) => calculateRouteLeg(seg))
    );

    return NextResponse.json({ legs });
  } catch {
    return NextResponse.json(
      { error: "Failed to calculate route segments" },
      { status: 500 }
    );
  }
}
