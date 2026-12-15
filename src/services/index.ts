import { getFirebaseDb } from "@/lib/firebase";
import { FirestoreDiaryRepository } from "@/services/diary/firestore-diary-repository";
import { LocalDiaryRepository } from "@/services/diary/local-diary-repository";
import { FirestoreFoodRepository } from "@/services/foods/firestore-food-repository";
import { LocalFoodRepository } from "@/services/foods/local-food-repository";
import type { DiaryRepository, FoodRepository, ProfileRepository } from "@/services/ports";
import { FirestoreProfileRepository } from "@/services/profile/firestore-profile-repository";
import { LocalProfileRepository } from "@/services/profile/local-profile-repository";

export interface Services {
  diary: DiaryRepository;
  foods: FoodRepository;
  profile: ProfileRepository;
}

const localServices: Services = {
  diary: new LocalDiaryRepository(),
  foods: new LocalFoodRepository(),
  profile: new LocalProfileRepository(),
};

let activeUid: string | null = null;
let currentServices: Services = localServices;

/**
 * Перемикає сховище між гостьовим режимом (localStorage) та хмарним акаунтом користувача (Cloud Firestore).
 * Викликається автоматично слухачем `onAuthStateChanged` при вході/реєстрації/виході.
 */
export function setActiveFirebaseUser(uid: string | null): void {
  if (uid === activeUid) return;
  activeUid = uid;

  if (!uid) {
    currentServices = localServices;
    return;
  }

  const db = getFirebaseDb();
  if (!db) {
    currentServices = localServices;
    return;
  }

  currentServices = {
    diary: new FirestoreDiaryRepository(db, uid),
    foods: new FirestoreFoodRepository(db, uid),
    profile: new FirestoreProfileRepository(db, uid),
  };
}

export function getActiveFirebaseUid(): string | null {
  return activeUid;
}

/**
 * Composition root: динамічно делегує виклики до поточного активного сховища
 * (LocalStorage для гостей → Cloud Firestore для авторизованих користувачів).
 */
export const services: Services = {
  get diary(): DiaryRepository {
    return currentServices.diary;
  },
  get foods(): FoodRepository {
    return currentServices.foods;
  },
  get profile(): ProfileRepository {
    return currentServices.profile;
  },
};
