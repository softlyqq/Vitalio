import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  type Firestore,
} from "firebase/firestore";
import { FOODS, POPULAR_FOOD_IDS, SYSTEM_MEAL_COMBOS } from "@/data/foods";
import { sumNutrition } from "@/lib/nutrition";
import type { FoodRepository } from "@/services/ports";
import { createId } from "@/services/storage";
import type { Food, MealCombo, MealComboItem, MealType } from "@/types/domain";

const normalize = (value: string): string =>
  value.toLocaleLowerCase("uk-UA").replace(/[’'ʼ`]/g, "").replace(/\s+/g, " ").trim();

interface IndexedFood {
  food: Food;
  haystack: string;
}

function score(item: IndexedFood, tokens: readonly string[]): number {
  let total = 0;
  for (const token of tokens) {
    const index = item.haystack.indexOf(token);
    if (index === -1) return -1;
    if (index === 0) total += 3;
    else if (item.haystack[index - 1] === " ") total += 2;
    else total += 1;
  }
  return total;
}

/**
 * Хмарна реалізація `FoodRepository` поверх Cloud Firestore:
 * - Системні продукти й сети вбудовані для миттєвого пошуку
 * - Власні продукти користувача: `users/{uid}/foods/{foodId}`
 * - Власні комбо-сети користувача: `users/{uid}/combos/{comboId}`
 */
export class FirestoreFoodRepository implements FoodRepository {
  private customFoods: Food[] = [];
  private customCombos: MealCombo[] = [];
  private foodsLoaded = false;
  private combosLoaded = false;
  private indexedCache: IndexedFood[] | null = null;

  constructor(
    private readonly db: Firestore,
    private readonly uid: string,
  ) {}

  private foodsCol() {
    return collection(this.db, "users", this.uid, "foods");
  }

  private combosCol() {
    return collection(this.db, "users", this.uid, "combos");
  }

  private async ensureFoodsLoaded(): Promise<void> {
    if (this.foodsLoaded) return;
    const snap = await getDocs(this.foodsCol());
    this.customFoods = snap.docs.map((d) => d.data() as Food);
    this.foodsLoaded = true;
    this.indexedCache = null;
  }

  private async ensureCombosLoaded(): Promise<void> {
    if (this.combosLoaded) return;
    const snap = await getDocs(this.combosCol());
    this.customCombos = snap.docs.map((d) => d.data() as MealCombo);
    this.combosLoaded = true;
  }

  private getAllFoods(): Food[] {
    return [...this.customFoods, ...FOODS];
  }

  private getIndex(): IndexedFood[] {
    if (this.indexedCache) return this.indexedCache;
    this.indexedCache = this.getAllFoods().map((food) => ({
      food,
      haystack: `${normalize(food.name)} ${food.barcode ?? ""}`,
    }));
    return this.indexedCache;
  }

  searchSync(queryText: string, limit = 25): Food[] {
    const tokens = normalize(queryText).split(" ").filter(Boolean);
    if (tokens.length === 0) return [];
    return this.getIndex()
      .map((item) => ({ item, rank: score(item, tokens) }))
      .filter(({ rank }) => rank >= 0)
      .sort((a, b) => b.rank - a.rank || a.item.food.name.localeCompare(b.item.food.name, "uk"))
      .slice(0, limit)
      .map(({ item }) => item.food);
  }

  async search(queryText: string, limit = 25): Promise<Food[]> {
    await this.ensureFoodsLoaded();
    return this.searchSync(queryText, limit);
  }

  getPopularSync(): Food[] {
    const popularSystem = POPULAR_FOOD_IDS.flatMap((id) => {
      const food = FOODS.find((candidate) => candidate.id === id);
      return food ? [food] : [];
    });
    return [...this.customFoods.slice(0, 4), ...popularSystem];
  }

  async getPopular(): Promise<Food[]> {
    await this.ensureFoodsLoaded();
    return this.getPopularSync();
  }

  async getById(id: string): Promise<Food | null> {
    await this.ensureFoodsLoaded();
    return this.getAllFoods().find((food) => food.id === id) ?? null;
  }

  async findByBarcode(barcode: string): Promise<Food | null> {
    await this.ensureFoodsLoaded();
    const cleaned = barcode.replace(/\D/g, "");
    if (!cleaned) return null;
    return this.getAllFoods().find((food) => food.barcode === cleaned) ?? null;
  }

  async createCustomFood(input: Omit<Food, "id">): Promise<Food> {
    const created: Food = {
      ...input,
      id: `custom-${createId()}`,
      isCustom: true,
    };
    this.customFoods = [created, ...this.customFoods];
    this.indexedCache = null;
    await setDoc(doc(this.foodsCol(), created.id), created);
    return created;
  }

  getCombosSync(): MealCombo[] {
    return [...this.customCombos, ...SYSTEM_MEAL_COMBOS];
  }

  async getCombos(): Promise<MealCombo[]> {
    await this.ensureCombosLoaded();
    return this.getCombosSync();
  }

  async createCombo(input: {
    title: string;
    subtitle: string;
    defaultMeal: MealType;
    items: readonly MealComboItem[];
  }): Promise<MealCombo> {
    const created: MealCombo = {
      id: `combo-custom-${createId()}`,
      title: input.title.trim() || "Мій сет",
      subtitle: input.subtitle.trim() || `${input.items.length} поз.`,
      defaultMeal: input.defaultMeal,
      items: [...input.items],
      total: sumNutrition(input.items.map((item) => item.nutrition)),
      isCustom: true,
    };
    this.customCombos = [created, ...this.customCombos];
    await setDoc(doc(this.combosCol(), created.id), created);
    return created;
  }

  async removeCombo(comboId: string): Promise<void> {
    this.customCombos = this.customCombos.filter((combo) => combo.id !== comboId);
    await deleteDoc(doc(this.combosCol(), comboId));
  }
}
