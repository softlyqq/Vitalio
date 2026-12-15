import { FOODS } from "@/data/foods";
import { type ParsedMealItem } from "@/lib/ai-food-parser";
import { nutritionForGrams } from "@/lib/nutrition";
import { createId } from "@/services/storage";
import type { Food } from "@/types/domain";

export const GEMINI_KEY_STORAGE = "vitalio:gemini-key:v1";
const LEGACY_GEMINI_KEY_STORAGE = "vitalio:gemini-api-key";
const GEMINI_MODEL = "gemini-2.5-flash";

/**
 * Повертає активний Gemini API ключ:
 * 1) локально збережений ключ користувача;
 * 2) або змінну середовища `NEXT_PUBLIC_GEMINI_API_KEY` (якщо задана на хостингу).
 */
export function getGeminiApiKey(): string {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(GEMINI_KEY_STORAGE)?.trim();
      if (stored) return stored;
      const legacy = window.localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE)?.trim();
      if (legacy) {
        window.localStorage.setItem(GEMINI_KEY_STORAGE, legacy);
        return legacy;
      }
    } catch {
      // Ігноруємо обмеження localStorage
    }
  }
  return (process.env.NEXT_PUBLIC_GEMINI_API_KEY ?? "").trim();
}

export function saveGeminiApiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const clean = key.trim();
    if (clean) {
      window.localStorage.setItem(GEMINI_KEY_STORAGE, clean);
      window.localStorage.setItem(LEGACY_GEMINI_KEY_STORAGE, clean);
    } else {
      window.localStorage.removeItem(GEMINI_KEY_STORAGE);
      window.localStorage.removeItem(LEGACY_GEMINI_KEY_STORAGE);
    }
  } catch {
    // Ігноруємо обмеження localStorage
  }
}

export interface GeminiMealAnalysisResult {
  summary: string;
  items: ParsedMealItem[];
}

interface RawGeminiItem {
  foodId?: string | null;
  name?: string;
  grams?: number;
  kcalPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbsPer100g?: number;
  note?: string;
}

interface RawGeminiPayload {
  summary?: string;
  items?: RawGeminiItem[];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Аналізує текстовий опис страви та/або фото тарілки через Google Gemini 2.5 Flash.
 * Вміє як підбирати точні продукти з каталогу Vitalio, так і оцінювати КБЖВ будь-яких
 * складних або ресторанних страв (борщ, суші, шаурма, випічка, етикетки).
 */
export async function analyzeMealWithGemini(params: {
  apiKey: string;
  text?: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<GeminiMealAnalysisResult> {
  const { apiKey, text, imageBase64, mimeType } = params;
  const catalogHint = FOODS.slice(0, 70)
    .map((f) => `${f.id}:${f.name}`)
    .join(", ");

  const instruction = [
    "Ти професійний спортивний нутриціолог. Проаналізуй страву (за текстом та/або фото).",
    "Розбий її на окремі інгредієнти або готові позиції з реалістичною вагою в грамах.",
    "Якщо продукт є у базовому каталозі Vitalio, вкажи його `foodId`.",
    "Якщо страви/продукту немає в каталозі (наприклад, борщ, суші, шаурма, чізкейк, капучино) — залиш `foodId: null` і вкажи точні `name` (українською), `grams` та КБЖВ на 100 г (`kcalPer100g`, `proteinPer100g`, `fatPer100g`, `carbsPer100g`).",
    `Частина каталогу (id:назва): [${catalogHint}]`,
    'Поверни ТІЛЬКИ валідний JSON без markdown-обгорток формату: {"summary":"короткий опис страви українською","items":[{"foodId":null,"name":"Назва продукту","grams":150,"kcalPer100g":165,"proteinPer100g":31,"fatPer100g":3.6,"carbsPer100g":0,"note":"1 порція"}]}',
  ].join("\n");

  const parts: Array<Record<string, unknown>> = [{ text: instruction }];
  if (text && text.trim()) {
    parts.push({ text: `Опис від користувача: "${text.trim()}"` });
  }
  if (imageBase64) {
    parts.push({
      inline_data: {
        mime_type: mimeType || "image/jpeg",
        data: imageBase64,
      },
    });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    },
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    if (response.status === 400 || response.status === 403) {
      throw new Error("Невірний або обмежений ключ Gemini API. Перевірте ключ у Google AI Studio.");
    }
    if (response.status === 429) {
      throw new Error("Перевищено безкоштовний ліміт запитів Gemini. Зачекайте хвилину.");
    }
    throw new Error(`Помилка Gemini API (${response.status})${errText ? "" : ""}`);
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned) as RawGeminiPayload;
  const items: ParsedMealItem[] = [];

  for (const entry of parsed.items ?? []) {
    const grams = Math.round(clamp(Number(entry.grams) || 100, 5, 2500));
    const catalogMatch = entry.foodId ? FOODS.find((f) => f.id === entry.foodId) : undefined;

    if (catalogMatch) {
      items.push({
        food: catalogMatch,
        grams,
        label: entry.note ? `${grams} г (${entry.note})` : `${grams} г`,
        nutrition: nutritionForGrams(catalogMatch, grams),
      });
      continue;
    }

    const name = (entry.name ?? "").trim();
    if (!name) continue;

    const kcal = Math.round(clamp(Number(entry.kcalPer100g) || 120, 0, 900));
    const protein = Math.round(clamp(Number(entry.proteinPer100g) || 0, 0, 100) * 10) / 10;
    const fat = Math.round(clamp(Number(entry.fatPer100g) || 0, 0, 100) * 10) / 10;
    const carbs = Math.round(clamp(Number(entry.carbsPer100g) || 0, 0, 100) * 10) / 10;

    const syntheticFood: Food = {
      id: `ai-${createId()}`,
      name,
      category: "dishes",
      per100g: { kcal, protein, fat, carbs },
      servings: [{ label: entry.note?.trim() || "1 порція", grams }],
      isCustom: true,
    };

    items.push({
      food: syntheticFood,
      grams,
      label: entry.note ? `${grams} г (${entry.note})` : `${grams} г · AI`,
      nutrition: nutritionForGrams(syntheticFood, grams),
    });
  }

  return {
    summary: parsed.summary?.trim() || text?.trim() || "Розпізнано через Gemini AI",
    items,
  };
}
