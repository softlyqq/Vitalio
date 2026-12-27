"use client";

import { ArrowUpRight, Plus } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { MEAL_CONFIG } from "@/features/dashboard/meals/meal-config";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { sumNutrition } from "@/lib/nutrition";
import { useUiStore } from "@/stores/ui-store";
import type { FoodEntry, MealType } from "@/types/domain";

interface MealsCardProps {
  entries: readonly FoodEntry[];
  dailyGoalKcal?: number;
  onAdd: (meal: MealType) => void;
  onRemove?: (entry: FoodEntry) => void;
  className?: string;
}

/**
 * Список прийомів їжі з тонкими розділювачами 1px замість вкладених «карток у картці».
 */
export function MealsCard({ entries, onAdd, className }: MealsCardProps) {
  const t = useT();
  const openDiaryTab = useUiStore((state) => state.openDiaryTab);

  return (
    <Card aria-labelledby="meals-title" className={cn("flex flex-col", className)}>
      <CardHeader
        title="Прийоми їжі"
        titleId="meals-title"
        action={
          <button
            type="button"
            onClick={() => openDiaryTab("meals")}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            <span>Щоденник</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </button>
        }
      />

      <div className="divide-y divide-line border-t border-line">
        {MEAL_CONFIG.map((config) => {
          const Icon = config.icon;
          const mealName = t.meals[config.type];
          const mealEntries = entries.filter((entry) => entry.meal === config.type);
          const total = sumNutrition(mealEntries.map((entry) => entry.nutrition));
          const previewText =
            mealEntries.length > 0
              ? mealEntries.map((entry) => entry.name.replace(/\s*\([^)]*\)/g, "")).join(", ")
              : "Немає записів";

          return (
            <div
              key={config.type}
              className="flex items-center justify-between gap-3 py-3.5 first:pt-3.5 last:pb-0"
            >
              <button
                type="button"
                onClick={() => openDiaryTab("meals")}
                className="flex min-w-0 flex-1 items-center gap-3 text-left group"
              >
                <Icon className="size-4 shrink-0 text-muted transition-colors group-hover:text-ink" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-ink">{mealName}</p>
                    {mealEntries.length > 0 ? (
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {mealEntries.length}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{previewText}</p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-3">
                <div className="text-right">
                  <p className="font-mono text-sm font-semibold text-ink tabular-nums">
                    {total.kcal} <span className="font-sans text-xs font-normal text-muted">ккал</span>
                  </p>
                  {mealEntries.length > 0 ? (
                    <p className="font-mono text-[11px] text-muted tabular-nums">
                      Б {total.protein} · Ж {total.fat} · В {total.carbs}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => onAdd(config.type)}
                  aria-label={t.dashboard.meals.addTo(mealName)}
                  className="grid size-8 place-items-center rounded-md border border-line bg-bg text-ink transition-colors hover:bg-raised"
                >
                  <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
