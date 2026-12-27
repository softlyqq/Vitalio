"use client";

import { LogIn, Plus } from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-app-data";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

/** Бокова панель (≥ md): мінімалістична чорна архітектура без рекламних карток і зайвого шуму. */
export function Sidebar() {
  const t = useT();
  const activeTab = useUiStore((state) => state.activeTab);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const openAddFood = useUiStore((state) => state.openAddFood);
  const openAuthModal = useUiStore((state) => state.openAuthModal);
  const authEmail = useUiStore((state) => state.authEmail);
  const { data: profile } = useProfile();

  return (
    <aside
      suppressHydrationWarning
      className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-line bg-bg px-3.5 py-5 md:flex"
    >
      <div className="flex items-center justify-between px-2">
        <button
          type="button"
          onClick={() => setActiveTab("home")}
          aria-label={t.app.name}
          className="text-left"
        >
          <Wordmark />
        </button>
        <ThemeToggle />
      </div>

      <div className="mt-5 px-1">
        <Button size="md" onClick={() => openAddFood()} className="w-full justify-center">
          <Plus className="size-4" strokeWidth={2.2} aria-hidden="true" />
          <span>{t.nav.add}</span>
        </Button>
      </div>

      <nav aria-label={t.nav.label} className="mt-5 px-1">
        <ul className="flex flex-col gap-0.5">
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
                    "flex h-9 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-sm transition-colors",
                    active
                      ? "bg-raised font-medium text-ink"
                      : "font-normal text-muted hover:bg-surface hover:text-ink",
                  )}
                >
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label(t)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto border-t border-line pt-3.5 px-1">
        {authEmail ? (
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className="flex w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-surface"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-md border border-line bg-surface font-mono text-xs font-medium text-ink">
              {(profile?.name ?? authEmail).slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-ink">{profile?.name ?? "Профіль"}</p>
              <p className="truncate text-[11px] text-muted">{authEmail}</p>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="flex h-9 w-full items-center gap-2 rounded-control border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-raised"
          >
            <LogIn className="size-3.5 text-muted" aria-hidden="true" />
            <span>Увійти / Синхронізація</span>
          </button>
        )}
      </div>
    </aside>
  );
}
