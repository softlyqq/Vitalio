import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase";

export interface AuthUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

function toAuthUserInfo(user: User): AuthUserInfo {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

/** Перекладає коди помилок Firebase Auth на зрозумілі українські повідомлення. */
export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";

  switch (code) {
    case "auth/email-already-in-use":
      return "Цей Email вже зареєстровано. Спробуйте увійти в акаунт.";
    case "auth/invalid-email":
      return "Некоректний формат електронної пошти.";
    case "auth/weak-password":
      return "Пароль занадто слабкий — потрібно щонайменше 6 символів.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Невірний Email або пароль. Перевірте дані й спробуйте ще раз.";
    case "auth/too-many-requests":
      return "Забагато спроб входу. Зачекайте хвилину та повторіть.";
    case "auth/popup-closed-by-user":
      return "Вікно входу через Google було закрито до завершення.";
    case "auth/popup-blocked":
      return "Браузер заблокував спливаюче вікно Google. Дозвольте pop-up для цього сайту.";
    case "auth/network-request-failed":
      return "Немає з'єднання з сервером. Перевірте інтернет.";
    case "auth/unauthorized-domain": {
      const host = typeof window !== "undefined" ? window.location.hostname : "ваш домен";
      return `Домен "${host}" не додано в Firebase! Відкрийте Firebase → Authentication → Settings → Authorized domains і додайте "${host}".`;
    }
    case "auth/operation-not-allowed":
      return "Вхід через Google або Email ще не увімкнено у Firebase Console (Authentication → Sign-in method).";
    default:
      return code
        ? `Помилка авторизації (${code}). Спробуйте ще раз.`
        : "Не вдалося виконати авторизацію. Спробуйте ще раз.";
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string,
): Promise<AuthUserInfo> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error("Firebase не налаштовано.");
  }
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName && displayName.trim()) {
    await updateProfile(credential.user, { displayName: displayName.trim() }).catch(() => undefined);
  }
  return toAuthUserInfo(credential.user);
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUserInfo> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error("Firebase не налаштовано.");
  }
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return toAuthUserInfo(credential.user);
}

export async function signInWithGoogle(): Promise<AuthUserInfo> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error("Firebase не налаштовано.");
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider);
  return toAuthUserInfo(credential.user);
}

export async function signOutFirebase(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

export function subscribeAuthState(callback: (user: AuthUserInfo | null) => void): () => void {
  if (!isFirebaseConfigured()) {
    return () => {};
  }
  const auth = getFirebaseAuth();
  if (!auth) {
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    callback(user ? toAuthUserInfo(user) : null);
  });
}
