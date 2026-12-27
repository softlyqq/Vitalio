"use client";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Card, CardHeader } from "@/components/ui/card";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { progressRatio } from "@/lib/nutrition";

interface CaloriesCardProps {
  goal: number;
  eaten: number;
  burned: number;
  className?: string;
}

export function CaloriesCard({ goal, eaten, burned, className }: CaloriesCardProps) {
  const t = useT();
  const budget = goal + burned;
  const remaining = Math.round(budget - eaten);
  const isOver = remaining < 0;
  const pct = Math.min(100, Math.round(progressRatio(eaten, budget) * 100));

  return (
    <Card aria-labelledby="calories-title" className={cn("flex flex-col justify-between", className)}>
      <div>
        <CardHeader
          title={t.dashboard.calories.title}
          titleId="calories-title"
          action={
            <span className="font-mono text-xs text-muted tabular-nums">
              {pct}%
            </span>
          }
        />

        <div className="mt-1 flex items-baseline gap-2.5">
          <span className="font-mono text-5xl font-semibold leading-none tracking-[-0.04em] text-ink tabular-nums sm:text-[3.5rem]">
            <AnimatedNumber value={Math.abs(remaining)} />
          </span>
          <span className="text-sm text-muted">
            {t.common.kcal} {isOver ? t.dashboard.calories.over : t.dashboard.calories.remaining}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={t.dashboard.calories.ringLabel(Math.round(eaten), Math.round(budget))}
          aria-valuemin={0}
          aria-valuemax={Math.max(1, Math.round(budget))}
          aria-valuenow={Math.round(eaten)}
          className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-raised"
        >
          <div
            style={{ width: `${pct}%` }}
            className={cn(
              "h-full transition-[width] duration-300",
              isOver ? "bg-danger" : "bg-ink",
            )}
          />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 divide-x divide-line border-t border-line pt-4">
        <div className="pr-3">
          <dt className="text-[11px] uppercase tracking-wider text-muted">{t.dashboard.calories.eaten}</dt>
          <dd className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
            <AnimatedNumber value={Math.round(eaten)} />
            <span className="ml-1 font-sans text-xs font-normal text-muted">{t.common.kcal}</span>
          </dd>
        </div>
        <div className="px-3">
          <dt className="text-[11px] uppercase tracking-wider text-muted">{t.dashboard.calories.burned}</dt>
          <dd className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
            <AnimatedNumber value={Math.round(burned)} />
            <span className="ml-1 font-sans text-xs font-normal text-muted">{t.common.kcal}</span>
          </dd>
        </div>
        <div className="pl-3">
          <dt className="text-[11px] uppercase tracking-wider text-muted">{t.dashboard.calories.goal}</dt>
          <dd className="mt-1 font-mono text-base font-semibold text-ink tabular-nums">
            <AnimatedNumber value={Math.round(goal)} />
            <span className="ml-1 font-sans text-xs font-normal text-muted">{t.common.kcal}</span>
          </dd>
        </div>
      </dl>
    </Card>
  );
}
