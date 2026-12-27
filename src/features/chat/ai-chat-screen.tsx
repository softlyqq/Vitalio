"use client";

import {
  ArrowUp,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DashboardSkeleton } from "@/features/dashboard/components/dashboard-skeleton";
import { useTargets, useToday } from "@/hooks/use-app-data";
import { useAddEntriesBatch, useDayLog } from "@/hooks/use-diary";
import { useT } from "@/i18n";
import {
  sendAiChatMessage,
  type AiChatMessage,
  type ChatSuggestedMeal,
} from "@/lib/ai-chat";
import { cn } from "@/lib/cn";
import { addDays } from "@/lib/date";
import { sumNutrition } from "@/lib/nutrition";
import { services } from "@/services";
import { createId } from "@/services/storage";
import { applyDayCycleToTargets, useUiStore } from "@/stores/ui-store";
import type { ISODate } from "@/types/domain";

const CHAT_STORAGE_KEY = "vitalio:ai-chat:v1";

const QUICK_PROMPTS = [
  "Підбери вечерю під мій залишок КБЖВ",
  "Розбери мій сьогоднішній раціон",
  "Чим швидко добрати білок без зайвих жирів?",
  "Склади ідею сніданку на завтра",
] as const;

function loadStoredChat(): AiChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AiChatMessage[]).slice(-30) : [];
  } catch {
    return [];
  }
}

function saveStoredChat(messages: readonly AiChatMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    const compact = messages.slice(-30).map((m) => ({
      ...m,
      imagePreview: undefined, // Не забиваємо localStorage base64-картинками
    }));
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ігноруємо обмеження localStorage
  }
}

export function AiChatScreen() {
  const today = useToday();
  const selectedDate = useUiStore((state) => state.selectedDate);
  if (!today) return <DashboardSkeleton />;
  return <AiChatWorkspace date={selectedDate ?? today} />;
}

