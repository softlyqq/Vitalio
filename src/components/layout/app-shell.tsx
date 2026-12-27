"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { BottomNav } from "@/components/layout/bottom-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { Toaster } from "@/components/ui/toaster";
import { AiChatScreen } from "@/features/chat/ai-chat-screen";
import { DashboardScreen } from "@/features/dashboard/dashboard-screen";
import { DiaryScreen } from "@/features/diary/diary-screen";
import { AddFoodSheet } from "@/features/food-log/add-food-sheet";
import { AuthSheet, readActiveEmail } from "@/features/auth/auth-sheet";
import { PaywallSheet } from "@/features/paywall/paywall-sheet";
import { ProfileScreen } from "@/features/profile/profile-screen";
import { ProgressScreen } from "@/features/progress/progress-screen";
import {
  OnboardingGateScreen,
  WELCOME_STORAGE_KEY,
} from "@/features/onboarding/onboarding-gate-screen";
import { isFirebaseConfigured } from "@/lib/firebase";
import { setActiveFirebaseUser } from "@/services";
import { subscribeAuthState } from "@/services/auth/firebase-auth";
import { pathToTab, useUiStore } from "@/stores/ui-store";

const emptySubscribe = () => () => {};
function useIsHydrated() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * Оболонка застосунку:
 * 1. Якщо користувач новий — показує повноцінне вікно онбордингу/входу (не модальне, перед відкриттям додатку).
 * 2. Після проходження — відкриває робочий простір із миттєвим перемиканням вкладок (0 мс).
 */
export function AppShell({ children }: { children?: ReactNode }) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const isHydrated = useIsHydrated();

  const activeTab = useUiStore((state) => state.activeTab);
  const setActiveTab = useUiStore((state) => state.setActiveTab);
  const setAuthEmail = useUiStore((state) => state.setAuthEmail);
  const setAuthUid = useUiStore((state) => state.setAuthUid);
  const onboardingGateOpen = useUiStore((state) => state.onboardingGateOpen);
  const openOnboardingGate = useUiStore((state) => state.openOnboardingGate);
  const closeOnboardingGate = useUiStore((state) => state.closeOnboardingGate);

  useEffect(() => {
    if (isFirebaseConfigured()) {
      const unsubscribe = subscribeAuthState((user) => {
        setActiveFirebaseUser(user?.uid ?? null);
        setAuthUid(user?.uid ?? null);
        setAuthEmail(user?.email ?? null);
        void queryClient.resetQueries();

        if (user) {
          try {
            window.localStorage.setItem(WELCOME_STORAGE_KEY, "true");
          } catch {
            // Ігноруємо обмеження localStorage
          }
        } else {
          const hasSeen = window.localStorage.getItem(WELCOME_STORAGE_KEY);
          if (!hasSeen) {
            openOnboardingGate();
          }
        }
      });
      return unsubscribe;
    }

    const savedEmail = readActiveEmail();
    if (savedEmail) {
      setAuthEmail(savedEmail);
    }
    const hasSeen = window.localStorage.getItem(WELCOME_STORAGE_KEY);
    if (!hasSeen && !savedEmail) {
      openOnboardingGate();
    }
    return undefined;
  }, [queryClient, setAuthEmail, setAuthUid, openOnboardingGate]);

  useEffect(() => {
    setActiveTab(pathToTab(pathname), false);
  }, [pathname, setActiveTab]);

  useEffect(() => {
    const onPopState = () => {
      setActiveTab(pathToTab(window.location.pathname), false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [setActiveTab]);

  // Повноцінне перед-екранне вікно онбордингу/реєстрації для нових користувачів
  if (isHydrated && onboardingGateOpen) {
    return (
      <div className="min-h-dvh">
        <OnboardingGateScreen onComplete={closeOnboardingGate} />
        <Toaster />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg md:pl-56">
      <Sidebar />
      <main className="mx-auto w-full max-w-5xl px-4 pb-[calc(7.5rem+var(--safe-bottom))] pt-[calc(1rem+var(--safe-top))] md:px-8 md:pb-14 md:pt-8">
        {activeTab === "home" ? <DashboardScreen /> : null}
        {activeTab === "diary" ? <DiaryScreen /> : null}
        {activeTab === "chat" ? <AiChatScreen /> : null}
        {activeTab === "progress" ? <ProgressScreen /> : null}
        {activeTab === "profile" ? <ProfileScreen /> : null}
        <div className="hidden">{children}</div>
      </main>
      <BottomNav />
      <AddFoodSheet />
      <AuthSheet />
      <PaywallSheet />
      <Toaster />
    </div>
  );
}

