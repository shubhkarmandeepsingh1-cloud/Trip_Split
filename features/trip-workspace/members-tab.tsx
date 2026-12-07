"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Link2,
  RotateCcw,
  Shield,
  UserMinus,
  UserPlus,
} from "lucide-react";
import type { MemberRole, Trip, TripMember } from "@/types/tripsplit";
import { useTripMutations } from "@/hooks/use-trips";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import {
  formatDateTime,
  getInitials,
  toLocalDateTimeInputValue,
} from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function MembersTab({
  trip,
  members,
  currentUserId,
  isAdmin,
}: {
  trip: Trip;
  members: TripMember[];
  currentUserId?: string;
  isAdmin: boolean;
}) {
  const pushToast = useTripSplitStore((s) => s.pushToast);
  const { updateMemberStatus, addCompanionMember } = useTripMutations(trip.id);

  const [copiedCode, setCopiedCode] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestRole, setGuestRole] = useState<MemberRole>("MEMBER");
  const [guestJoinedAt, setGuestJoinedAt] = useState(
    toLocalDateTimeInputValue(new Date().toISOString())
  );

  const [editingMember, setEditingMember] = useState<TripMember | null>(null);
  const [editJoinedAt, setEditJoinedAt] = useState("");

  const copyCode = () => {
    navigator.clipboard.writeText(trip.joinCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
    pushToast({ title: `Join code ${trip.joinCode} copied`, variant: "success" });
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/dashboard?join=${trip.joinCode}`;
    navigator.clipboard.writeText(url);
    pushToast({ title: "Invite link copied to clipboard", variant: "success" });
  };

  const handleAddGuest = async () => {
    if (!guestName.trim() || !guestEmail.trim()) return;
    await addCompanionMember.mutateAsync({
      name: guestName.trim(),
      email: guestEmail.trim(),
      role: guestRole,
      joinedAt: new Date(guestJoinedAt).toISOString(),
    });
    setGuestName("");
    setGuestEmail("");
    setAddOpen(false);
  };

  const handleSaveJoinDate = async () => {
    if (!editingMember || !editJoinedAt) return;
    await updateMemberStatus.mutateAsync({
      memberId: editingMember.id,
      patch: { joinedAt: new Date(editJoinedAt).toISOString() },
    });
    setEditingMember(null);
  };

  return (
    <div className="space-y-6">
      {/* Shareable Invite Banner */}
      <Card className="glass-elevated">
        <CardContent className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold">
              Invite Travelers & Handle Late Joiners Automatically
            </h3>
            <p className="mt-1 text-xs text-muted-foreground max-w-2xl">
              Anyone joining via code <span className="font-mono font-semibold text-foreground">{trip.joinCode}</span> gets their exact <code className="font-mono">joinedAt</code> timestamp stored. Prior expenses exclude late joiners automatically unless overridden by an Admin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={copyCode}>
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Code: {trip.joinCode}
            </Button>
            <Button variant="outline" size="sm" onClick={copyInviteLink}>
              <Link2 className="h-3.5 w-3.5" />
              Copy Invite Link
            </Button>
            {isAdmin && (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <UserPlus className="h-3.5 w-3.5" />
                Add Traveler
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Members Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {members.map((m) => {
          const canLeaveOrReactivate = isAdmin || m.userId === currentUserId;
          return (
            <Card key={m.id} className="glass">
              <CardHeader className="p-4 pb-2 flex flex-row items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={m.profile.avatar} alt={m.profile.name} />
                    <AvatarFallback>{getInitials(m.profile.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-sm truncate">
                        {m.profile.name}
                      </CardTitle>
                      {m.userId === currentUserId && (
                        <Badge variant="outline" className="text-[10px]">
                          You
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="truncate">
                      {m.profile.email}
                    </CardDescription>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge variant={m.role === "ADMIN" ? "default" : "secondary"}>
                    {m.role === "ADMIN" && <Shield className="h-2.5 w-2.5" />}
                    {m.role}
                  </Badge>
                  <Badge variant={m.isActive ? "success" : "warning"}>
                    {m.isActive ? "Active" : "Exited"}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="p-4 pt-2 space-y-3">
                <div className="rounded-lg border border-border/60 bg-background/50 p-2.5 text-[11px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      Joined:
                    </span>
                    <span className="font-medium">
                      {formatDateTime(m.joinedAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Left At:</span>
                    <span className="font-medium">
                      {m.leftAt ? formatDateTime(m.leftAt) : "Still on trip"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setEditingMember(m);
                        setEditJoinedAt(toLocalDateTimeInputValue(m.joinedAt));
                      }}
                    >
                      Adjust Join Time
                    </Button>
                  )}

                  {canLeaveOrReactivate && (
                    <div className="ml-auto flex items-center gap-2">
                      {m.isActive ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={updateMemberStatus.isPending}
                          onClick={() =>
                            updateMemberStatus.mutate({
                              memberId: m.id,
                              patch: {
                                isActive: false,
                                leftAt: new Date().toISOString(),
                              },
                            })
                          }
                        >
                          <UserMinus className="h-3 w-3" />
                          Leave Trip
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="default"
                          className="h-7 text-xs"
                          disabled={updateMemberStatus.isPending}
                          onClick={() =>
                            updateMemberStatus.mutate({
                              memberId: m.id,
                              patch: {
                                isActive: true,
                                leftAt: null,
                              },
                            })
                          }
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reactivate Member
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Add Traveler Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Traveler to Trip</DialogTitle>
            <DialogDescription>
              Add a registered user by email or create a companion profile with a custom join timestamp (great for late joiners).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="guest-name">Name</Label>
              <Input
                id="guest-name"
                placeholder="Kabir Singh"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="guest-email">Email</Label>
              <Input
                id="guest-email"
                type="email"
                placeholder="kabir@example.com"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select
                  value={guestRole}
                  onValueChange={(v) => setGuestRole(v as MemberRole)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MEMBER">MEMBER</SelectItem>
                    <SelectItem value="ADMIN">ADMIN</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="guest-joined">Joined At</Label>
                <Input
                  id="guest-joined"
                  type="datetime-local"
                  value={guestJoinedAt}
                  onChange={(e) => setGuestJoinedAt(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddGuest}
              disabled={addCompanionMember.isPending}
            >
              Add Traveler
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Join Date Dialog */}
      <Dialog
        open={Boolean(editingMember)}
        onOpenChange={(open) => !open && setEditingMember(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Adjust Join Timestamp</DialogTitle>
            <DialogDescription>
              Controls automatic Late Joiner eligibility for{" "}
              {editingMember?.profile.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="edit-joined-at">Joined Date & Time</Label>
            <Input
              id="edit-joined-at"
              type="datetime-local"
              value={editJoinedAt}
              onChange={(e) => setEditJoinedAt(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingMember(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveJoinDate}>Save Timestamp</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
