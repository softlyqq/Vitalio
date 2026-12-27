import { callVitalioAi } from "@/lib/gemini";
import { nutritionForGrams, sumNutrition } from "@/lib/nutrition";
import { createId } from "@/services/storage";
import type {
  DailyTargets,
  Food,
  FoodEntry,
  MealType,
  Nutrition,
  UserProfile,
} from "@/types/domain";

export interface ChatSuggestedMealItem {
  food: Food;
  grams: number;
  nutrition: Nutrition;
}

export interface ChatSuggestedMeal {
  id: string;
  title: string;
  mealType: MealType;
  items: ChatSuggestedMealItem[];
  total: Nutrition;
  logged?: boolean;
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  imagePreview?: string;
  suggestedMeal?: ChatSuggestedMeal;
}

const CULINARY_STYLES = [
  "середземноморська кухня (запечене філе, оливкова олія, оливки, томати, трави)",
  "азійський вок або теплий боул (соєвий соус, імбир, кунжут, рис або локшина)",
  "сучасна українська домашня кухня (тушковане м'ясо, гречка/картопля, квашені або свіжі овочі)",
  "скандинавський мінімалізм (риба, яйця, цільнозерновий хліб, авокадо, зелень)",
  "мексиканський стиль (боул або тортилья, квасоля/кукурудза, курка або яловичина, сальса)",
  "швидка вечеря за 7 хвилин без довгого готування (сир/яйця/тунець/омлет/тост)",
  "теплий високобілковий салат з грильованим білком та хрусткими овочами",
  "білковий крем-суп або легке рагу на пательні",
  "італійський стиль (паста аль денте або різотто з морепродуктами / індичкою та пармезаном)",
  "близькосхідний стиль (нут/хумус, індичка або яловичина, печені овочі, йогуртовий соус)",
] as const;

const PROTEIN_ANCHORS = [
  "лосось або форель",
  "філе індички",
  "телятина або нежирна яловичина",
  "креветки або кальмари",
  "біла риба (хек, дорадо або тріска)",
  "тунець у власному соку або скумбрія",
  "куряче стегно без шкіри або філе",
  "кисломолочний сир, яйця або рікотта",
  "тофу, темпе або червона сочевиця",
] as const;

