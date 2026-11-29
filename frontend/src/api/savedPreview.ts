import { preloadChapter } from "./preloadChapter";
import { getChapterState, type WordStatus } from "./progress";
import type {
  ReadingPreloadRequest,
  ReadingPreloadViewModel,
} from "../types/readingPreload";

export interface LoadedPreview {
  preview: ReadingPreloadViewModel;
  /** Saved vocabulary marks for this preview ({} for a fresh one). */
  wordStatus: Record<string, WordStatus>;
  fromSaved: boolean;
}

/**
 * For a book on the signed-in reader's shelf, reopen the preview they already
 * generated for this chapter (same reading level and difficulties) without
 * calling the LLM again. Otherwise generate one; with a bookId the backend
 * saves it to the reader's account.
 *
 * 书架上的书：同样的阅读水平下，直接重开已生成的预习，不再调用 LLM；
 * 否则重新生成，并由后端保存到账号。
 */
export async function loadOrGeneratePreview(
  payload: ReadingPreloadRequest,
  options: { provider?: string; deepseekApiKey?: string; bookId?: string | null }
): Promise<LoadedPreview> {
  const { bookId, ...rest } = options;

  if (bookId) {
    try {
      const saved = await getChapterState(bookId, payload.readingProgress.currentChapterIndex);
      if (
        saved.preview &&
        sameReader(saved.userInput, payload.userInput) &&
        (saved.preview.explanationLanguage ?? "zh") === (payload.explanationLanguage ?? "zh")
      ) {
        return { preview: saved.preview, wordStatus: saved.wordStatus, fromSaved: true };
      }
    } catch {
      // Fall through and generate; saving is best effort.
    }
  }

  const preview = await preloadChapter(payload, { ...rest, bookId: bookId ?? undefined });
  return { preview, wordStatus: {}, fromSaved: false };
}

function sameReader(saved: unknown, current: ReadingPreloadRequest["userInput"]): boolean {
  if (!saved || typeof saved !== "object") return false;
  const value = saved as { testScore?: unknown; selfReportedDifficulties?: unknown };
  return (
    value.testScore === current.testScore &&
    JSON.stringify(value.selfReportedDifficulties ?? []) ===
      JSON.stringify(current.selfReportedDifficulties)
  );
}
