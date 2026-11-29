import type { ExplanationLanguage, UserSettings } from "../api/me";
import type { UserInput } from "../types/readingPreload";

const LEVEL_FOR_MODEL: Record<string, string> = {
  a2b1: "CEFR A2-B1 (reads graded readers and short articles)",
  b2: "CEFR B2 (can follow a novel but looks up many words)",
  c1: "CEFR C1+ (reads comfortably, misses rare or literary words)",
};

const LEVEL_SHORT: Record<string, string> = { a2b1: "A2–B1", b2: "B2", c1: "C1" };

const GOAL_FOR_MODEL: Record<string, string> = {
  fun: "reading for fun",
  exam: "preparing for an English exam",
  vocabulary: "wants to grow vocabulary",
  work: "reads for school or work",
};

const NATIVE_FOR_MODEL: Record<string, string> = {
  zh: "Chinese",
  es: "Spanish",
  en: "English",
  other: "another language",
};

/** What the profiling agent receives, built from the reader's settings. */
export function buildUserInput(settings: UserSettings): UserInput {
  const level = settings.englishLevel ? LEVEL_FOR_MODEL[settings.englishLevel] : settings.readingLevel;
  const parts = [level, settings.testScore].filter(Boolean);
  const difficulties = [
    settings.nativeLanguage ? `Native language: ${NATIVE_FOR_MODEL[settings.nativeLanguage]}` : "",
    ...(settings.goals ?? []).map((goal) => `Goal: ${GOAL_FOR_MODEL[goal]}`),
    ...(settings.readingDifficulties ?? "")
      .split(/\r?\n|,|，/)
      .map((item) => item.trim()),
  ].filter(Boolean);

  return {
    testScore: parts.join("; ") || "CEFR B2",
    selfReportedDifficulties: difficulties.slice(0, 20),
    testSentenceFeedback: [],
  };
}

export function levelShort(settings: UserSettings): string {
  if (settings.englishLevel) return LEVEL_SHORT[settings.englishLevel];
  return settings.readingLevel || "B2";
}

/** Explanation language: the reader's choice, else their native language, else simple English. */
export function explanationLanguageOf(settings: UserSettings): ExplanationLanguage {
  if (settings.explanationLanguage) return settings.explanationLanguage;
  if (settings.nativeLanguage === "zh" || settings.nativeLanguage === "es") return settings.nativeLanguage;
  return "en";
}

export function needsOnboarding(settings: UserSettings): boolean {
  return !settings.onboardedAt;
}

/** Minutes for a number of words at a learner's pace (about 150 words a minute). */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 150));
}
