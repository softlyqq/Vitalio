"use client";

import { SlidersHorizontal, UserPlus } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useDateFormatters } from "@/hooks/use-formatters";
import { useT } from "@/i18n";
import { useUiStore } from "@/stores/ui-store";
import type { ISODate } from "@/types/domain";

interface DashboardHeaderProps {
  name: string;
  date: ISODate;
}

function greetingKey(hour: number): "morning" | "day" | "evening" | "night" {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "day";
  if (hour >= 18 && hour < 23) return "evening";
  return "night";
}

export function DashboardHeader({ name, date }: DashboardHeaderProps) {
  const t = useT();
  const format = useDateFormatters();
  const openAuthModal = useUiStore((state) => state.openAuthModal);
  const openWelcomeModal = useUiStore((state) => state.openWelcomeModal);
  const authEmail = useUiStore((state) => state.authEmail);
  const greeting = t.greeting[greetingKey(new Date().getHours())];

  const isGuest = !authEmail && (!name || name === "Користувач" || name === "Дмитро");
  const headline = isGuest ? greeting : `${greeting}, ${name}`;

  return (
    <header className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <LogoMark className="md:hidden" />
        <div className="min-w-0">
          <p className="truncate text-xs font-medium uppercase tracking-wider text-muted">
            {format.full(date)}
          </p>
          <h1 className="mt-0.5 truncate text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
            {headline}
          </h1>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={openWelcomeModal}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-surface px-3 text-xs font-medium text-ink ring-1 ring-line transition-colors hover:bg-raised"
          title="Параметри тіла та розрахунок норми КБЖУ"
        >
          <SlidersHorizontal className="size-3.5 text-muted" aria-hidden="true" />
          <span className="hidden sm:inline">Ціль</span>
        </button>

        {!authEmail ? (
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-strong px-3.5 text-xs font-semibold text-on-brand transition-opacity hover:opacity-90"
          >
            <UserPlus className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Увійти</span>
            <span className="sm:hidden">Вхід</span>
          </button>
        ) : null}
        <ThemeToggle />
      </div>
    </header>
  );
}
