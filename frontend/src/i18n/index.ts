import { en, type Messages } from "./en";
import { es } from "./es";
import { zh } from "./zh";
import type { UiLanguage } from "../api/me";

export type { Messages };

export const MESSAGES: Record<UiLanguage, Messages> = { en, es, zh };

export const UI_LANGUAGES: UiLanguage[] = ["en", "es", "zh"];

/** Name of a language written in the interface language (for sentences). */
export function languageName(code: "zh" | "en" | "es", ui: UiLanguage): string {
  const names: Record<UiLanguage, Record<"zh" | "en" | "es", string>> = {
    en: { en: "simple English", es: "Spanish", zh: "Chinese" },
    es: { en: "inglés sencillo", es: "español", zh: "chino" },
    zh: { en: "简单英文", es: "西班牙语", zh: "中文" },
  };
  return names[ui][code];
}

/** Best guess at the reader's language from the browser. */
export function detectUiLanguage(): UiLanguage {
  const preferred = typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : [];
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0];
    if (base === "zh" || base === "es" || base === "en") return base;
  }
  return "en";
}
