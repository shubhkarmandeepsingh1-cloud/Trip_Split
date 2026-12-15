"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Bot,
  CalendarDays,
  Compass,
  Loader2,
  MapPin,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  AiChatMessage,
  AiRecommendedPlace,
  AiTripContext,
  TripBundle,
} from "@/types/tripsplit";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function FormattedAssistantText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;

        // Render **bold** spans safely without dangerouslySetInnerHTML
        const renderInline = (content: string) => {
          const parts = content.split(/(\*\*[^*]+\*\*)/g);
          return parts.map((part, idx) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <strong key={idx} className="font-semibold text-foreground">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <span key={idx}>{part}</span>
            )
          );
        };

        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }

        if (trimmed.startsWith("### ") || trimmed.startsWith("## ")) {
          return (
            <p key={i} className="font-semibold text-foreground pt-1">
              {trimmed.replace(/^#{2,3}\s+/, "")}
            </p>
          );
        }

        return <p key={i}>{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}

export function AiTravelAssistant({
  bundle,
  isActiveMember,
  onNavigateToMap,
}: {
  bundle?: TripBundle | null;
  isActiveMember: boolean;
  onNavigateToMap?: () => void;
}) {
  const aiChatOpen = useTripSplitStore((s) => s.aiChatOpen);
  const setAiChatOpen = useTripSplitStore((s) => s.setAiChatOpen);
  const setAiSuggestedPlaces = useTripSplitStore(
    (s) => s.setAiSuggestedPlaces
  );
  const setPendingStopFromPlace = useTripSplitStore(
    (s) => s.setPendingStopFromPlace
  );
  const setActiveTab = useTripSplitStore((s) => s.setActiveTab);
  const pushToast = useTripSplitStore((s) => s.pushToast);

  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [previousInteractionId, setPreviousInteractionId] = useState<
    string | undefined
  >(undefined);
  const [showPrefs, setShowPrefs] = useState(false);
  const [pace, setPace] = useState<"relaxed" | "balanced" | "packed">(
    "balanced"
  );
  const [budgetTier, setBudgetTier] = useState<
    "budget" | "moderate" | "luxury"
  >("moderate");
  const [interestsText, setInterestsText] = useState(
    "Sightseeing, Local Food, Culture"
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending, aiChatOpen]);

  // Reset conversation thread when switching trips
  const activeTripId = bundle?.trip.id ?? "dashboard-general";
  useEffect(() => {
    setMessages([]);
    setPreviousInteractionId(undefined);
  }, [activeTripId]);

  // Build strict non-PII trip context (never sends member names, emails, or expense records)
  const tripContext: AiTripContext = useMemo(() => {
    if (!bundle) {
      const today = new Date().toISOString().slice(0, 10);
      const end = new Date(Date.now() + 3 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      return {
        tripId: "dashboard-explorer",
        tripName: "Group Expedition Explorer",
        origin: "New Delhi",
        destination: "Jaipur",
        startDate: today,
        endDate: end,
        baseCurrency: "INR",
        groupSize: 4,
        stops: [],
        preferences: {
          pace,
          budgetTier,
          interests: interestsText
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 6),
        },
      };
    }

    const orderedStops = [...bundle.stops].sort((a, b) => a.order - b.order);
    const activeCount = bundle.members.filter((m) => m.isActive).length;

    return {
      tripId: bundle.trip.id,
      tripName: bundle.trip.name,
      origin: bundle.trip.origin,
      destination: bundle.trip.destination,
      startDate: bundle.trip.startDate,
      endDate: bundle.trip.endDate,
      baseCurrency: bundle.trip.baseCurrency,
      groupSize: Math.max(1, activeCount || bundle.members.length),
      stops: orderedStops.map((s, idx) => {
        const next = orderedStops[idx + 1];
        const seg = next
          ? bundle.segments.find(
              (g) => g.fromStop === s.id && g.toStop === next.id
            )
          : undefined;
        return {
          name: s.name,
          arrivalDateTime: s.arrivalDateTime,
          departureDateTime: s.departureDateTime,
          stayDuration: s.stayDuration,
          notes: s.notes,
          transportToNext: seg?.transportMode,
        };
      }),
      preferences: {
        pace,
        budgetTier,
        interests: interestsText
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 6),
      },
    };
  }, [bundle, pace, budgetTier, interestsText]);

  const quickPrompts = useMemo(
    () => [
      `Generate a day-wise itinerary for ${tripContext.tripName}`,
      `Best attractions & local food in ${tripContext.destination}`,
      `Interesting stops between ${tripContext.origin} and ${tripContext.destination}`,
      `What should our estimated trip budget include in ${tripContext.baseCurrency}?`,
      `Group-friendly activities for ${tripContext.groupSize} travelers`,
    ],
    [tripContext]
  );

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsSending(true);

    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          tripContext,
          previousInteractionId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "AI assistant request failed.");
      }

      if (data.interactionId) {
        setPreviousInteractionId(data.interactionId);
      }

      const places: AiRecommendedPlace[] = Array.isArray(data.suggestedPlaces)
        ? data.suggestedPlaces
        : [];

      if (places.some((p) => p.latitude != null && p.longitude != null)) {
        setAiSuggestedPlaces(places);
      }

      const assistantMsg: AiChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.reply || "Here are my recommendations.",
        places,
        itinerary: Array.isArray(data.itinerary) ? data.itinerary : [],
        createdAt: new Date().toISOString(),
        isFallback: Boolean(data.isFallback),
        error: data.notice,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to connect to the AI Travel Assistant.";
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: message,
          createdAt: new Date().toISOString(),
          error: message,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handlePinOnMap = (places: AiRecommendedPlace[]) => {
    const mappable = places.filter(
      (p) => p.latitude != null && p.longitude != null
    );
    if (mappable.length === 0) {
      pushToast({
        title: "No map coordinates available for these suggestions",
        variant: "warning",
      });
      return;
    }
    setAiSuggestedPlaces(mappable);
    setActiveTab("overview");
    if (onNavigateToMap) {
      onNavigateToMap();
    }
    pushToast({
      title: `Pinned ${mappable.length} AI suggestion(s) on the map`,
      description: "Click any purple star pin on the map to inspect or add it.",
      variant: "success",
    });
  };

  return (
    <>
      {/* Floating AI Assistant Launcher Button */}
      <div className="fixed bottom-5 right-5 z-40 no-print">
        <Button
          type="button"
          onClick={() => setAiChatOpen(!aiChatOpen)}
          className="h-12 rounded-full px-4 shadow-xl shadow-primary/25 bg-gradient-to-r from-indigo-600 via-primary to-cyan-500 text-white hover:opacity-95 transition-all"
        >
          {aiChatOpen ? (
            <>
              <X className="h-4 w-4" />
              <span className="text-xs font-semibold">Close AI</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4 animate-pulse" />
              <span className="text-xs font-semibold">AI Travel Guide</span>
            </>
          )}
        </Button>
      </div>

      {/* Floating Modern Chatbot Window */}
      <AnimatePresence>
        {aiChatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-20 right-3 left-3 sm:left-auto sm:right-5 sm:w-[430px] z-50 no-print"
          >
            <div className="glass-elevated rounded-2xl border border-border/80 flex flex-col max-h-[78vh] overflow-hidden shadow-2xl">
              {/* Header */}
              <div className="border-b border-border/60 bg-card/90 px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-sm">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-sm font-semibold truncate">
                        TripSplit AI Assistant
                      </h3>
                      <Badge variant="secondary" className="text-[9px] px-1.5">
                        Gemini
                      </Badge>
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {tripContext.origin} → {tripContext.destination} ·{" "}
                      {tripContext.groupSize} travelers ·{" "}
                      {tripContext.stops.length} stops
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    title="Travel preferences"
                    onClick={() => setShowPrefs((p) => !p)}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </Button>
                  {messages.length > 0 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      title="Clear chat"
                      onClick={() => {
                        setMessages([]);
                        setPreviousInteractionId(undefined);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    onClick={() => setAiChatOpen(false)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Optional Preferences Bar */}
              {showPrefs && (
                <div className="border-b border-border/60 bg-muted/40 px-4 py-2.5 space-y-2 text-[11px]">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-muted-foreground block mb-1">
                        Pace
                      </span>
                      <div className="flex gap-1">
                        {(["relaxed", "balanced", "packed"] as const).map(
                          (p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setPace(p)}
                              className={`rounded-md px-2 py-0.5 capitalize border ${
                                pace === p
                                  ? "border-primary bg-primary/15 text-primary font-medium"
                                  : "border-border/60 text-muted-foreground"
                              }`}
                            >
                              {p}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                    <div>
                      <span className="text-muted-foreground block mb-1">
                        Budget Style
                      </span>
                      <div className="flex gap-1">
                        {(["budget", "moderate", "luxury"] as const).map(
                          (b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setBudgetTier(b)}
                              className={`rounded-md px-2 py-0.5 capitalize border ${
                                budgetTier === b
                                  ? "border-primary bg-primary/15 text-primary font-medium"
                                  : "border-border/60 text-muted-foreground"
                              }`}
                            >
                              {b}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">
                      Interests
                    </span>
                    <Input
                      value={interestsText}
                      onChange={(e) => setInterestsText(e.target.value)}
                      className="h-7 text-[11px]"
                      placeholder="Sightseeing, Food, Adventure..."
                    />
                  </div>
                </div>
              )}

              {/* Messages Feed */}
              <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[280px]"
              >
                {messages.length === 0 ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs space-y-1">
                      <p className="font-semibold text-foreground flex items-center gap-1.5">
                        <Compass className="h-3.5 w-3.5 text-primary" />
                        Context-Aware Trip Planning
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        I know your route ({tripContext.origin} →{" "}
                        {tripContext.destination}), {tripContext.stops.length}{" "}
                        stops, dates, and group size ({tripContext.groupSize}).
                        Private expenses & personal emails stay private.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Try asking:
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {quickPrompts.map((qp) => (
                          <button
                            key={qp}
                            type="button"
                            onClick={() => sendPrompt(qp)}
                            className="text-left rounded-xl border border-border/60 bg-background/60 hover:border-primary/40 hover:bg-primary/5 px-3 py-2 text-[11px] transition-colors"
                          >
                            {qp}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col gap-2 ${
                        msg.role === "user" ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground text-xs"
                            : "border border-border/70 bg-background/80 text-foreground"
                        }`}
                      >
                        {msg.role === "user" ? (
                          <p className="text-xs">{msg.content}</p>
                        ) : msg.error && !msg.isFallback ? (
                          <div className="flex items-start gap-2 text-xs text-destructive">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>{msg.error}</span>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {msg.isFallback && msg.error && (
                              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-500">
                                {msg.error}
                              </div>
                            )}

                            <FormattedAssistantText text={msg.content} />

                            {/* Structured Day-Wise Itinerary */}
                            {msg.itinerary && msg.itinerary.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <p className="text-[11px] font-semibold flex items-center gap-1 text-primary">
                                  <CalendarDays className="h-3.5 w-3.5" />
                                  Suggested Itinerary
                                </p>
                                {msg.itinerary.map((day) => (
                                  <div
                                    key={day.day}
                                    className="rounded-lg border border-border/60 bg-card/70 p-2 text-[11px] space-y-1"
                                  >
                                    <p className="font-semibold">
                                      Day {day.day}: {day.title}
                                    </p>
                                    <p className="text-muted-foreground">
                                      {day.summary}
                                    </p>
                                    {day.stops.length > 0 && (
                                      <p className="text-[10px] text-primary">
                                        Stops: {day.stops.join(" → ")}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Recommended Map Places */}
                            {msg.places && msg.places.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-[11px] font-semibold flex items-center gap-1 text-fuchsia-400">
                                    <MapPin className="h-3.5 w-3.5" />
                                    Recommended Places ({msg.places.length})
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => handlePinOnMap(msg.places!)}
                                    className="text-[10px] font-medium text-primary hover:underline"
                                  >
                                    Show all on Map
                                  </button>
                                </div>

                                <div className="space-y-1.5">
                                  {msg.places.map((place) => (
                                    <div
                                      key={place.id}
                                      className="rounded-xl border border-border/60 bg-card/80 p-2.5 text-[11px] space-y-1"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                          <p className="font-semibold truncate">
                                            {place.name}
                                          </p>
                                          <p className="text-[10px] text-muted-foreground">
                                            {place.cityOrArea} ·{" "}
                                            {place.estimatedDuration}
                                          </p>
                                        </div>
                                        <Badge
                                          variant="outline"
                                          className="text-[9px] capitalize shrink-0"
                                        >
                                          {place.category}
                                        </Badge>
                                      </div>
                                      <p className="text-muted-foreground leading-snug">
                                        {place.description}
                                      </p>
                                      {isActiveMember && (
                                        <div className="pt-1 flex justify-end">
                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            className="h-6 px-2 text-[10px]"
                                            onClick={() =>
                                              setPendingStopFromPlace(place)
                                            }
                                          >
                                            <Plus className="h-3 w-3" />
                                            Add to Trip Route
                                          </Button>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}

                {isSending && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    </div>
                    <span className="animate-pulse">
                      Planning with Gemini travel intelligence...
                    </span>
                  </div>
                )}
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendPrompt(input);
                }}
                className="border-t border-border/60 bg-card/90 p-3 flex items-center gap-2"
              >
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask for itineraries, stops, food, or budget..."
                  className="h-9 text-xs"
                  disabled={isSending}
                />
                <Button
                  type="submit"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  disabled={isSending || !input.trim()}
                >
                  {isSending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
