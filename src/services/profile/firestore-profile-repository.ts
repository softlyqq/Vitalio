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
import { addDays, dateRange, todayISO } from "@/lib/date";
import type { ProfileRepository } from "@/services/ports";
import { DEFAULT_FASTING, DEFAULT_PROFILE } from "@/services/profile/local-profile-repository";
import type { FastingState, ISODate, PlanTier, UserProfile, WeightEntry } from "@/types/domain";

interface UserRootDoc {
  profile?: UserProfile;
  planTier?: PlanTier;
  fasting?: FastingState;
  updatedAt?: string;
}

/**
 * Хмарна реалізація `ProfileRepository` поверх Cloud Firestore:
 * - `users/{uid}`: профіль, тариф, таймер інтервального голодування
 * - `users/{uid}/weights/{YYYY-MM-DD}`: історія зважувань
 */
export class FirestoreProfileRepository implements ProfileRepository {
  private profileCache: UserProfile | null = null;
  private planCache: PlanTier | null = null;
  private fastingCache: FastingState | null = null;
  private readonly weightsCache = new Map<ISODate, WeightEntry>();

  constructor(
    private readonly db: Firestore,
    private readonly uid: string,
  ) {}

  private userRef() {
    return doc(this.db, "users", this.uid);
  }

  private weightRef(date: ISODate) {
    return doc(this.db, "users", this.uid, "weights", date);
  }

  private weightsCol() {
    return collection(this.db, "users", this.uid, "weights");
  }

  private async fetchUserRoot(): Promise<UserRootDoc> {
    const snap = await getDoc(this.userRef());
    const data = snap.exists() ? (snap.data() as UserRootDoc) : {};
    if (data.profile) this.profileCache = data.profile;
    if (data.planTier) this.planCache = data.planTier;
    if (data.fasting) this.fastingCache = data.fasting;
    return data;
  }

  getProfileSync(): UserProfile {
    return this.profileCache ?? DEFAULT_PROFILE;
  }

  async getProfile(): Promise<UserProfile> {
    const data = await this.fetchUserRoot();
    const resolved = data.profile ?? this.profileCache ?? DEFAULT_PROFILE;
    this.profileCache = resolved;
    return resolved;
  }

  async updateProfile(profile: UserProfile): Promise<UserProfile> {
    this.profileCache = profile;
    const today = todayISO();
    const weightEntry: WeightEntry = { date: today, weightKg: profile.weightKg };
    this.weightsCache.set(today, weightEntry);

    await Promise.all([
      setDoc(
        this.userRef(),
        { profile, updatedAt: new Date().toISOString() },
        { merge: true },
      ),
      setDoc(this.weightRef(today), weightEntry, { merge: true }),
    ]);

    return profile;
  }

  getPlanTierSync(): PlanTier {
    return this.planCache ?? "free";
  }

  async getPlanTier(): Promise<PlanTier> {
    const data = await this.fetchUserRoot();
    const resolved = data.planTier ?? this.planCache ?? "free";
    this.planCache = resolved;
    return resolved;
  }

  async setPlanTier(tier: PlanTier): Promise<PlanTier> {
    this.planCache = tier;
    await setDoc(
      this.userRef(),
      { planTier: tier, updatedAt: new Date().toISOString() },
      { merge: true },
    );
    return tier;
  }

  getWeightsSync(from: ISODate, to: ISODate): WeightEntry[] {
    return dateRange(from, to).flatMap((date) => {
      const entry = this.weightsCache.get(date);
      return entry ? [entry] : [];
    });
  }

  async getWeights(from: ISODate, to: ISODate): Promise<WeightEntry[]> {
    const q = query(
      this.weightsCol(),
      where(documentId(), ">=", from),
      where(documentId(), "<=", to),
    );
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      const data = docSnap.data() as WeightEntry;
      this.weightsCache.set(docSnap.id as ISODate, {
        date: docSnap.id as ISODate,
        weightKg: data.weightKg,
        ...(data.note ? { note: data.note } : {}),
      });
    }
    return this.getWeightsSync(from, to);
  }

  async logWeight(date: ISODate, weightKg: number, note?: string): Promise<WeightEntry> {
    const rounded = Math.round(weightKg * 10) / 10;
    const entry: WeightEntry = { date, weightKg: rounded, ...(note ? { note } : {}) };
    this.weightsCache.set(date, entry);

    const writes: Promise<unknown>[] = [setDoc(this.weightRef(date), entry)];

    if (date === todayISO()) {
      const currentProfile = this.profileCache ?? DEFAULT_PROFILE;
      const nextProfile: UserProfile = { ...currentProfile, weightKg: rounded };
      this.profileCache = nextProfile;
      writes.push(
        setDoc(
          this.userRef(),
          { profile: nextProfile, updatedAt: new Date().toISOString() },
          { merge: true },
        ),
      );
    }

    await Promise.all(writes);
    return entry;
  }

  async clearWeights(): Promise<void> {
    const snapshot = await getDocs(this.weightsCol());
    const batch = writeBatch(this.db);
    for (const docSnap of snapshot.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    this.weightsCache.clear();
    this.fastingCache = DEFAULT_FASTING;
    await setDoc(
      this.userRef(),
      { fasting: DEFAULT_FASTING, updatedAt: new Date().toISOString() },
      { merge: true },
    );
  }

  async resetDemoWeights(currentWeight: number): Promise<void> {
    const today = todayISO();
    const offsets: readonly [number, number][] = [
      [28, 1.8],
      [24, 1.5],
      [21, 1.3],
      [17, 1.1],
      [14, 0.8],
      [10, 0.6],
      [7, 0.4],
      [4, 0.2],
      [2, 0.1],
      [0, 0],
    ];
    const batch = writeBatch(this.db);
    for (const [daysAgo, delta] of offsets) {
      const date = addDays(today, -daysAgo);
      const entry: WeightEntry = {
        date,
        weightKg: Math.round((currentWeight + delta) * 10) / 10,
      };
      this.weightsCache.set(date, entry);
      batch.set(this.weightRef(date), entry);
    }
    await batch.commit();
  }

  getFastingSync(): FastingState {
    return this.fastingCache ?? DEFAULT_FASTING;
  }

  async getFasting(): Promise<FastingState> {
    const data = await this.fetchUserRoot();
    const resolved = data.fasting ?? this.fastingCache ?? DEFAULT_FASTING;
    this.fastingCache = resolved;
    return resolved;
  }

  async updateFasting(state: FastingState): Promise<FastingState> {
    this.fastingCache = state;
    await setDoc(
      this.userRef(),
      { fasting: state, updatedAt: new Date().toISOString() },
      { merge: true },
    );
    return state;
  }
}
