import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { FOODS } from "@/data/foods";
import { dateRange, todayISO } from "@/lib/date";
import { EMPTY_NUTRITION, nutritionForGrams, sumNutrition } from "@/lib/nutrition";
import { createDemoDiary } from "@/services/diary/demo-seed";
import type { DiaryRepository } from "@/services/ports";
import { createId } from "@/services/storage";
import type {
  DayLog,
  DaySummary,
  FoodEntry,
  ISODate,
  Macros,
  MealComboItem,
  MealType,
  NewFoodEntry,
} from "@/types/domain";

const MAX_WATER_ML = 10_000;
const MAX_BURNED_KCAL = 10_000;
const MAX_CAFFEINE_MG = 1_500;

const emptyDay = (date: ISODate): DayLog => ({
  date,
  entries: [],
  waterMl: 0,
  burnedKcal: 0,
  caffeineMg: 0,
});

function normalizeDay(date: ISODate, raw: Partial<DayLog> | undefined): DayLog {
  if (!raw) return emptyDay(date);
  return {
    date,
    entries: Array.isArray(raw.entries) ? raw.entries : [],
    waterMl: typeof raw.waterMl === "number" ? raw.waterMl : 0,
    burnedKcal: typeof raw.burnedKcal === "number" ? raw.burnedKcal : 0,
    caffeineMg: typeof raw.caffeineMg === "number" ? raw.caffeineMg : 0,
  };
}

/**
 * Хмарна реалізація `DiaryRepository` поверх Cloud Firestore (`users/{uid}/days/{YYYY-MM-DD}`).
 * Підтримує миттєвий in-memory кеш для оптимістичних оновлень інтерфейсу.
 */
export class FirestoreDiaryRepository implements DiaryRepository {
  private readonly daysCache = new Map<ISODate, DayLog>();

  constructor(
    private readonly db: Firestore,
    private readonly uid: string,
  ) {}

  private dayRef(date: ISODate) {
    return doc(this.db, "users", this.uid, "days", date);
  }

  private daysCol() {
    return collection(this.db, "users", this.uid, "days");
  }

  private async ensureDay(date: ISODate): Promise<DayLog> {
    const cached = this.daysCache.get(date);
    if (cached) return cached;
    return this.getDay(date);
  }

  private async persistDay(day: DayLog): Promise<void> {
    this.daysCache.set(day.date, day);
    await setDoc(this.dayRef(day.date), day);
  }

  getDaySync(date: ISODate): DayLog {
    return this.daysCache.get(date) ?? emptyDay(date);
  }

  async getDay(date: ISODate): Promise<DayLog> {
    const snap = await getDoc(this.dayRef(date));
    const day = snap.exists()
      ? normalizeDay(date, snap.data() as Partial<DayLog>)
      : emptyDay(date);
    this.daysCache.set(date, day);
    return day;
  }

  async addEntry(input: NewFoodEntry): Promise<FoodEntry> {
    const day = await this.ensureDay(input.date);
    const entry: FoodEntry = {
      id: createId(),
      date: input.date,
      meal: input.meal,
      foodId: input.food.id,
      name: input.food.name,
      grams: input.grams,
      nutrition: nutritionForGrams(input.food, input.grams),
      createdAt: new Date().toISOString(),
    };
    await this.persistDay({ ...day, entries: [...day.entries, entry] });
    return entry;
  }

  async addComboEntries(
    date: ISODate,
    meal: MealType,
    items: readonly MealComboItem[],
  ): Promise<FoodEntry[]> {
    const day = await this.ensureDay(date);
    const now = new Date().toISOString();
    const added: FoodEntry[] = items.map((item) => ({
      id: createId(),
      date,
      meal,
      foodId: item.foodId,
      name: item.name,
      grams: item.grams,
      nutrition: item.nutrition,
      createdAt: now,
    }));
    await this.persistDay({ ...day, entries: [...day.entries, ...added] });
    return added;
  }

  async addQuickCalories(
    date: ISODate,
    meal: MealType,
    title: string,
    kcal: number,
    macros?: Partial<Macros>,
  ): Promise<FoodEntry> {
    const day = await this.ensureDay(date);
    const cleanKcal = Math.max(10, Math.round(kcal));
    const protein = macros?.protein ?? Math.round((cleanKcal * 0.25) / 4);
    const fat = macros?.fat ?? Math.round((cleanKcal * 0.3) / 9);
    const carbs = macros?.carbs ?? Math.round((cleanKcal * 0.45) / 4);
    const entry: FoodEntry = {
      id: createId(),
      date,
      meal,
      foodId: `quick-${createId()}`,
      name: title.trim() || "Швидкий запис",
      grams: 100,
      nutrition: { kcal: cleanKcal, protein, fat, carbs },
      createdAt: new Date().toISOString(),
    };
    await this.persistDay({ ...day, entries: [...day.entries, entry] });
    return entry;
  }