function pickFreshDirection(avoidText: string): { style: string; protein: string } {
  const lowerAvoid = avoidText.toLocaleLowerCase("uk-UA");
  const freshProteins = PROTEIN_ANCHORS.filter((p) => {
    const firstWord = p.split(" ")[0] ?? "";
    return !lowerAvoid.includes(firstWord.slice(0, 4));
  });
  const proteinPool = freshProteins.length > 0 ? freshProteins : [...PROTEIN_ANCHORS];
  const protein = proteinPool[Math.floor(Math.random() * proteinPool.length)]!;
  const style = CULINARY_STYLES[Math.floor(Math.random() * CULINARY_STYLES.length)]!;
  return { style, protein };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

interface RawSuggestedItem {
  name?: string;
  grams?: number;
  kcalPer100g?: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbsPer100g?: number;
}

interface RawChatPayload {
  reply?: string;
  suggestedMeal?: {
    title?: string;
    mealType?: MealType;
    items?: RawSuggestedItem[];
  } | null;
}

export async function sendAiChatMessage(params: {
  history: readonly AiChatMessage[];
  userText: string;
  imageBase64?: string;
  mimeType?: string;
  profile: UserProfile;
  targets: DailyTargets;
  consumed: Nutrition;
  burnedKcal: number;
  waterMl: number;
  todayEntries: readonly FoodEntry[];
  recentFoodNames: readonly string[];
}): Promise<{ reply: string; suggestedMeal?: ChatSuggestedMeal }> {
  const {
    history,
    userText,
    imageBase64,
    mimeType,
    profile,
    targets,
    consumed,
    burnedKcal,
    waterMl,
    todayEntries,
    recentFoodNames,
  } = params;

  const remaining: Nutrition = {
    kcal: Math.round(targets.kcal + burnedKcal - consumed.kcal),
    protein: Math.round(targets.protein - consumed.protein),
    fat: Math.round(targets.fat - consumed.fat),
    carbs: Math.round(targets.carbs - consumed.carbs),
  };

  const previouslySuggestedTitles = history
    .filter((m) => m.role === "assistant" && m.suggestedMeal?.title)
    .map((m) => m.suggestedMeal!.title);

  const avoidContext = [...recentFoodNames, ...previouslySuggestedTitles].join(", ");
  const fresh = pickFreshDirection(avoidContext);

  const todaySummary =
    todayEntries.length > 0
      ? todayEntries
          .map((e) => `${e.name} (${e.grams}г, ${e.nutrition.kcal} ккал, Б${e.nutrition.protein})`)
          .join("; ")
      : "ще нічого не записано";

  const goalLabel =
    profile.goal === "lose"
      ? "схуднення (дефіцит)"
      : profile.goal === "gain"
        ? "набір м'язової маси (профіцит)"
        : "підтримка ваги";

  const systemPrompt = [
    "Ти — персональний AI-нутриціолог у застосунку Vitalio. Відповідай українською мовою, лаконічно, по суті, БЕЗ емоджі та БЕЗ зайвої води.",
    "",
    "ДАНІ КОРИСТУВАЧА НА СЬОГОДНІ:",
    `- Ім'я: ${profile.name}, ціль: ${goalLabel}, вага: ${profile.weightKg} кг (цільова: ${profile.targetWeightKg ?? profile.weightKg} кг).`,
    `- Денна норма: ${targets.kcal} ккал (Б ${targets.protein}г, Ж ${targets.fat}г, В ${targets.carbs}г, Вода ${targets.waterMl} мл).`,
    `- З'їдено сьогодні: ${Math.round(consumed.kcal)} ккал (Б ${Math.round(consumed.protein)}г, Ж ${Math.round(consumed.fat)}г, В ${Math.round(consumed.carbs)}г). Активність: +${burnedKcal} ккал. Вода: ${waterMl} мл.`,
    `- Залишилось до норми: ${remaining.kcal} ккал (Б ${remaining.protein}г, Ж ${remaining.fat}г, В ${remaining.carbs}г).`,
    `- Сьогодні в щоденнику: ${todaySummary}.`,
    previouslySuggestedTitles.length > 0
      ? `- ВЖЕ ЗАПРОПОНОВАНІ ТОБОЮ РАНІШЕ СТРАВИ (КАТЕГОРИЧНО НЕ ПОВТОРЮЙ ЇХ): ${previouslySuggestedTitles.join(" | ")}.`
      : "",
    recentFoodNames.length > 0
      ? `- Продукти, які користувач уже часто їв останніми днями (уникай повторів): ${recentFoodNames.slice(0, 15).join(", ")}.`
      : "",
    "",
    "ПРАВИЛО РІЗНОМАНІТНОСТІ:",
    `Якщо користувач просить підібрати страву/вечерю/обід/сніданок або «інший варіант» — ОБОВ'ЯЗКОВО запропонуй свіжу ідею, не повторюючи попередні страви. Для цього запиту надихайся напрямком: [${fresh.style}] та білковою основою [${fresh.protein}] (якщо користувач сам не вказав конкретні продукти).`,
    "Підганяй грамовку так, щоб вона реально вписувалась у залишок КБЖВ користувача.",
    "",
    "ФОРМАТ ВІДПОВІДІ — ТІЛЬКИ ВАЛІДНИЙ JSON БЕЗ MARKDOWN:",
    '{"reply":"твоя коротка, чітка відповідь українською (2–5 речень, можна короткий рецепт приготування, без емоджі)","suggestedMeal":null}',
    'Якщо ти пропонуєш конкретну страву АБО користувач описав/сфотографував їжу, яку хоче записати — заповни `suggestedMeal`:',
    '{"reply":"...","suggestedMeal":{"title":"Назва страви","mealType":"breakfast|lunch|dinner|snack","items":[{"name":"Назва інгредієнта","grams":150,"kcalPer100g":165,"proteinPer100g":31,"fatPer100g":3.6,"carbsPer100g":0}]}}',
  ]
    .filter(Boolean)
    .join("\n");

  const contents: Array<Record<string, unknown>> = [];
  const recentHistory = history.slice(-10);
  for (const msg of recentHistory) {
    contents.push({
      role: msg.role === "user" ? "user" : "model",
      parts: [
        {
          text:
            msg.role === "assistant" && msg.suggestedMeal
              ? `${msg.text} [Запропонована страва: ${msg.suggestedMeal.title}]`
              : msg.text,
        },
      ],
    });
  }

  const userParts: Array<Record<string, unknown>> = [
    { text: userText.trim() || "Проаналізуй це фото страви та порахуй КБЖВ." },
  ];
  if (imageBase64) {
    userParts.push({
      inline_data: {
        mime_type: mimeType || "image/jpeg",
        data: imageBase64,
      },
    });
  }
  contents.push({ role: "user", parts: userParts });

  const raw = await callVitalioAi({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.85,
    },
    tier: "pro",
  });

  const parsed = JSON.parse(raw) as RawChatPayload;
  const reply = parsed.reply?.trim() || "Готово. Подивись варіант нижче.";

  let suggestedMeal: ChatSuggestedMeal | undefined;
  if (parsed.suggestedMeal && Array.isArray(parsed.suggestedMeal.items) && parsed.suggestedMeal.items.length > 0) {
    const validMealTypes: readonly MealType[] = ["breakfast", "lunch", "dinner", "snack"];
    const mealType: MealType = validMealTypes.includes(parsed.suggestedMeal.mealType as MealType)
      ? (parsed.suggestedMeal.mealType as MealType)
      : "dinner";

    const items: ChatSuggestedMealItem[] = [];
    for (const rawItem of parsed.suggestedMeal.items) {
      const name = (rawItem.name ?? "").trim();
      if (!name) continue;
      const grams = Math.round(clamp(Number(rawItem.grams) || 100, 5, 2000));
      const per100g: Nutrition = {
        kcal: Math.round(clamp(Number(rawItem.kcalPer100g) || 120, 0, 900)),
        protein: Math.round(clamp(Number(rawItem.proteinPer100g) || 0, 0, 100) * 10) / 10,
        fat: Math.round(clamp(Number(rawItem.fatPer100g) || 0, 0, 100) * 10) / 10,
        carbs: Math.round(clamp(Number(rawItem.carbsPer100g) || 0, 0, 100) * 10) / 10,
      };
      const food: Food = {
        id: `ai-chat-${createId()}`,
        name,
        category: "dishes",
        per100g,
        servings: [{ label: "1 порція", grams }],
        isCustom: true,
      };
      items.push({
        food,
        grams,
        nutrition: nutritionForGrams(food, grams),
      });
    }

    if (items.length > 0) {
      suggestedMeal = {
        id: createId(),
        title: parsed.suggestedMeal.title?.trim() || "Запропонована страва",
        mealType,
        items,
        total: sumNutrition(items.map((i) => i.nutrition)),
      };
    }
  }

  return { reply, suggestedMeal };
}
