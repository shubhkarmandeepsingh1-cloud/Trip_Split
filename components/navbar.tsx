"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Compass,
  LogOut,
  Radio,
  Settings2,
  User as UserIcon,
} from "lucide-react";
import { useCurrentUser, tripKeys } from "@/hooks/use-trips";
import { logoutAction, updateProfileAction } from "@/actions/auth";
import { uploadAvatarClient } from "@/features/trips/api";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { getInitials } from "@/lib/utils";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function Navbar({ showRealtime = false }: { showRealtime?: boolean }) {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const realtimeStatus = useTripSplitStore((s) => s.realtimeStatus);
  const updateDemoUser = useTripSplitStore((s) => s.updateDemoUser);
  const pushToast = useTripSplitStore((s) => s.pushToast);

  const [profileOpen, setProfileOpen] = useState(false);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const openProfile = () => {
    setName(user?.name ?? "");
    setCurrency(user?.currencyPreference ?? "INR");
    setAvatarUrl(user?.avatar ?? "");
    setProfileOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    try {
      const uploaded = await uploadAvatarClient(user.id, file);
      setAvatarUrl(uploaded);
      pushToast({ title: "Avatar uploaded", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Could not upload image",
        variant: "error",
      });
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSaving(true);
    try {
      if (!isSupabaseConfigured()) {
        updateDemoUser({
          name: name || user.name,
          currencyPreference: currency,
          avatar: avatarUrl || user.avatar,
        });
      } else {
        const res = await updateProfileAction({
          name: name || user.name,
          currencyPreference: currency,
          avatar: avatarUrl || undefined,
        });
        if (!res.ok) throw new Error(res.error);
      }
      await queryClient.invalidateQueries({ queryKey: tripKeys.user });
      await queryClient.invalidateQueries({ queryKey: tripKeys.all });
      pushToast({ title: "Profile updated", variant: "success" });
      setProfileOpen(false);
    } catch (err) {
      pushToast({
        title: "Could not save profile",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur-xl no-print">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="flex items-center gap-2 font-bold tracking-tight text-sm sm:text-base"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                <Compass className="h-4 w-4" />
              </span>
              <span>TripSplit</span>
            </Link>

            {showRealtime && (
              <Badge
                variant={
                  realtimeStatus === "connected"
                    ? "success"
                    : realtimeStatus === "syncing"
                    ? "warning"
                    : "secondary"
                }
                className="hidden sm:inline-flex"
              >
                <Radio className="h-3 w-3 animate-pulse" />
                {realtimeStatus === "connected"
                  ? "Realtime Live"
                  : realtimeStatus === "syncing"
                  ? "Syncing..."
                  : "Local Sandbox"}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-2 rounded-full border border-border/70 bg-card/60 py-1 pl-1 pr-2.5 text-xs font-medium hover:bg-accent transition-colors"
                  >
                    <Avatar className="h-6 w-6">
                      <AvatarImage src={user.avatar} alt={user.name} />
                      <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                    </Avatar>
                    <span className="hidden sm:inline max-w-[120px] truncate">
                      {user.name}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <div className="px-2.5 py-1.5">
                    <p className="text-xs font-semibold truncate">{user.name}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {user.email}
                    </p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={openProfile}>
                    <Settings2 className="h-3.5 w-3.5" />
                    Profile & Currency
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/dashboard">
                      <UserIcon className="h-3.5 w-3.5" />
                      Dashboard
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => logoutAction()}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild size="sm">
                <Link href="/auth/login">Sign In</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Traveler Profile</DialogTitle>
            <DialogDescription>
              Update your display name, avatar, and default currency preference.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex items-center gap-4">
              <Avatar className="h-14 w-14">
                <AvatarImage src={avatarUrl || user?.avatar} alt={name} />
                <AvatarFallback>{getInitials(name || "TS")}</AvatarFallback>
              </Avatar>
              <div>
                <Label
                  htmlFor="avatar-upload"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Upload Avatar
                </Label>
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="sr-only"
                />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Stored securely in Supabase Storage
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-name">Display Name</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Preferred Currency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.symbol} {c.code} — {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setProfileOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveProfile} disabled={saving}>
              {saving ? "Saving..." : "Save Profile"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
