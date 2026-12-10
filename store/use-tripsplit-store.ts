"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AiRecommendedPlace,
  Expense,
  MemberRole,
  RouteSegment,
  SettlementStatus,
  TransportMode,
  Trip,
  TripBundle,
  TripStop,
  UserProfile,
} from "@/types/tripsplit";
import { buildDemoTripBundle, DEMO_CURRENT_USER } from "@/lib/demo-data";
import { computeStayDurationMinutes, generateClientJoinCode } from "@/lib/utils";
import { resolveCityCoordinates } from "@/lib/recommendations";

export type TripTab =
  | "overview"
  | "route"
  | "members"
  | "expenses"
  | "analytics"
  | "settlement";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "warning" | "error";
}

export type RealtimeStatus = "connected" | "syncing" | "local";

interface TripSplitUIState {
  activeTab: TripTab;
  setActiveTab: (tab: TripTab) => void;
  displayCurrency: string | null;
  setDisplayCurrency: (code: string | null) => void;
  realtimeStatus: RealtimeStatus;
  setRealtimeStatus: (status: RealtimeStatus) => void;
  lastSyncedAt: string | null;
  markSynced: () => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;

  // Map & AI Assistant transient UI state
  aiChatOpen: boolean;
  setAiChatOpen: (open: boolean) => void;
  aiSuggestedPlaces: AiRecommendedPlace[];
  setAiSuggestedPlaces: (places: AiRecommendedPlace[]) => void;
  showAiPinsOnMap: boolean;
  setShowAiPinsOnMap: (show: boolean) => void;
  pendingStopFromPlace: AiRecommendedPlace | null;
  setPendingStopFromPlace: (place: AiRecommendedPlace | null) => void;

  // Local Sandbox Store (active only when Supabase env vars are not configured)
  demoUser: UserProfile;
  demoBundles: TripBundle[];
  ensureDemoInitialized: () => void;
  updateDemoUser: (patch: Partial<UserProfile>) => void;
  seedDemoTripLocal: () => TripBundle;
  createTripLocal: (input: {
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    baseCurrency: string;
    status: Trip["status"];
  }) => TripBundle;
  updateTripLocal: (tripId: string, patch: Partial<Trip>) => void;
  deleteTripLocal: (tripId: string) => void;
  joinTripByCodeLocal: (joinCode: string) => TripBundle | null;
  addMemberLocal: (
    tripId: string,
    member: { name: string; email: string; role: MemberRole; joinedAt: string }
  ) => void;
  updateMemberStatusLocal: (
    tripId: string,
    memberId: string,
    patch: { isActive?: boolean; leftAt?: string | null; joinedAt?: string; role?: MemberRole }
  ) => void;
  syncStopsLocal: (tripId: string, stops: TripStop[]) => void;
  updateSegmentTransportLocal: (
    tripId: string,
    segmentId: string,
    mode: TransportMode
  ) => void;
  upsertExpenseLocal: (
    tripId: string,
    expense: Omit<Expense, "id" | "version"> & { id?: string }
  ) => void;
  deleteExpenseLocal: (tripId: string, expenseId: string) => void;
  toggleSettlementLocal: (
    tripId: string,
    fromUserId: string,
    toUserId: string,
    amount: number,
    status: SettlementStatus
  ) => void;
}

function rebuildSegments(
  tripId: string,
  orderedStops: TripStop[],
  existingSegments: RouteSegment[]
): RouteSegment[] {
  const modeByPair = new Map(
    existingSegments.map((s) => [`${s.fromStop}:${s.toStop}`, s.transportMode])
  );
  const nextSegments: RouteSegment[] = [];
  for (let i = 0; i < orderedStops.length - 1; i += 1) {
    const fromStop = orderedStops[i].id;
    const toStop = orderedStops[i + 1].id;
    nextSegments.push({
      id: `${tripId}-seg-${fromStop}-${toStop}`,
      tripId,
      fromStop,
      toStop,
      transportMode: modeByPair.get(`${fromStop}:${toStop}`) ?? "CAR",
      version: 1,
    });
  }
  return nextSegments;
}

