"use client";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Card, CardHeader } from "@/components/ui/card";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { progressRatio } from "@/lib/nutrition";
import type { Macros } from "@/types/domain";

interface MacrosCardProps {
  consumed: Macros;
  targets: Macros;
  className?: string;
}

const MACRO_ROWS = [
  { key: "protein", color: "var(--protein)" },
  { key: "fat", color: "var(--fat)" },
  { key: "carbs", color: "var(--carbs)" },
] as const;

export function MacrosCard({ consumed, targets, className }: MacrosCardProps) {
  const t = useT();

  return (
    <Card aria-labelledby="macros-title" className={cn("flex flex-col justify-between", className)}>
      <CardHeader title={t.dashboard.macros.title} titleId="macros-title" />
      <ul className="flex flex-col divide-y divide-line">
        {MACRO_ROWS.map(({ key, color }) => {
          const value = Math.round(consumed[key]);
          const goal = Math.round(targets[key]);
          const name = t.dashboard.macros[key];
          const pct = Math.min(100, Math.round(progressRatio(value, goal) * 100));
          return (
            <li key={key} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-2 text-sm font-medium text-ink">
                  <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ background: color }} />
                  {name}
                </span>
                <span className="font-mono text-xs text-muted tabular-nums">
                  <span className="text-sm font-semibold text-ink">
                    <AnimatedNumber value={value} />
                  </span>
                  {` / ${goal} ${t.common.gram}`}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={name}
                aria-valuemin={0}
                aria-valuemax={Math.max(1, goal)}
                aria-valuenow={value}
                aria-valuetext={t.dashboard.macros.progressLabel(name, value, goal)}
                className="h-1 w-full overflow-hidden rounded-full bg-raised"
              >
                <div
                  className="h-full transition-[width] duration-300"
                  style={{ width: `${pct}%`, background: color }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
