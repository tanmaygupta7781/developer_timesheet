"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  formatElapsedHMS,
  type ActiveTimerBannerData,
} from "@/components/approvals/types";
import { stopRunningTimerAction } from "@/app/w/[slug]/approvals/actions";

interface RunningTimerBannerProps {
  slug: string;
  timer: ActiveTimerBannerData;
  onStopped: () => void;
  onError: (message: string) => void;
}

export function RunningTimerBanner({
  slug,
  timer,
  onStopped,
  onError,
}: RunningTimerBannerProps) {
  const [elapsedSeconds, setElapsedSeconds] = React.useState<number>(() => {
    const startMs = new Date(timer.startedAt).getTime();
    const serverMs = new Date(timer.serverNow).getTime();
    return Math.max(0, Math.floor((serverMs - startMs) / 1000));
  });
  const [isStopping, setIsStopping] = React.useState(false);

  React.useEffect(() => {
    const startMs = new Date(timer.startedAt).getTime();
    const serverOffsetMs = new Date(timer.serverNow).getTime() - Date.now();

    const update = () => {
      const nowMs = Date.now() + serverOffsetMs;
      setElapsedSeconds(Math.max(0, Math.floor((nowMs - startMs) / 1000)));
    };

    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [timer.startedAt, timer.serverNow]);

  async function handleStop() {
    setIsStopping(true);
    const result = await stopRunningTimerAction(slug, timer.version);
    setIsStopping(false);
    if (!result.ok) {
      onError(result.error);
      return;
    }
    onStopped();
  }

  const label = [timer.projectName, timer.taskName].filter(Boolean).join(" · ");

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-xl border border-blue-300 bg-blue-50/70 px-5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-3 text-sm">
        <span
          className="size-2.5 shrink-0 rounded-full bg-red-600"
          aria-hidden="true"
        />
        <p className="truncate text-foreground">
          <span className="font-semibold">Running:</span>{" "}
          <span className="font-medium">{label}</span>
          {timer.description ? (
            <span className="text-muted-foreground"> — {timer.description}</span>
          ) : null}
        </p>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-4">
        <span className="font-mono text-sm font-semibold tracking-wider text-foreground tabular-nums">
          {formatElapsedHMS(elapsedSeconds)}
        </span>
        <button
          type="button"
          onClick={handleStop}
          disabled={isStopping}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 disabled:pointer-events-none disabled:opacity-60"
        >
          {isStopping ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Stopping
            </>
          ) : (
            "Stop"
          )}
        </button>
      </div>
    </div>
  );
}
