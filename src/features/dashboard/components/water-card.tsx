"use client";

import { Check, Droplets, Minus, Plus } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { useNumberFormatter } from "@/hooks/use-formatters";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { progressRatio } from "@/lib/nutrition";

export const WATER_STEP_ML = 250;
const SEGMENTS = 8;

interface WaterCardProps {
  waterMl: number;
  goalMl: number;
  onChange: (deltaMl: number) => void;
  className?: string;
}

export function WaterCard({ waterMl, goalMl, onChange, className }: WaterCardProps) {
  const t = useT();
  const formatNumber = useNumberFormatter();

  const progress = progressRatio(waterMl, goalMl);
  const reached = waterMl >= goalMl;
  const glasses = Math.round(waterMl / WATER_STEP_ML);
  const activeSegments = Math.min(SEGMENTS, Math.round(progress * SEGMENTS));
  const remainingMl = Math.max(0, goalMl - waterMl);

  return (
    <Card aria-labelledby="water-title" className={cn("flex flex-col justify-between", className)}>
      <div>
        <CardHeader
          title={t.dashboard.water.title}
          titleId="water-title"
          icon={<Droplets className="size-4 text-muted" aria-hidden="true" />}
          action={
            <span className="font-mono text-xs font-medium text-muted tabular-nums">
              {t.dashboard.water.glasses(glasses)}
            </span>
          }
        />

        <p className="flex flex-wrap items-baseline gap-x-2 leading-none">
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            <AnimatedNumber value={waterMl} />
          </span>
          <span className="text-sm font-normal text-muted tabular-nums">
            / {formatNumber.format(goalMl)} {t.common.milliliter}
          </span>
        </p>

        {/* Строгий сегментований індикатор замість мультяшної хвилі */}
        <div
          role="progressbar"
          aria-label={t.dashboard.water.title}
          aria-valuemin={0}
          aria-valuemax={goalMl}
          aria-valuenow={Math.min(waterMl, goalMl)}
          aria-valuetext={`${waterMl} ${t.common.milliliter}`}
          className="mt-5 grid grid-cols-8 gap-1.5"
        >
          {Array.from({ length: SEGMENTS }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "h-2.5 rounded-sm transition-colors duration-200",
                index < activeSegments ? "bg-ink" : "bg-sunken ring-1 ring-inset ring-line",
              )}
            />
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="icon"
            onClick={() => onChange(-WATER_STEP_ML)}
            disabled={waterMl <= 0}
            aria-label={t.dashboard.water.undoLabel}
            className="rounded-xl"
          >
            <Minus className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="secondary"
            onClick={() => onChange(WATER_STEP_ML)}
            aria-label={t.dashboard.water.addLabel(WATER_STEP_ML)}
            className="flex-1"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>250 мл</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => onChange(WATER_STEP_ML * 2)}
            aria-label={t.dashboard.water.addLabel(WATER_STEP_ML * 2)}
            className="flex-1"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>500 мл</span>
          </Button>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-muted">
          {reached ? (
            <>
              <Check className="size-3.5 text-ink" aria-hidden="true" />
              <span className="text-ink">{t.dashboard.water.goalReached}</span>
            </>
          ) : (
            <span>{t.dashboard.water.leftToGoal(remainingMl)}</span>
          )}
        </p>
      </div>
    </Card>
  );
}
