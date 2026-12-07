"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  GitBranch,
  Layers,
  MapPin,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const FEATURES = [
  {
    icon: MapPin,
    title: "Multi-Stop Route Planner",
    desc: "Insert, reorder, and annotate stops while auto-generating route segments with Car, Cab, Train, Flight, Bus, Bike, or Walk modes.",
  },
  {
    icon: Users,
    title: "Late Joiners & Early Exits",
    desc: "Automatic timestamp eligibility (`joinedAt <= expenseDate <= leftAt`) keeps mid-trip joiners and early departures completely fair.",
  },
  {
    icon: Wallet,
    title: "Deterministic Min Cash Flow",
    desc: "Integer-cent debt simplification produces the exact minimum number of settlements with zero AI guesswork.",
  },
  {
    icon: Radio,
    title: "Supabase Realtime Sync",
    desc: "Stops, transport modes, members, and split expenses broadcast instantaneously to every collaborator with optimistic conflict protection.",
  },
  {
    icon: BarChart3,
    title: "End-of-Trip Analytics",
    desc: "Interactive Recharts breakdowns across category share, daily spend velocity, and Paid vs Consumed per traveler.",
  },
  {
    icon: Sparkles,
    title: "Curated Stop Intelligence",
    desc: "Instant attractions, local food picks, interactive route map, currency conversion, and downloadable PDF settlement reports.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground grid-bg relative overflow-hidden">
      {/* Ambient Radial Highlights */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[820px] -translate-x-1/2 rounded-full bg-primary/15 blur-[130px]" />

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border/50 bg-background/75 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2 font-bold tracking-tight">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Compass className="h-4 w-4" />
            </span>
            <span>TripSplit</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link href="/auth/login">Log in</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/auth/signup">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 pt-16 pb-24">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mx-auto max-w-3xl text-center"
        >
          <Badge variant="default" className="mb-4 px-3 py-1 text-xs">
            <Layers className="h-3.5 w-3.5" />
            Built for Multi-Stop Group Expeditions
          </Badge>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.08]">
            Plan every stop.{" "}
            <span className="bg-gradient-to-r from-primary via-cyan-400 to-emerald-400 bg-clip-text text-transparent">
              Settle every rupee cleanly.
            </span>
          </h1>
          <p className="mt-5 text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            TripSplit unites collaborative multi-stop route planning, real-time expense tracking, automatic late-joiner & early-exit filtering, and deterministic Min Cash Flow debt simplification in one precision workspace.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" className="shadow-lg shadow-primary/20">
              <Link href="/dashboard">
                Launch Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/auth/signup">Create Free Account</Link>
            </Button>
          </div>
        </motion.div>

        {/* Live Architecture Preview Strip */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.1 }}
          className="mt-14 grid gap-4 lg:grid-cols-3"
        >
          <Card className="glass-elevated">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-3">
                <span className="font-mono uppercase tracking-wider">Route Segments</span>
                <Badge variant="success">Live Sync</Badge>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/50 px-3 py-2">
                  <span className="font-medium">New Delhi → Agra</span>
                  <Badge variant="secondary">TRAIN</Badge>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/50 px-3 py-2">
                  <span className="font-medium">Agra → Jaipur</span>
                  <Badge variant="secondary">CAB</Badge>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/50 px-3 py-2">
                  <span className="font-medium">Jaipur → Udaipur</span>
                  <Badge variant="secondary">CAR</Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-elevated">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-3">
                <span className="font-mono uppercase tracking-wider">Late Joiner Window</span>
                <Badge variant="default">Automatic</Badge>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="rounded-lg border border-border/60 bg-background/50 p-3">
                  <div className="flex items-center justify-between font-medium">
                    <span>Neha Kapoor</span>
                    <span className="text-amber-500">Joined Day 2</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Automatically excluded from Day 1 train & lunch; included from Jaipur dinner onward.
                  </p>
                </div>
                <div className="rounded-lg border border-border/60 bg-background/50 p-3">
                  <div className="flex items-center justify-between font-medium">
                    <span>Karan Mehta</span>
                    <span className="text-muted-foreground">Exited Day 3</span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Preserved for early stops; automatically excluded after departure timestamp.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="glass-elevated">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-3">
                <span className="font-mono uppercase tracking-wider">Min Cash Flow Output</span>
                <Badge variant="success">
                  <ShieldCheck className="h-3 w-3" />
                  Deterministic
                </Badge>
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2.5">
                  <span>Riya → Aman</span>
                  <span className="font-mono font-semibold text-emerald-500">₹3,000</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2.5">
                  <span>Karan → Aman</span>
                  <span className="font-mono font-semibold text-emerald-500">₹2,000</span>
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  Minimum transactions guaranteed in integer cents.
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Feature Grid */}
        <section className="mt-20">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-primary mb-2">
            <GitBranch className="h-3.5 w-3.5" />
            Core Capabilities
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Engineered for real group travel complexity
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <Card key={f.title} className="glass hover:border-primary/40 transition-colors">
                  <CardContent className="p-5">
                    <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-semibold">{f.title}</h3>
                    <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                      {f.desc}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
