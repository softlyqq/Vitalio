"use client";

import { Plus } from "lucide-react";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { useT } from "@/i18n";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/ui-store";

/**
 * Нижня навігація (мобільна): 5 розділів + кнопка швидкого додавання їжі.
 */
export function BottomNav() {
  const t = useT();
  const activeTab = useUiStore((state) => state.activeTab);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const openAddFood = useUiStore((state) => state.openAddFood);

  const [home, diary, chat, progress, profile] = NAV_ITEMS;
  const left = [home, diary];
  const right = [chat, progress, profile];

  const renderItem = (item: (typeof NAV_ITEMS)[number] | undefined) => {
    if (!item) return null;
    const active = activeTab === item.tab;
    const Icon = item.icon;
    return (
      <li key={item.tab} className="flex">
        <button
          type="button"
          onClick={() => setActiveTab(item.tab)}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium transition-colors",
            active ? "bg-raised text-ink" : "text-muted hover:text-ink",
          )}
        >
          <Icon className="size-[1.125rem]" strokeWidth={active ? 2.2 : 1.75} aria-hidden="true" />
          <span className="truncate">{item.label(t)}</span>
        </button>
      </li>
    );
  };

  return (
    <nav
      aria-label={t.nav.label}
      className="fixed inset-x-0 bottom-0 z-40 px-2.5 pb-[max(0.625rem,var(--safe-bottom))] md:hidden"
    >
      <ul className="glass mx-auto grid max-w-md grid-cols-6 items-center gap-1 rounded-2xl p-1.5 shadow-float ring-1 ring-line-strong">
        {left.map(renderItem)}
        <li className="flex justify-center">
          <button
            type="button"
            onClick={() => openAddFood()}
            aria-label={t.nav.add}
            className="grid size-10 place-items-center rounded-xl bg-brand-strong text-on-brand transition-transform active:scale-95"
          >
            <Plus className="size-5" strokeWidth={2.4} aria-hidden="true" />
          </button>
        </li>
        {right.map(renderItem)}
      </ul>
    </nav>
  );
}
