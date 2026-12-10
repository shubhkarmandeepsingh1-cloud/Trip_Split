"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { LiveMemberLocation, UserProfile } from "@/types/tripsplit";

export type GpsPermissionState =
  | "prompt"
  | "granted"
  | "denied"
  | "unsupported";

export function useLiveLocation({
  tripId,
  currentUser,
}: {
  tripId: string;
  currentUser?: UserProfile | null;
}) {
  const [permission, setPermission] = useState<GpsPermissionState>(() =>
    typeof navigator !== "undefined" && "geolocation" in navigator
      ? "prompt"
      : "unsupported"
  );
  const [myLocation, setMyLocation] = useState<{
    latitude: number;
    longitude: number;
    accuracy?: number;
    updatedAt: string;
  } | null>(null);
  const [sharedLocations, setSharedLocations] = useState<LiveMemberLocation[]>(
    []
  );
  const [isLocating, setIsLocating] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const isSharingRef = useRef(false);

  // Query browser permission state without triggering any GPS prompt
  useEffect(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setPermission("unsupported");
      return;
    }
    if ("permissions" in navigator && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((status) => {
          setPermission(status.state as GpsPermissionState);
          status.onchange = () => {
            setPermission(status.state as GpsPermissionState);
          };
        })
        .catch(() => {
          // Permissions API unavailable; keep "prompt"
        });
    }
  }, []);

  // Subscribe to Supabase Realtime Presence channel for live trip member locations
  useEffect(() => {
    if (!tripId || !isSupabaseConfigured()) {
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase.channel(`tripsplit-live-gps-${tripId}`, {
      config: {
        presence: {
          key: currentUser?.id ?? `anon-${Math.random().toString(36).slice(2)}`,
        },
      },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<LiveMemberLocation>();
        const list: LiveMemberLocation[] = [];
        Object.values(state).forEach((entries) => {
          const latest = entries[entries.length - 1];
          if (
            latest &&
            typeof latest.latitude === "number" &&
            typeof latest.longitude === "number"
          ) {
            list.push(latest);
          }
        });
        setSharedLocations(list);
      })
      .subscribe();

    channelRef.current = channel;

    return () => {
      channel.untrack().catch(() => undefined);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [tripId, currentUser?.id]);

  const mapGeoError = (err: GeolocationPositionError): string => {
    if (err.code === err.PERMISSION_DENIED) {
      setPermission("denied");
      return "Location permission was denied. Enable GPS access in your browser site settings to use this feature.";
    }
    if (err.code === err.POSITION_UNAVAILABLE) {
      return "Your device could not determine its current GPS position.";
    }
    if (err.code === err.TIMEOUT) {
      return "GPS request timed out. Please try again in an open area or check device location settings.";
    }
    return "Unable to access GPS location.";
  };

  const broadcastPresence = useCallback(
    async (coords: {
      latitude: number;
      longitude: number;
      accuracy?: number;
      updatedAt: string;
    }) => {
      if (!currentUser) return;
      const entry: LiveMemberLocation = {
        userId: currentUser.id,
        name: currentUser.name,
        avatar: currentUser.avatar,
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        updatedAt: coords.updatedAt,
      };

      if (isSupabaseConfigured() && channelRef.current) {
        await channelRef.current.track(entry);
      } else {
        setSharedLocations((prev) => {
          const others = prev.filter((item) => item.userId !== entry.userId);
          return [...others, entry];
        });
      }
    },
    [currentUser]
  );

  const locateMe = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setPermission("unsupported");
      setLocationError("Geolocation is not supported by your browser.");
      return;
    }

    setLocationError(null);
    setIsLocating(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        setPermission("granted");
        const next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          updatedAt: new Date().toISOString(),
        };
        setMyLocation(next);
        if (isSharingRef.current) {
          broadcastPresence(next);
        }
      },
      (err) => {
        setIsLocating(false);
        setLocationError(mapGeoError(err));
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000,
      }
    );
  }, [broadcastPresence]);

  const stopSharing = useCallback(() => {
    isSharingRef.current = false;
    setIsSharing(false);
    if (
      watchIdRef.current !== null &&
      typeof navigator !== "undefined" &&
      "geolocation" in navigator
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    if (isSupabaseConfigured() && channelRef.current) {
      channelRef.current.untrack().catch(() => undefined);
    } else if (currentUser) {
      setSharedLocations((prev) =>
        prev.filter((item) => item.userId !== currentUser.id)
      );
    }
  }, [currentUser]);

  const startSharingWithConsent = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setPermission("unsupported");
      setLocationError("Geolocation is not supported by your browser.");
      return;
    }

    setLocationError(null);
    setIsLocating(true);
    isSharingRef.current = true;
    setIsSharing(true);

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setIsLocating(false);
        setPermission("granted");
        const next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          updatedAt: new Date().toISOString(),
        };
        setMyLocation(next);
        if (isSharingRef.current) {
          broadcastPresence(next);
        }
      },
      (err) => {
        setIsLocating(false);
        setLocationError(mapGeoError(err));
        stopSharing();
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      }
    );
  }, [broadcastPresence, stopSharing]);

  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !== null &&
        typeof navigator !== "undefined" &&
        "geolocation" in navigator
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  return {
    permission,
    myLocation,
    sharedLocations,
    isLocating,
    isSharing,
    locationError,
    locateMe,
    startSharingWithConsent,
    stopSharing,
    clearLocationError: () => setLocationError(null),
  };
}
