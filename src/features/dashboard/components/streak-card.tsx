"use client";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { Card, CardHeader } from "@/components/ui/card";
import { useDateFormatters } from "@/hooks/use-formatters";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { addDays, dateRange } from "@/lib/date";
import type { DaySummary, ISODate } from "@/types/domain";

interface StreakCardProps {
  streak: number;
  today: ISODate;
  summaries: readonly DaySummary[];
  className?: string;
}

export function StreakCard({ streak, today, summaries, className }: StreakCardProps) {
  const t = useT();
  const format = useDateFormatters();
  const logged = new Set(summaries.filter((s) => s.entriesCount > 0).map((s) => s.date));
  const week = dateRange(addDays(today, -6), today);

  return (
    <Card aria-labelledby="streak-title" className={className}>
      <CardHeader
        title={t.dashboard.streak.title}
        titleId="streak-title"
        action={
          <span className="font-mono text-xs text-muted tabular-nums">
            <AnimatedNumber value={streak} /> {t.dashboard.streak.dayWord(streak)}
          </span>
        }
      />

      <ul aria-label={t.dashboard.streak.weekLabel} className="grid grid-cols-7 gap-1.5">
        {week.map((date) => {
          const hasEntries = logged.has(date);
          return (
            <li
              key={date}
              aria-label={`${format.weekdayShort(date)}: ${hasEntries ? t.dashboard.streak.logged : t.dashboard.streak.missed}`}
              className="flex flex-col items-center gap-1.5"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-6 w-full rounded-[4px] border transition-colors",
                  hasEntries
                    ? "border-ink bg-ink"
                    : "border-line bg-bg",
                )}
              />
              <span aria-hidden="true" className="font-mono text-[10px] uppercase text-muted">
                {format.weekdayNarrow(date)}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
