import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "TripSplit — Collaborative Multi-Stop Travel & Expense Splitter",
  description:
    "Plan multi-stop trips in real time, track shared expenses with automatic late-joiner logic, and settle debts with deterministic Min Cash Flow.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