  async updateEntryGrams(date: ISODate, entryId: string, grams: number): Promise<FoodEntry | null> {
    const day = await this.ensureDay(date);
    const clampedGrams = Math.min(3000, Math.max(5, Math.round(grams)));
    let updatedEntry: FoodEntry | null = null;

    const nextEntries = day.entries.map((entry) => {
      if (entry.id !== entryId) return entry;
      const catalogFood = FOODS.find((food) => food.id === entry.foodId);
      const nextNutrition = catalogFood
        ? nutritionForGrams(catalogFood, clampedGrams)
        : {
            kcal: Math.round((entry.nutrition.kcal * clampedGrams) / Math.max(1, entry.grams)),
            protein:
              Math.round(((entry.nutrition.protein * clampedGrams) / Math.max(1, entry.grams)) * 10) /
              10,
            fat:
              Math.round(((entry.nutrition.fat * clampedGrams) / Math.max(1, entry.grams)) * 10) / 10,
            carbs:
              Math.round(((entry.nutrition.carbs * clampedGrams) / Math.max(1, entry.grams)) * 10) /
              10,
          };
      updatedEntry = {
        ...entry,
        grams: clampedGrams,
        nutrition: nextNutrition,
      };
      return updatedEntry;
    });

    if (!updatedEntry) return null;
    await this.persistDay({ ...day, entries: nextEntries });
    return updatedEntry;
  }

  async removeEntry(date: ISODate, entryId: string): Promise<void> {
    const day = await this.ensureDay(date);
    await this.persistDay({
      ...day,
      entries: day.entries.filter((entry) => entry.id !== entryId),
    });
  }

  async addWater(date: ISODate, deltaMl: number): Promise<number> {
    const day = await this.ensureDay(date);
    const waterMl = Math.min(MAX_WATER_ML, Math.max(0, day.waterMl + deltaMl));
    await this.persistDay({ ...day, waterMl });
    return waterMl;
  }

  async addCaffeine(date: ISODate, deltaMg: number): Promise<number> {
    const day = await this.ensureDay(date);
    const current = day.caffeineMg ?? 0;
    const caffeineMg = Math.min(MAX_CAFFEINE_MG, Math.max(0, current + deltaMg));
    await this.persistDay({ ...day, caffeineMg });
    return caffeineMg;
  }

  async setBurnedKcal(date: ISODate, burnedKcal: number): Promise<number> {
    const day = await this.ensureDay(date);
    const next = Math.min(MAX_BURNED_KCAL, Math.max(0, Math.round(burnedKcal)));
    await this.persistDay({ ...day, burnedKcal: next });
    return next;
  }

  async copyMeal(fromDate: ISODate, toDate: ISODate, meal: MealType): Promise<FoodEntry[]> {
    const sourceDay = await this.ensureDay(fromDate);
    const sourceEntries = sourceDay.entries.filter((entry) => entry.meal === meal);
    if (sourceEntries.length === 0) return [];

    const targetDay = await this.ensureDay(toDate);
    const now = new Date().toISOString();
    const copied: FoodEntry[] = sourceEntries.map((entry) => ({
      ...entry,
      id: createId(),
      date: toDate,
      createdAt: now,
    }));
    await this.persistDay({ ...targetDay, entries: [...targetDay.entries, ...copied] });
    return copied;
  }

  getSummariesSync(from: ISODate, to: ISODate): DaySummary[] {
    return dateRange(from, to).map((date) => {
      const day = this.daysCache.get(date);
      const totals = day
        ? sumNutrition(day.entries.map((entry) => entry.nutrition))
        : EMPTY_NUTRITION;
      return {
        date,
        kcal: totals.kcal,
        protein: totals.protein,
        fat: totals.fat,
        carbs: totals.carbs,
        entriesCount: day?.entries.length ?? 0,
        waterMl: day?.waterMl ?? 0,
        burnedKcal: day?.burnedKcal ?? 0,
      };
    });
  }

  async getSummaries(from: ISODate, to: ISODate): Promise<DaySummary[]> {
    const q = query(
      this.daysCol(),
      where(documentId(), ">=", from),
      where(documentId(), "<=", to),
    );
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      const date = docSnap.id as ISODate;
      this.daysCache.set(date, normalizeDay(date, docSnap.data() as Partial<DayLog>));
    }
    return this.getSummariesSync(from, to);
  }

  async clearAll(): Promise<void> {
    const snapshot = await getDocs(this.daysCol());
    const batch = writeBatch(this.db);
    for (const docSnap of snapshot.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    this.daysCache.clear();
  }

  async resetDemo(): Promise<void> {
    const demo = createDemoDiary(todayISO());
    const batch = writeBatch(this.db);
    for (const [date, day] of Object.entries(demo.days)) {
      batch.set(this.dayRef(date as ISODate), day);
      this.daysCache.set(date as ISODate, day);
    }
    await batch.commit();
  }
}
