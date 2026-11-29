import { requestJson } from "./client";

export type UiLanguage = "zh" | "en" | "es";
export type NativeLanguage = "zh" | "es" | "en" | "other";
export type EnglishLevel = "a2b1" | "b2" | "c1";
export type ReadingGoal = "fun" | "exam" | "vocabulary" | "work";
export type ExplanationLanguage = "zh" | "en" | "es";

/** Settings a reader keeps across devices (signed in) or in this browser (guest). */
export interface UserSettings {
  /** Interface language. */
  lang?: UiLanguage;
  provider?: string;
  nativeLanguage?: NativeLanguage;
  englishLevel?: EnglishLevel;
  testScore?: string;
  goals?: ReadingGoal[];
  explanationLanguage?: ExplanationLanguage;
  /** Free text: what usually trips the reader up. */
  readingDifficulties?: string;
  /** Older free-text level from the first version of the app. */
  readingLevel?: string;
  /** Set when the welcome screens are done. */
  onboardedAt?: string;
}

export interface MeResponse {
  userId: string;
  email: string | null;
  settings: UserSettings;
}

export function getMe(): Promise<MeResponse> {
  return requestJson<MeResponse>("/api/me");
}

export function updateMySettings(patch: UserSettings): Promise<{ settings: UserSettings }> {
  return requestJson<{ settings: UserSettings }>("/api/me/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}
