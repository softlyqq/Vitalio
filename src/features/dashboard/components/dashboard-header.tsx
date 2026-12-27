"use client";

import { Plus, UserPlus } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { useDateFormatters } from "@/hooks/use-formatters";
import { useUiStore } from "@/stores/ui-store";
import type { ISODate } from "@/types/domain";

interface DashboardHeaderProps {
  name: string;
  date: ISODate;
}

export function DashboardHeader({ name, date }: DashboardHeaderProps) {
  const format = useDateFormatters();
  const openAuthModal = useUiStore((state) => state.openAuthModal);
  const openAddFood = useUiStore((state) => state.openAddFood);
  const authEmail = useUiStore((state) => state.authEmail);

  const hasCustomName = Boolean(name && name !== "Користувач" && name !== "Дмитро");
  const headline = hasCustomName ? `Огляд · ${name}` : "Огляд дня";

  return (
    <header className="flex items-center justify-between gap-4 border-b border-line pb-4">
      <div className="flex min-w-0 items-center gap-3">
        <LogoMark className="md:hidden" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            {headline}
          </h1>
          <p className="mt-0.5 truncate text-xs text-muted">{format.full(date)}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {!authEmail ? (
          <Button variant="secondary" size="sm" onClick={() => openAuthModal("login")}>
            <UserPlus className="size-3.5 text-muted" aria-hidden="true" />
            <span>Увійти</span>
          </Button>
        ) : null}
        <Button variant="primary" size="sm" onClick={() => openAddFood()} className="hidden sm:inline-flex">
          <Plus className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
          <span>Записати їжу</span>
        </Button>
        <div className="md:hidden">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
