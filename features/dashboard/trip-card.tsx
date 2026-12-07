"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Copy,
  Edit3,
  Link2,
  MapPin,
  MoreHorizontal,
  Trash2,
  Users,
} from "lucide-react";
import type { TripBundle } from "@/types/tripsplit";
import { formatCurrency } from "@/lib/currency";
import { formatDateShort, getInitials } from "@/lib/utils";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function TripCard({
  bundle,
  currentUserId,
  onEdit,
  onToggleArchive,
  onToggleComplete,
  onDelete,
}: {
  bundle: TripBundle;
  currentUserId?: string;
  onEdit: () => void;
  onToggleArchive: () => void;
  onToggleComplete: () => void;
  onDelete: () => void;
}) {
  const pushToast = useTripSplitStore((s) => s.pushToast);
  const { trip, members, stops, expenses } = bundle;

  const totalSpend = expenses.reduce((sum, e) => sum + e.amount, 0);
  const isAdmin =
    trip.adminId === currentUserId ||
    members.some((m) => m.userId === currentUserId && m.role === "ADMIN");

  const copyJoinCode = () => {
    navigator.clipboard.writeText(trip.joinCode);
    pushToast({
      title: `Copied code ${trip.joinCode}`,
      variant: "success",
    });
  };

  const copyInviteLink = () => {
    const url = `${window.location.origin}/dashboard?join=${trip.joinCode}`;
    navigator.clipboard.writeText(url);
    pushToast({
      title: "Invite link copied",
      description: "Share with friends to join directly.",
      variant: "success",
    });
  };

  const statusBadge =
    trip.status === "completed" ? (
      <Badge variant="success">Completed</Badge>
    ) : trip.status === "draft" ? (
      <Badge variant="secondary">Draft</Badge>
    ) : (
      <Badge variant="default">Active</Badge>
    );

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <Card className="glass hover:border-primary/40 transition-all group">
        <CardContent className="p-5 flex flex-col justify-between gap-4 h-full">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {statusBadge}
                {trip.isArchived && <Badge variant="warning">Archived</Badge>}
                <button
                  type="button"
                  onClick={copyJoinCode}
                  className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                  title="Copy join code"
                >
                  {trip.joinCode}
                  <Copy className="h-2.5 w-2.5" />
                </button>
              </div>

              {isAdmin && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={onEdit}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Trip
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={copyInviteLink}>
                      <Link2 className="h-3.5 w-3.5" />
                      Copy Invite Link
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={onToggleComplete}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {trip.status === "completed"
                        ? "Reopen Trip"
                        : "Complete Trip"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={onToggleArchive}>
                      {trip.isArchived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Unarchive Trip
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive Trip
                        </>
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={onDelete}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Trip
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <Link href={`/trip/${trip.id}`} className="block mt-3">
              <h3 className="text-base font-semibold tracking-tight group-hover:text-primary transition-colors">
                {trip.name}
              </h3>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 text-primary/80 shrink-0" />
                <span className="truncate">
                  {trip.origin} → {trip.destination}
                </span>
              </p>
            </Link>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {formatDateShort(trip.startDate)} – {formatDateShort(trip.endDate)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3" />
                {members.length} members · {stops.length} stops
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex -space-x-2">
                {members.slice(0, 4).map((m) => (
                  <Avatar key={m.id} className="h-7 w-7 ring-2 ring-card">
                    <AvatarImage src={m.profile.avatar} alt={m.profile.name} />
                    <AvatarFallback>{getInitials(m.profile.name)}</AvatarFallback>
                  </Avatar>
                ))}
                {members.length > 4 && (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-[10px] font-medium ring-2 ring-card">
                    +{members.length - 4}
                  </span>
                )}
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground">Total Spend</p>
                <p className="text-xs font-mono font-semibold">
                  {formatCurrency(totalSpend, trip.baseCurrency)}
                </p>
              </div>
            </div>

            <Button asChild size="sm" variant="secondary">
              <Link href={`/trip/${trip.id}`}>
                Open
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
