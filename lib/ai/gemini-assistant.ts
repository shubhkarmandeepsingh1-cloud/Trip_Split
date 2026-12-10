import { GoogleGenAI } from "@google/genai";
import { geocodePlaceServer } from "@/lib/maps/geocode";
import {
  generateStopRecommendations,
  resolveCityCoordinates,
} from "@/lib/recommendations";
import type {
  AiItineraryDay,
  AiRecommendedPlace,
  AiTripContext,
} from "@/types/tripsplit";

const DEFAULT_MODEL = "gemini-4-hydrogen";

const ASSISTANT_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description:
        "Clear, helpful, well-formatted Markdown response tailored to the trip context.",
    },
    itinerary: {
      type: "array",
      description:
        "Optional day-by-day itinerary when the user asks for an itinerary or trip plan.",
      items: {
        type: "object",
        properties: {
          day: { type: "integer" },
          title: { type: "string" },
          summary: { type: "string" },
          stops: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["day", "title", "summary", "stops"],
      },
    },
    suggestedPlaces: {
      type: "array",
      description:
        "Up to 6 concrete attractions, food spots, activities, or intermediate stops that can be plotted on the map and optionally added to the route.",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          category: {
            type: "string",
            enum: ["attraction", "food", "activity", "stop"],
          },
          description: { type: "string" },
          cityOrArea: { type: "string" },
          estimatedDuration: { type: "string" },
          recommendedDay: { type: "integer" },
          latitude: { type: "number" },
          longitude: { type: "number" },
          notes: { type: "string" },
        },
        required: [
          "name",
          "category",
          "description",
          "cityOrArea",
          "estimatedDuration",
        ],
      },
    },
  },
  required: ["reply", "suggestedPlaces"],
};

export interface AssistantGenerationResult {
  reply: string;
  itinerary: AiItineraryDay[];
  suggestedPlaces: AiRecommendedPlace[];
  interactionId?: string;
  isFallback: boolean;
  notice?: string;
}

function computeTripDays(startDate: string, endDate: string): number {
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 1;
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}

function buildSystemInstruction(ctx: AiTripContext): string {
  const durationDays = computeTripDays(ctx.startDate, ctx.endDate);
  const stopLines =
    ctx.stops.length > 0
      ? ctx.stops
          .map(
            (s, i) =>
              `${i + 1}. ${s.name} (Stay: ${Math.round(
                s.stayDuration / 60
              )}h${s.transportToNext ? `, next leg: ${s.transportToNext}` : ""}${
                s.notes ? `, notes: ${s.notes}` : ""
              })`
          )
          .join("\n")
      : "No intermediate stops added yet.";

  const prefs = ctx.preferences
    ? `Pace: ${ctx.preferences.pace ?? "balanced"}, Budget tier: ${
        ctx.preferences.budgetTier ?? "moderate"
      }, Interests: ${
        ctx.preferences.interests?.join(", ") || "sightseeing, local food"
      }`
    : "Pace: balanced, Budget tier: moderate";

  return [
    "You are TripSplit AI, an expert collaborative group travel planner.",
    "Always tailor recommendations to the active trip context below. Never invent or request private user emails, member names, or personal expense ledger records.",
    "",
    "ACTIVE TRIP CONTEXT:",
    `- Trip Name: ${ctx.tripName}`,
    `- Route: ${ctx.origin} -> ${ctx.destination}`,
    `- Dates: ${ctx.startDate} to ${ctx.endDate} (${durationDays} days)`,
    `- Group Size: ${ctx.groupSize} travelers`,
    `- Trip Currency: ${ctx.baseCurrency}`,
    `- Preferences: ${prefs}`,
    "- Current Ordered Stops:",
    stopLines,
    "",
    "INSTRUCTIONS:",
    "1. Give practical, group-friendly travel advice, day-wise itineraries, sightseeing, local food, or budget breakdowns in the trip currency.",
    "2. Respect the group's transport modes and available time between stops.",
    "3. Whenever you mention specific attractions, restaurants, activities, or intermediate stops, include up to 6 of them in `suggestedPlaces` with accurate real-world `latitude` and `longitude` coordinates so they can be rendered as pins on the Leaflet map.",
    "4. When the user asks for an itinerary, populate `itinerary` with ordered day-by-day entries.",
  ].join("\n");
}

async function enrichPlaceCoordinates(
  places: Array<{
    name: string;
    category: "attraction" | "food" | "activity" | "stop";
    description: string;
    cityOrArea: string;
    estimatedDuration: string;
    recommendedDay?: number;
    latitude?: number;
    longitude?: number;
    notes?: string;
  }>
): Promise<AiRecommendedPlace[]> {
  const enriched = await Promise.all(
    places.slice(0, 6).map(async (p, idx) => {
      let lat =
        typeof p.latitude === "number" &&
        Number.isFinite(p.latitude) &&
        Math.abs(p.latitude) > 0.01 &&
        Math.abs(p.latitude) <= 90
          ? p.latitude
          : null;
      let lng =
        typeof p.longitude === "number" &&
        Number.isFinite(p.longitude) &&
        Math.abs(p.longitude) > 0.01 &&
        Math.abs(p.longitude) <= 180
          ? p.longitude
          : null;

      if (lat === null || lng === null) {
        const candidates = await geocodePlaceServer(
          `${p.name}, ${p.cityOrArea}`,
          1
        );
        if (candidates[0]) {
          lat = candidates[0].latitude;
          lng = candidates[0].longitude;
        } else {
          const areaCandidates = await geocodePlaceServer(p.cityOrArea, 1);
          if (areaCandidates[0]) {
            // Offset slightly so multiple spots in the same city do not stack identically
            lat = areaCandidates[0].latitude + (idx - 2) * 0.008;
            lng = areaCandidates[0].longitude + (idx - 2) * 0.008;
          } else {
            const local = resolveCityCoordinates(p.cityOrArea);
            if (local) {
              lat = local[0] + (idx - 2) * 0.008;
              lng = local[1] + (idx - 2) * 0.008;
            }
          }
        }
      }

      return {
        id: `ai-place-${Date.now()}-${idx}`,
        name: p.name,
        category: p.category,
        description: p.description,
        cityOrArea: p.cityOrArea,
        estimatedDuration: p.estimatedDuration,
        recommendedDay: p.recommendedDay,
        latitude: lat,
        longitude: lng,
        notes: p.notes,
      } satisfies AiRecommendedPlace;
    })
  );

  return enriched;
}

