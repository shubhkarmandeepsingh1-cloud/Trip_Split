"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { cn } from "@/lib/utils";

export function ToastViewport() {
  const toasts = useTripSplitStore((s) => s.toasts);
  const dismissToast = useTripSplitStore((s) => s.dismissToast);

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none no-print">
      <AnimatePresence>
        {toasts.map((toast) => {
          const icon =
            toast.variant === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            ) : toast.variant === "warning" ? (
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
            ) : toast.variant === "error" ? (
              <XCircle className="h-4 w-4 text-red-500 shrink-0" />
            ) : (
              <Info className="h-4 w-4 text-primary shrink-0" />
            );

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-xl border border-border/80 bg-card/95 backdrop-blur-xl p-3.5 shadow-2xl"
              )}
            >
              <div className="mt-0.5">{icon}</div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-muted-foreground hover:text-foreground rounded-md p-0.5"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
