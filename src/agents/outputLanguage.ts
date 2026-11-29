import type { ExplanationLanguage } from "../state";

/**
 * The sentence each agent prompt uses to name the output language.
 * 各 Agent 提示词里说明输出语言的那句话。
 *
 * The JSON field names keep their historical "Zh" suffix so cached results
 * and saved previews stay readable; only the language of the values changes.
 */
export function outputLanguageInstruction(language: ExplanationLanguage): string {
  switch (language) {
    case "en":
      return (
        "Output language: simple English for an English learner. " +
        "Explain in plain words a B1 reader knows, like a learner's dictionary. " +
        "Never translate into another language. " +
        "Write every explanation field in this language even if its name ends in Zh."
      );
    case "es":
      return (
        "Output language: Spanish (español), for a native Spanish speaker. " +
        "Write every explanation field in Spanish even if its name ends in Zh."
      );
    default:
      return "Output language: Simplified Chinese (简体中文).";
  }
}