function AiChatWorkspace({ date }: { date: ISODate }) {
  const t = useT();
  const dayCycleMode = useUiStore((state) => state.dayCycleMode);
  const pushToast = useUiStore((state) => state.pushToast);

  const { profile, targets: baseTargets } = useTargets();
  const day = useDayLog(date);
  const addBatch = useAddEntriesBatch();

  const [messages, setMessages] = useState<AiChatMessage[]>(() => loadStoredChat());
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const entries = day.data?.entries;
  const consumed = useMemo(
    () => sumNutrition((entries ?? []).map((e) => e.nutrition)),
    [entries],
  );

  // Збираємо назви продуктів за останні 3 дні, щоб AI не повторював одні й ті ж страви
  const recentFoodNames = useMemo(() => {
    const names = new Set<string>();
    for (let i = 0; i <= 3; i++) {
      const log = services.diary.getDaySync(addDays(date, -i));
      for (const e of log.entries) {
        names.add(e.name.replace(/\s*\([^)]*\)/g, "").trim());
      }
    }
    return Array.from(names);
  }, [date]);

  useEffect(() => {
    saveStoredChat(messages);
  }, [messages]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  if (!profile || !baseTargets || !day.data) return <DashboardSkeleton />;

  const targets = applyDayCycleToTargets(baseTargets, dayCycleMode);
  const remaining = {
    kcal: Math.round(targets.kcal + day.data.burnedKcal - consumed.kcal),
    protein: Math.round(targets.protein - consumed.protein),
    fat: Math.round(targets.fat - consumed.fat),
    carbs: Math.round(targets.carbs - consumed.carbs),
  };

  const handlePhotoPick = async (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    const dataUrl = await new Promise<string>((resolve) => {
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.readAsDataURL(file);
    });
    if (!dataUrl.includes(",")) return;
    setPendingPhoto({
      dataUrl,
      base64: dataUrl.split(",")[1] ?? "",
      mimeType: file.type || "image/jpeg",
      name: file.name,
    });
  };

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    const photo = overrideText ? null : pendingPhoto;
    if ((!text && !photo) || sending) return;

    const userMsg: AiChatMessage = {
      id: createId(),
      role: "user",
      text: text || "Проаналізуй це фото страви",
      createdAt: new Date().toISOString(),
      ...(photo ? { imagePreview: photo.dataUrl } : {}),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) {
      setInput("");
      setPendingPhoto(null);
    }
    setSending(true);

    try {
      const response = await sendAiChatMessage({
        history: messages,
        userText: userMsg.text,
        imageBase64: photo?.base64,
        mimeType: photo?.mimeType,
        profile,
        targets,
        consumed,
        burnedKcal: day.data.burnedKcal,
        waterMl: day.data.waterMl,
        todayEntries: day.data.entries,
        recentFoodNames,
      });

      const assistantMsg: AiChatMessage = {
        id: createId(),
        role: "assistant",
        text: response.reply,
        createdAt: new Date().toISOString(),
        ...(response.suggestedMeal ? { suggestedMeal: response.suggestedMeal } : {}),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : "Не вдалося отримати відповідь від AI.";
      setMessages((prev) => [
        ...prev,
        {
          id: createId(),
          role: "assistant",
          text: errText,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleLogSuggestedMeal = (messageId: string, meal: ChatSuggestedMeal) => {
    addBatch.mutate(
      {
        date,
        meal: meal.mealType,
        items: meal.items.map((item) => ({ food: item.food, grams: item.grams })),
      },
      {
        onSuccess: () => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === messageId && m.suggestedMeal
                ? { ...m, suggestedMeal: { ...m.suggestedMeal, logged: true } }
                : m,
            ),
          );
          pushToast(`«${meal.title}» додано у «${t.meals[meal.mealType]}»`);
        },
      },
    );
  };

  const handleClear = () => {
    setMessages([]);
    saveStoredChat([]);
  };

  return (
    <div className="flex h-[calc(100dvh-9.5rem)] flex-col md:h-[calc(100dvh-4.5rem)]">
      {/* Шапка чату + живий залишок КБЖВ */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            AI Нутриціолог
          </h1>
          <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
            Залишок: {remaining.kcal} ккал · Б {remaining.protein}г · Ж {remaining.fat}г · В {remaining.carbs}г
          </p>
        </div>

        {messages.length > 0 ? (
          <Button variant="ghost" size="sm" onClick={handleClear}>
            <Trash2 className="size-3.5" aria-hidden="true" />
            <span>Очистити</span>
          </Button>
        ) : null}
      </header>

      {/* Стрічка повідомлень */}
      <div className="no-scrollbar flex-1 overflow-y-auto py-5">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-lg flex-col gap-6 pt-6 sm:pt-12">
            <div>
              <p className="text-base font-medium text-ink">
                Чим допомогти з раціоном сьогодні?
              </p>
              <p className="mt-1 text-sm text-muted">
                Я бачу твій профіль, сьогоднішні записи та залишок КБЖВ. Щоразу підбираю різні страви без повторів.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="rounded-card border border-line bg-surface p-3.5 text-left text-xs font-medium text-ink transition-colors hover:bg-raised"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col gap-2.5",
                  msg.role === "user" ? "items-end" : "items-start",
                )}
              >
                {msg.imagePreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={msg.imagePreview}
                    alt="Завантажене фото"
                    className="max-h-52 rounded-card border border-line object-cover"
                  />
                ) : null}

                <div
                  className={cn(
                    "max-w-[88%] whitespace-pre-wrap text-sm leading-relaxed",
                    msg.role === "user"
                      ? "rounded-card border border-line bg-raised px-4 py-2.5 text-ink"
                      : "text-ink",
                  )}
                >
                  {msg.text}
                </div>

                {msg.suggestedMeal ? (
                  <div className="w-full max-w-lg rounded-card border border-line bg-surface p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-wider text-muted">
                          {t.meals[msg.suggestedMeal.mealType]}
                        </p>
                        <h3 className="mt-0.5 text-sm font-semibold text-ink">
                          {msg.suggestedMeal.title}
                        </h3>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold text-ink tabular-nums">
                        {msg.suggestedMeal.total.kcal} ккал
                      </span>
                    </div>

                    <p className="mt-1 font-mono text-xs text-muted tabular-nums">
                      Б {msg.suggestedMeal.total.protein}г · Ж {msg.suggestedMeal.total.fat}г · В{" "}
                      {msg.suggestedMeal.total.carbs}г
                    </p>

                    <ul className="mt-3 divide-y divide-line border-t border-line text-xs">
                      {msg.suggestedMeal.items.map((item) => (
                        <li
                          key={item.food.id}
                          className="flex items-center justify-between gap-2 py-2"
                        >
                          <span className="text-ink">{item.food.name}</span>
                          <span className="shrink-0 font-mono text-muted tabular-nums">
                            {item.grams} г · {item.nutrition.kcal} ккал
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                      <Button
                        variant={msg.suggestedMeal.logged ? "secondary" : "primary"}
                        size="sm"
                        disabled={msg.suggestedMeal.logged || addBatch.isPending}
                        onClick={() => handleLogSuggestedMeal(msg.id, msg.suggestedMeal!)}
                      >
                        {msg.suggestedMeal.logged ? (
                          <>
                            <Check className="size-3.5" aria-hidden="true" />
                            <span>Додано в щоденник</span>
                          </>
                        ) : (
                          <>
                            <Plus className="size-3.5" aria-hidden="true" />
                            <span>Додати в щоденник</span>
                          </>
                        )}
                      </Button>

                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={sending}
                        onClick={() =>
                          void sendMessage(
                            `Запропонуй зовсім інший варіант на ${t.meals[msg.suggestedMeal!.mealType].toLowerCase()}, без повтору «${msg.suggestedMeal!.title}» і з іншим білком`,
                          )
                        }
                      >
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                        <span>Інший варіант</span>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))}

            {sending ? (
              <div className="flex items-center gap-2 text-xs text-muted">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                <span>Підбираю відповідь...</span>
              </div>
            ) : null}

            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Нижня панель вводу */}
      <div className="border-t border-line pt-3">
        <div className="mx-auto max-w-2xl">
          {pendingPhoto ? (
            <div className="mb-2 flex items-center gap-2.5 rounded-control border border-line bg-surface p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pendingPhoto.dataUrl}
                alt="Попередній перегляд"
                className="size-10 rounded-md object-cover"
              />
              <span className="min-w-0 flex-1 truncate text-xs text-muted">{pendingPhoto.name}</span>
              <button
                type="button"
                onClick={() => setPendingPhoto(null)}
                aria-label="Прибрати фото"
                className="grid size-7 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 rounded-card border border-line bg-surface p-1.5 focus-within:border-line-strong"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handlePhotoPick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Додати фото страви або холодильника"
              className="grid size-9 shrink-0 place-items-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink"
            >
              <ImagePlus className="size-4" aria-hidden="true" />
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Напиши запитання, «підбери вечерю» або додай фото..."
              aria-label="Повідомлення для AI-нутриціолога"
              className="h-9 flex-1 bg-transparent px-1 text-sm text-ink outline-none placeholder:text-subtle"
            />

            <button
              type="submit"
              disabled={sending || (!input.trim() && !pendingPhoto)}
              aria-label="Надіслати"
              className="grid size-9 shrink-0 place-items-center rounded-control bg-brand-strong text-on-brand transition-opacity hover:opacity-90 disabled:opacity-35"
            >
              <ArrowUp className="size-4" strokeWidth={2.2} aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
