"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useDateFormatters } from "@/hooks/use-formatters";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { addDays, dateRange } from "@/lib/date";
import type { DaySummary, ISODate } from "@/types/domain";

interface DateStripProps {
  today: ISODate;
  selected: ISODate;
  summaries: readonly DaySummary[];
  onSelect: (date: ISODate) => void;
}

/** Строга 7-денна тижнева шкала з табличними числами замість пухких капсул. */
export function DateStrip({ today, selected, summaries, onSelect }: DateStripProps) {
  const t = useT();
  const format = useDateFormatters();
  const [weekOffset, setWeekOffset] = useState(0);

  const anchor = useMemo(() => addDays(today, weekOffset * 7), [today, weekOffset]);
  const days = useMemo(() => dateRange(addDays(anchor, -6), anchor), [anchor]);

  const logged = useMemo(
    () => new Set(summaries.filter((summary) => summary.entriesCount > 0).map((summary) => summary.date)),
    [summaries],
  );

  return (
    <section aria-label={t.dashboard.calendar.label} className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted">{format.monthYear(selected)}</span>
        <div className="flex items-center gap-1">
          {(selected !== today || weekOffset !== 0) ? (
            <button
              type="button"
              onClick={() => {
                setWeekOffset(0);
                onSelect(today);
              }}
              className="mr-1 rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink transition-colors hover:bg-raised"
            >
              {t.common.today}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            aria-label="Попередній тиждень"
            className="grid size-7 place-items-center rounded-md border border-line bg-surface text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={weekOffset >= 0}
            onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
            aria-label="Наступний тиждень"
            className="grid size-7 place-items-center rounded-md border border-line bg-surface text-muted transition-colors hover:bg-raised hover:text-ink disabled:opacity-35"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul className="grid grid-cols-7 divide-x divide-line overflow-hidden rounded-card border border-line bg-surface">
        {days.map((date) => {
          const isSelected = date === selected;
          const isToday = date === today;
          const hasEntries = logged.has(date);
          const label = `${t.dashboard.calendar.selectDay(format.full(date))}${hasEntries ? `, ${t.dashboard.calendar.hasEntries}` : ""}`;
          return (
            <li key={date}>
              <button
                type="button"
                onClick={() => onSelect(date)}
                aria-label={label}
                aria-pressed={isSelected}
                aria-current={isToday ? "date" : undefined}
                className={cn(
                  "flex h-14 w-full flex-col items-center justify-center gap-0.5 transition-colors",
                  isSelected
                    ? "bg-brand-strong text-on-brand"
                    : "text-ink hover:bg-raised",
                )}
              >
                <span
                  className={cn(
                    "text-[10px] uppercase tracking-wider",
                    isSelected ? "text-on-brand/70" : "text-muted",
                  )}
                >
                  {format.weekdayShort(date)}
                </span>
                <span className="font-mono text-sm font-semibold leading-none tabular-nums">
                  {format.dayNumber(date)}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 size-1 rounded-full",
                    hasEntries
                      ? isSelected
                        ? "bg-on-brand"
                        : "bg-ink"
                      : isToday && !isSelected
                        ? "bg-muted/60"
                        : "bg-transparent",
                  )}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
