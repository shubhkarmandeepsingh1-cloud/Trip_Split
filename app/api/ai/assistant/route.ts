import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runTravelAssistant } from "@/lib/ai/gemini-assistant";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const assistantRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a travel question.")
    .max(1500, "Message is too long (max 1500 characters)."),
  previousInteractionId: z.string().optional(),
  tripContext: z.object({
    tripId: z.string().min(1),
    tripName: z.string().min(1).max(120),
    origin: z.string().min(1).max(100),
    destination: z.string().min(1).max(100),
    startDate: z.string().min(1),
    endDate: z.string().min(1),
    baseCurrency: z.string().min(3).max(5),
    groupSize: z.number().int().min(1).max(100),
    stops: z
      .array(
        z.object({
          name: z.string().min(1).max(100),
          arrivalDateTime: z.string(),
          departureDateTime: z.string(),
          stayDuration: z.number().min(0),
          notes: z.string().max(400),
          transportToNext: z
            .enum(["CAR", "CAB", "BUS", "TRAIN", "FLIGHT", "BIKE", "WALK"])
            .optional(),
        })
      )
      .max(30),
    preferences: z
      .object({
        pace: z.enum(["relaxed", "balanced", "packed"]).optional(),
        budgetTier: z.enum(["budget", "moderate", "luxury"]).optional(),
        interests: z.array(z.string().max(40)).max(8).optional(),
      })
      .optional(),
  }),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rl = checkRateLimit(`ai-assistant:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `AI rate limit exceeded. Please wait ${rl.resetAfterSeconds}s before sending another message.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.resetAfterSeconds) },
      }
    );
  }

  try {
    const body = await request.json();
    const parsed = assistantRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid AI assistant payload",
        },
        { status: 400 }
      );
    }

    const result = await runTravelAssistant({
      message: parsed.data.message,
      tripContext: parsed.data.tripContext,
      previousInteractionId: parsed.data.previousInteractionId,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reach Gemini AI service";
    console.error("[AI Assistant Error]", message);

    const lower = message.toLowerCase();
    const isRateLimited =
      message.includes("429") ||
      lower.includes("quota") ||
      lower.includes("rate limit");

    if (isRateLimited) {
      return NextResponse.json(
        {
          error:
            "Gemini API rate limit or quota reached. Please wait a moment and try again.",
        },
        { status: 429 }
      );
    }

    if (
      message.includes("401") ||
      message.includes("403") ||
      lower.includes("api key") ||
      lower.includes("permission")
    ) {
      return NextResponse.json(
        {
          error:
            "Gemini API authentication failed. Please verify GEMINI_API_KEY in your environment variables.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        error:
          "AI Travel Assistant encountered an error. Please try again in a moment.",
      },
      { status: 502 }
    );
  }
}
