"use client";

import { Dumbbell, Timer } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CaloriesCard } from "@/features/dashboard/components/calories-card";
import { DashboardHeader } from "@/features/dashboard/components/dashboard-header";
import { DashboardSkeleton } from "@/features/dashboard/components/dashboard-skeleton";
import { DateStrip } from "@/features/dashboard/components/date-strip";
import { FastingCard } from "@/features/dashboard/components/fasting-card";
import { MacrosCard } from "@/features/dashboard/components/macros-card";
import { MealsCard } from "@/features/dashboard/components/meals-card";
import { StreakCard } from "@/features/dashboard/components/streak-card";
import { WaterCard } from "@/features/dashboard/components/water-card";
import { useTargets, useToday } from "@/hooks/use-app-data";
import {
  useAddWater,
  useDayLog,
  useSetBurnedKcal,
  useSummaries,
} from "@/hooks/use-diary";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { addDays } from "@/lib/date";
import { sumNutrition } from "@/lib/nutrition";
import { computeStreak } from "@/lib/streak";
import { applyDayCycleToTargets, useUiStore, type DayCycleMode } from "@/stores/ui-store";
import type { ISODate } from "@/types/domain";

const SUMMARY_DAYS_BACK = 60;
const SUMMARY_DAYS_AHEAD = 3;

const WORKOUT_PRESETS = [
  { label: "Ходьба 30 хв", kcal: 160 },
  { label: "Силове 45 хв", kcal: 320 },
  { label: "Кардіо 45 хв", kcal: 450 },
] as const;

const DAY_CYCLE_OPTIONS: readonly {
  mode: DayCycleMode;
  label: string;
}[] = [
  { mode: "base", label: "База" },
  { mode: "training", label: "Тренування" },
  { mode: "rest", label: "Відпочинок" },
  { mode: "refeed", label: "Рефід" },
];

type BioTab = "workout" | "fasting";

export function DashboardScreen() {
  const today = useToday();
  const selectedDate = useUiStore((state) => state.selectedDate);
  if (!today) return <DashboardSkeleton />;
  return <Dashboard today={today} date={selectedDate ?? today} />;
}

function Dashboard({ today, date }: { today: ISODate; date: ISODate }) {
  const t = useT();
  const selectDate = useUiStore((state) => state.selectDate);
  const openAddFood = useUiStore((state) => state.openAddFood);
  const dayCycleMode = useUiStore((state) => state.dayCycleMode);
  const setDayCycleMode = useUiStore((state) => state.setDayCycleMode);
  const pushToast = useUiStore((state) => state.pushToast);

  const [bioTab, setBioTab] = useState<BioTab>("workout");

  const { profile, targets: baseTargets } = useTargets();
  const day = useDayLog(date);
  const summaries = useSummaries(addDays(today, -SUMMARY_DAYS_BACK), addDays(today, SUMMARY_DAYS_AHEAD));
  const addWater = useAddWater();
  const setBurned = useSetBurnedKcal();

  const entries = day.data?.entries;
  const consumed = useMemo(() => sumNutrition((entries ?? []).map((entry) => entry.nutrition)), [entries]);
  const streak = useMemo(() => computeStreak(summaries.data ?? [], today), [summaries.data, today]);

  const handleWater = useCallback((deltaMl: number) => addWater.mutate({ date, deltaMl }), [addWater, date]);

  if (day.isError) {
    return (
      <div role="alert" className="mx-auto flex min-h-[50dvh] max-w-sm flex-col items-center justify-center gap-4 text-center">
        <p className="text-base font-semibold">{t.dashboard.error.title}</p>
        <p className="text-sm text-muted">{t.dashboard.error.body}</p>
        <Button onClick={() => void day.refetch()}>{t.dashboard.error.retry}</Button>
      </div>
    );
  }

  if (!profile || !baseTargets || !day.data) return <DashboardSkeleton />;

  const targets = applyDayCycleToTargets(baseTargets, dayCycleMode);
  const summaryList = summaries.data ?? [];

  return (
    <div className="flex flex-col gap-5">
      <DashboardHeader name={profile.name} date={date} />
      <DateStrip today={today} selected={date} summaries={summaryList} onSelect={selectDate} />

      {/* Головна сітка: Енергія + Макронутрієнти */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <CaloriesCard
          className="lg:col-span-7"
          goal={targets.kcal}
          eaten={consumed.kcal}
          burned={day.data.burnedKcal}
        />
        <MacrosCard
          className="lg:col-span-5"
          consumed={consumed}
          targets={targets}
        />
      </div>

      {/* Другий ряд: Прийоми їжі + Вода й Серія */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <MealsCard
          className="lg:col-span-7"
          entries={day.data.entries}
          onAdd={(meal) => openAddFood(meal)}
        />
        <div className="flex flex-col gap-4 lg:col-span-5">
          <WaterCard
            waterMl={day.data.waterMl}
            goalMl={targets.waterMl}
            onChange={handleWater}
          />
          <StreakCard
            streak={streak}
            today={today}
            summaries={summaryList}
          />
        </div>
      </div>

      {/* Нижній блок: Активність, режим дня та голодування */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <div className="inline-flex rounded-control border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setBioTab("workout")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors",
                bioTab === "workout" ? "bg-raised text-ink" : "text-muted hover:text-ink",
              )}
            >
              <Dumbbell className="size-3.5" aria-hidden="true" />
              <span>Активність ({day.data.burnedKcal} ккал)</span>
            </button>
            <button
              type="button"
              onClick={() => setBioTab("fasting")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium transition-colors",
                bioTab === "fasting" ? "bg-raised text-ink" : "text-muted hover:text-ink",
              )}
            >
              <Timer className="size-3.5" aria-hidden="true" />
              <span>Голодування</span>
            </button>
          </div>

          <div className="inline-flex rounded-control border border-line bg-surface p-0.5">
            {DAY_CYCLE_OPTIONS.map((item) => {
              const active = dayCycleMode === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => setDayCycleMode(item.mode)}
                  className={cn(
                    "rounded-[6px] px-2.5 py-1.5 text-xs font-medium transition-colors",
                    active ? "bg-raised text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {bioTab === "workout" ? (
          <Card aria-labelledby="home-workout-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="home-workout-title" className="text-xs font-medium uppercase tracking-wider text-muted">
                  Витрати на тренування
                </h2>
                <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                  +{day.data.burnedKcal} <span className="font-sans text-xs font-normal text-muted">ккал до денної норми</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {WORKOUT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      const next = day.data.burnedKcal + preset.kcal;
                      setBurned.mutate(
                        { date, burnedKcal: next },
                        { onSuccess: () => pushToast(`+${preset.kcal} ккал (${preset.label})`) },
                      );
                    }}
                    className="rounded-control border border-line bg-bg px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-raised"
                  >
                    + {preset.label} <span className="font-mono text-muted">({preset.kcal})</span>
                  </button>
                ))}
                {day.data.burnedKcal > 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setBurned.mutate(
                        { date, burnedKcal: 0 },
                        { onSuccess: () => pushToast("Активність скинуто") },
                      )
                    }
                  >
                    Скинути
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>
        ) : (
          <FastingCard />
        )}
      </div>
    </div>
  );
}
