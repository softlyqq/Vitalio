"use client";

import { CheckCircle2, Plus, SlidersHorizontal, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { Wordmark } from "@/components/brand/logo";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { Button } from "@/components/ui/button";
import { usePlanTier } from "@/hooks/use-app-data";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

const PRO_CARD_DISMISSED_KEY = "vitalio:hide-pro-card:v1";

/** Бокова навігація для ≥ md (планшет/десктоп). Миттєве перемикання вкладок (0 мс, без запиту до сервера). */
export function Sidebar() {
  const t = useT();
  const activeTab = useUiStore((state) => state.activeTab);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const openAddFood = useUiStore((state) => state.openAddFood);
  const openPaywall = useUiStore((state) => state.openPaywall);
  const openWelcomeModal = useUiStore((state) => state.openWelcomeModal);
  const openAuthModal = useUiStore((state) => state.openAuthModal);
  const authEmail = useUiStore((state) => state.authEmail);
  const { data: planTier = "free" } = usePlanTier();
  const [proCardHidden, setProCardHidden] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(PRO_CARD_DISMISSED_KEY) === "true";
    } catch {
      return false;
    }
  });

  const handleDismissProCard = () => {
    setProCardHidden(true);
    try {
      window.localStorage.setItem(PRO_CARD_DISMISSED_KEY, "true");
    } catch {
      // Ігноруємо обмеження localStorage
    }
  };

  return (
    <aside
      suppressHydrationWarning
      className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-6 border-r border-line bg-bg px-5 py-6 md:flex"
    >
      <button
        type="button"
        onClick={() => setActiveTab("home")}
        aria-label={t.app.name}
        className="rounded-xl text-left"
      >
        <Wordmark />
      </button>

      <div className="flex flex-col gap-2">
        <Button size="lg" onClick={() => openAddFood()} className="w-full justify-start">
          <Plus className="size-5" strokeWidth={2.6} aria-hidden="true" />
          {t.nav.add}
        </Button>

        {!authEmail ? (
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="flex h-11 w-full items-center gap-2 rounded-2xl bg-surface px-4 text-left text-xs font-bold text-ink shadow-card ring-1 ring-line transition-colors hover:bg-raised"
          >
            <UserPlus className="size-4 text-brand-strong" aria-hidden="true" />
            <span>Реєстрація / Вхід</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={openWelcomeModal}
          className="flex h-9 w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
        >
          <SlidersHorizontal className="size-3.5 text-muted" aria-hidden="true" />
          <span>Параметри та ціль</span>
        </button>
      </div>

      <nav aria-label={t.nav.label}>
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.tab;
            const Icon = item.icon;
            return (
              <li key={item.tab}>
                <button
                  type="button"
                  onClick={() => setActiveTab(item.tab)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-left text-[0.9375rem] font-semibold transition-colors",
                    active
                      ? "bg-surface text-ink shadow-card ring-1 ring-line"
                      : "text-muted hover:bg-surface/60 hover:text-ink",
                  )}
                >
                  <Icon className={cn("size-5", active && "text-brand-strong")} aria-hidden="true" />
                  {item.label(t)}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {!proCardHidden ? (
        <div className="relative mt-auto rounded-card bg-surface p-4 ring-1 ring-line">
          <button
            type="button"
            onClick={handleDismissProCard}
            aria-label="Закрити пропозицію Vitalio Pro"
            className="absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
          {planTier === "pro" ? (
            <>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-ink" aria-hidden="true" />
                <p className="text-sm font-semibold text-ink">Vitalio Pro</p>
              </div>
              <p className="mt-1 text-xs text-muted">Повний доступ до AI-сканера та аналітики.</p>
              <Button variant="secondary" size="sm" onClick={openPaywall} className="mt-3 w-full">
                Керувати тарифом
              </Button>
            </>
          ) : (
            <>
              <p className="pr-6 text-sm font-semibold text-ink">{t.proCard.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{t.proCard.body}</p>
              <Button variant="primary" size="sm" onClick={openPaywall} className="mt-3.5 w-full">
                {t.proCard.cta}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </aside>
  );
}