async function buildFallbackAssistantResponse(
  message: string,
  ctx: AiTripContext,
  notice: string
): Promise<AssistantGenerationResult> {
  const focusCity =
    ctx.stops[ctx.stops.length - 1]?.name || ctx.destination || ctx.origin;
  const rec = generateStopRecommendations(focusCity);
  const days = computeTripDays(ctx.startDate, ctx.endDate);

  const rawPlaces = [
    ...rec.attractions.map((a) => ({
      name: a.name,
      category: "attraction" as const,
      description: a.description,
      cityOrArea: focusCity,
      estimatedDuration: a.duration,
      notes: `Recommended attraction in ${focusCity}`,
    })),
    ...rec.localFood.slice(0, 2).map((f) => ({
      name: f.name,
      category: "food" as const,
      description: `${f.description} (${f.estimatedCost})`,
      cityOrArea: focusCity,
      estimatedDuration: "1 hr",
      notes: `Local dining (${f.estimatedCost})`,
    })),
    ...rec.activities.slice(0, 1).map((act) => ({
      name: act.name,
      category: "activity" as const,
      description: `${act.tip} (Best time: ${act.bestTime})`,
      cityOrArea: focusCity,
      estimatedDuration: "1.5 hrs",
      notes: act.tip,
    })),
  ];

  const suggestedPlaces = await enrichPlaceCoordinates(rawPlaces);

  const itinerary: AiItineraryDay[] = Array.from(
    { length: Math.min(days, 5) },
    (_, i) => {
      const stop = ctx.stops[i % Math.max(1, ctx.stops.length)];
      const cityName = stop?.name ?? focusCity;
      return {
        day: i + 1,
        title: `Day ${i + 1}: Exploring ${cityName}`,
        summary: `Group-friendly pace for ${ctx.groupSize} travelers in ${cityName}.`,
        stops: suggestedPlaces
          .filter((_, idx) => idx % Math.min(days, 5) === i)
          .map((p) => p.name),
      };
    }
  );

  const reply = [
    `Here are curated suggestions for **${ctx.tripName}** (${ctx.origin} → ${ctx.destination}, ${days} days, ${ctx.groupSize} travelers) regarding *"${message}"*:`,
    "",
    `**Highlights around ${focusCity}:**`,
    ...suggestedPlaces.map(
      (p) => `- **${p.name}** (${p.category}, ${p.estimatedDuration}): ${p.description}`
    ),
    "",
    `You can preview these pins on the interactive map and click **Add to Route** on any spot you'd like to include.`,
  ].join("\n");

  return {
    reply,
    itinerary,
    suggestedPlaces,
    isFallback: true,
    notice,
  };
}

export async function runTravelAssistant(params: {
  message: string;
  tripContext: AiTripContext;
  previousInteractionId?: string;
}): Promise<AssistantGenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildFallbackAssistantResponse(
      params.message,
      params.tripContext,
      "GEMINI_API_KEY is not configured in .env.local — showing TripSplit curated offline suggestions. Add GEMINI_API_KEY for live Gemini AI responses."
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const client = new GoogleGenAI({ apiKey });
  const systemInstruction = buildSystemInstruction(params.tripContext);

  const interaction = await client.interactions.create({
    model,
    input: params.message,
    system_instruction: systemInstruction,
    previous_interaction_id: params.previousInteractionId,
    generation_config: {
      temperature: 0.5,
      max_output_tokens: 2048,
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: ASSISTANT_RESPONSE_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }

  let parsed: {
    reply?: string;
    itinerary?: AiItineraryDay[];
    suggestedPlaces?: Array<{
      name: string;
      category: "attraction" | "food" | "activity" | "stop";
      description: string;
      cityOrArea: string;
      estimatedDuration: string;
      recommendedDay?: number;
      latitude?: number;
      longitude?: number;
      notes?: string;
    }>;
  };

  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      reply: rawText,
      itinerary: [],
      suggestedPlaces: [],
      interactionId: interaction.id,
      isFallback: false,
    };
  }

  const suggestedPlaces = await enrichPlaceCoordinates(
    Array.isArray(parsed.suggestedPlaces) ? parsed.suggestedPlaces : []
  );

  return {
    reply: parsed.reply || "Here are my recommendations for your trip.",
    itinerary: Array.isArray(parsed.itinerary) ? parsed.itinerary : [],
    suggestedPlaces,
    interactionId: interaction.id,
    isFallback: false,
  };
}
