import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  generateStopRecommendations,
  resolveCityCoordinates,
} from "@/lib/recommendations";
import type { StopRecommendation } from "@/types/tripsplit";

const STOP_REC_SCHEMA = {
  type: "object",
  properties: {
    stopName: { type: "string" },
    tagline: { type: "string" },
    attractions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          duration: { type: "string" },
        },
        required: ["name", "description", "duration"],
      },
    },
    localFood: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          estimatedCost: { type: "string" },
        },
        required: ["name", "description", "estimatedCost"],
      },
    },
    activities: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          bestTime: { type: "string" },
          tip: { type: "string" },
        },
        required: ["name", "bestTime", "tip"],
      },
    },
  },
  required: ["stopName", "tagline", "attractions", "localFood", "activities"],
};

export async function GET(request: NextRequest) {
  const stop = request.nextUrl.searchParams.get("stop")?.trim() || "Destination";
  const isKnownCity = Boolean(resolveCityCoordinates(stop));
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!isKnownCity && apiKey) {
    try {
      const client = new GoogleGenAI({ apiKey });
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-4-hydrogen";
      const interaction = await client.interactions.create({
        model,
        input: `Generate 3 attractions, 2 local food recommendations, and 2 group activities for ${stop}. Keep descriptions concise.`,
        generation_config: { temperature: 0.4, max_output_tokens: 900 },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: STOP_REC_SCHEMA,
        },
      });
      if (interaction.output_text) {
        const parsed = JSON.parse(
          interaction.output_text
        ) as StopRecommendation;
        if (parsed?.attractions?.length) {
          return NextResponse.json(parsed);
        }
      }
    } catch {
      // Fall back smoothly to deterministic recommendations
    }
  }

  const recommendations = generateStopRecommendations(stop);
  return NextResponse.json(recommendations);
}