export const useTripSplitStore = create<TripSplitUIState>()(
  persist(
    (set, get) => ({
      activeTab: "overview",
      setActiveTab: (activeTab) => set({ activeTab }),
      displayCurrency: null,
      setDisplayCurrency: (displayCurrency) => set({ displayCurrency }),
      realtimeStatus: "local",
      setRealtimeStatus: (realtimeStatus) => set({ realtimeStatus }),
      lastSyncedAt: null,
      markSynced: () => set({ lastSyncedAt: new Date().toISOString() }),
      toasts: [],
      pushToast: (toast) => {
        const id = crypto.randomUUID();
        set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
        setTimeout(() => {
          get().dismissToast(id);
        }, 4200);
      },
      dismissToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),

      aiChatOpen: false,
      setAiChatOpen: (aiChatOpen) => set({ aiChatOpen }),
      aiSuggestedPlaces: [],
      setAiSuggestedPlaces: (aiSuggestedPlaces) =>
        set({ aiSuggestedPlaces, showAiPinsOnMap: true }),
      showAiPinsOnMap: true,
      setShowAiPinsOnMap: (showAiPinsOnMap) => set({ showAiPinsOnMap }),
      pendingStopFromPlace: null,
      setPendingStopFromPlace: (pendingStopFromPlace) =>
        set({ pendingStopFromPlace }),

      demoUser: DEMO_CURRENT_USER,
      demoBundles: [],

      ensureDemoInitialized: () => {
        const { demoBundles, demoUser } = get();
        if (demoBundles.length === 0) {
          set({ demoBundles: [buildDemoTripBundle(demoUser)] });
        }
      },

      updateDemoUser: (patch) =>
        set((state) => {
          const updatedUser = { ...state.demoUser, ...patch };
          return {
            demoUser: updatedUser,
            demoBundles: state.demoBundles.map((b) => ({
              ...b,
              members: b.members.map((m) =>
                m.userId === updatedUser.id ? { ...m, profile: updatedUser } : m
              ),
            })),
          };
        }),

      seedDemoTripLocal: () => {
        const bundle = buildDemoTripBundle(
          get().demoUser,
          `Rajasthan Heritage #${get().demoBundles.length + 1}`
        );
        set((state) => ({
          demoBundles: [bundle, ...state.demoBundles],
        }));
        return bundle;
      },

      createTripLocal: (input) => {
        const user = get().demoUser;
        const tripId = `demo-trip-${crypto.randomUUID().slice(0, 8)}`;
        const stop1 = `${tripId}-s1`;
        const stop2 = `${tripId}-s2`;
        const joinedAt =
          new Date(input.startDate).getTime() < Date.now()
            ? new Date(input.startDate).toISOString()
            : new Date().toISOString();

        const startArr = `${input.startDate}T09:00:00.000Z`;
        const startDep = `${input.startDate}T11:00:00.000Z`;
        const endArr = `${input.endDate}T12:00:00.000Z`;
        const endDep = `${input.endDate}T18:00:00.000Z`;
        const originCoords = resolveCityCoordinates(input.origin);
        const destCoords = resolveCityCoordinates(input.destination);

        const bundle: TripBundle = {
          trip: {
            id: tripId,
            name: input.name,
            origin: input.origin,
            destination: input.destination,
            startDate: input.startDate,
            endDate: input.endDate,
            baseCurrency: input.baseCurrency,
            joinCode: generateClientJoinCode(),
            status: input.status,
            isArchived: false,
            adminId: user.id,
            version: 1,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
          members: [
            {
              id: `${tripId}-m0`,
              tripId,
              userId: user.id,
              role: "ADMIN",
              joinedAt,
              leftAt: null,
              isActive: true,
              profile: user,
            },
          ],
          stops: [
            {
              id: stop1,
              tripId,
              order: 0,
              name: input.origin,
              arrivalDateTime: startArr,
              departureDateTime: startDep,
              stayDuration: computeStayDurationMinutes(startArr, startDep),
              notes: "Departure stop",
              latitude: originCoords?.[0] ?? null,
              longitude: originCoords?.[1] ?? null,
              version: 1,
            },
            {
              id: stop2,
              tripId,
              order: 1,
              name: input.destination,
              arrivalDateTime: endArr,
              departureDateTime: endDep,
              stayDuration: computeStayDurationMinutes(endArr, endDep),
              notes: "Primary destination",
              latitude: destCoords?.[0] ?? null,
              longitude: destCoords?.[1] ?? null,
              version: 1,
            },
          ],
          segments: [
            {
              id: `${tripId}-seg-1`,
              tripId,
              fromStop: stop1,
              toStop: stop2,
              transportMode: "CAR",
              version: 1,
            },
          ],
          expenses: [],
          settlements: [],
        };

        set((state) => ({ demoBundles: [bundle, ...state.demoBundles] }));
        return bundle;
      },

      updateTripLocal: (tripId, patch) =>
        set((state) => ({
          demoBundles: state.demoBundles.map((b) =>
            b.trip.id === tripId
              ? {
                  ...b,
                  trip: {
                    ...b.trip,
                    ...patch,
                    version: b.trip.version + 1,
                    updatedAt: new Date().toISOString(),
                  },
                }
              : b
          ),
        })),

      deleteTripLocal: (tripId) =>
        set((state) => ({
          demoBundles: state.demoBundles.filter((b) => b.trip.id !== tripId),
        })),

      joinTripByCodeLocal: (joinCode) => {
        const normalized = joinCode.trim().toUpperCase();
        const found = get().demoBundles.find(
          (b) => b.trip.joinCode.toUpperCase() === normalized && !b.trip.isArchived
        );
        if (!found) return null;
        const user = get().demoUser;
        const already = found.members.find((m) => m.userId === user.id);
        if (!already) {
          set((state) => ({
            demoBundles: state.demoBundles.map((b) =>
              b.trip.id === found.trip.id
                ? {
                    ...b,
                    members: [
                      ...b.members,
                      {
                        id: `${b.trip.id}-m-${crypto.randomUUID().slice(0, 6)}`,
                        tripId: b.trip.id,
                        userId: user.id,
                        role: "MEMBER",
                        joinedAt: new Date().toISOString(),
                        leftAt: null,
                        isActive: true,
                        profile: user,
                      },
                    ],
                  }
                : b
            ),
          }));
        } else if (!already.isActive) {
          get().updateMemberStatusLocal(found.trip.id, already.id, {
            isActive: true,
            leftAt: null,
          });
        }
        return get().demoBundles.find((b) => b.trip.id === found.trip.id) ?? found;
      },

      addMemberLocal: (tripId, member) =>
        set((state) => {
          const userId = `demo-guest-${crypto.randomUUID().slice(0, 8)}`;
          return {
            demoBundles: state.demoBundles.map((b) =>
              b.trip.id === tripId
                ? {
                    ...b,
                    members: [
                      ...b.members,
                      {
                        id: `${tripId}-m-${crypto.randomUUID().slice(0, 6)}`,
                        tripId,
                        userId,
                        role: member.role,
                        joinedAt: member.joinedAt,
                        leftAt: null,
                        isActive: true,
                        profile: {
                          id: userId,
                          name: member.name,
                          email: member.email,
                          avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
                            member.name
                          )}`,
                          currencyPreference: b.trip.baseCurrency,
                          isDemo: true,
                        },
                      },
                    ],
                  }
                : b
            ),
          };
        }),

      updateMemberStatusLocal: (tripId, memberId, patch) =>
        set((state) => ({
          demoBundles: state.demoBundles.map((b) =>
            b.trip.id === tripId
              ? {
                  ...b,
                  members: b.members.map((m) =>
                    m.id === memberId ? { ...m, ...patch } : m
                  ),
                }
              : b
          ),
        })),

      syncStopsLocal: (tripId, stops) =>
        set((state) => ({
          demoBundles: state.demoBundles.map((b) => {
            if (b.trip.id !== tripId) return b;
            const ordered = stops.map((s, idx) => {
              const coords = resolveCityCoordinates(s.name);
              return {
                ...s,
                order: idx,
                stayDuration: computeStayDurationMinutes(
                  s.arrivalDateTime,
                  s.departureDateTime
                ),
                latitude: s.latitude ?? coords?.[0] ?? null,
                longitude: s.longitude ?? coords?.[1] ?? null,
              };
            });
            return {
              ...b,
              stops: ordered,
              segments: rebuildSegments(tripId, ordered, b.segments),
            };
          }),
        })),

      updateSegmentTransportLocal: (tripId, segmentId, transportMode) =>
        set((state) => ({
          demoBundles: state.demoBundles.map((b) =>
            b.trip.id === tripId
              ? {
                  ...b,
                  segments: b.segments.map((seg) =>
                    seg.id === segmentId
                      ? { ...seg, transportMode, version: seg.version + 1 }
                      : seg
                  ),
                }
              : b
          ),
        })),

      upsertExpenseLocal: (tripId, expense) =>
        set((state) => ({
          demoBundles: state.demoBundles.map((b) => {
            if (b.trip.id !== tripId) return b;
            const id = expense.id ?? `${tripId}-exp-${crypto.randomUUID().slice(0, 8)}`;
            const existing = b.expenses.find((e) => e.id === id);
            const nextExpense: Expense = {
              ...expense,
              id,
              version: existing ? existing.version + 1 : 1,
              participants: expense.participants.map((p) => ({
                ...p,
                expenseId: id,
              })),
            };
            const nextList = existing
              ? b.expenses.map((e) => (e.id === id ? nextExpense : e))
              : [nextExpense, ...b.expenses];
            return { ...b, expenses: nextList };
          }),
        })),

      deleteExpenseLocal: (tripId, expenseId) =>
        set((state) => ({
          demoBundles: state.demoBundles.map((b) =>
            b.trip.id === tripId
              ? {
                  ...b,
                  expenses: b.expenses.filter((e) => e.id !== expenseId),
                }
              : b
          ),
        })),

      toggleSettlementLocal: (tripId, fromUserId, toUserId, amount, status) =>
        set((state) => ({
          demoBundles: state.demoBundles.map((b) => {
            if (b.trip.id !== tripId) return b;
            const existing = b.settlements.find(
              (s) => s.fromUserId === fromUserId && s.toUserId === toUserId
            );
            const record = {
              id: existing?.id ?? `${tripId}-settle-${fromUserId}-${toUserId}`,
              tripId,
              fromUserId,
              toUserId,
              amount,
              status,
              completedAt: status === "COMPLETED" ? new Date().toISOString() : null,
              completedBy: status === "COMPLETED" ? get().demoUser.id : null,
            };
            const nextSettlements = existing
              ? b.settlements.map((s) => (s.id === existing.id ? record : s))
              : [...b.settlements, record];
            return { ...b, settlements: nextSettlements };
          }),
        })),
    }),
    {
      name: "tripsplit-store-v1",
      partialize: (state) => ({
        demoUser: state.demoUser,
        demoBundles: state.demoBundles,
      }),
    }
  )
);
