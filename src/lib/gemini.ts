import { FOODS } from "@/data/foods";
import { type ParsedMealItem } from "@/lib/ai-food-parser";
import { nutritionForGrams } from "@/lib/nutrition";
import { createId } from "@/services/storage";
import type { Food } from "@/types/domain";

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
 * Викликає серверний AI-проксі `/api/ai/generate` (Cloudflare Worker).
 * Ключ Gemini зберігається лише на сервері та повністю прихований від користувачів.
 */
export async function callVitalioAi(body: {
  systemInstruction?: Record<string, unknown>;
  contents: Array<Record<string, unknown>>;
  generationConfig?: Record<string, unknown>;
  tier?: "pro" | "fast";
}): Promise<string> {
  const response = await fetch("/api/ai/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let serverError = "";
    try {
      const errJson = (await response.json()) as { error?: string | { message?: string } };
      serverError =
        typeof errJson.error === "string"
          ? errJson.error
          : (errJson.error?.message ?? "");
    } catch {
      // Ігноруємо помилку парсингу
    }
    if (response.status === 429) {
      throw new Error("Зараз багато запитів до AI. Спробуйте через хвилину.");
    }
    throw new Error(serverError || `AI тимчасово недоступний (${response.status})`);
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  return rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/**
 * Аналізує текстовий опис страви та/або фото тарілки через вбудований серверний Gemini AI.
 * Вміє як підбирати точні продукти з каталогу Vitalio, так і оцінювати КБЖВ будь-яких
 * складних або ресторанних страв (борщ, суші, шаурма, випічка, етикетки).
 */
export async function analyzeMealWithGemini(params: {
  text?: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<GeminiMealAnalysisResult> {
  const { text, imageBase64, mimeType } = params;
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

  const cleaned = await callVitalioAi({
    contents: [{ parts }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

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
    summary: parsed.summary?.trim() || text?.trim() || "Розпізнано через Vitalio AI",
    items,
  };
}
