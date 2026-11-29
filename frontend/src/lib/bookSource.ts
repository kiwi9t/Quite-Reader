// One place that knows where a book lives: the reader's account (signed in)
// or this browser (guest, id "guest"). Pages call these and never branch on it.
//
// 书的来源：登录用户在账号里，访客在浏览器里（id 为 "guest"）。

import { openMyBook } from "../api/library";
import {
  getBookProgress,
  getChapterState,
  saveWordStatus,
  updateBookProgress,
  type WordStatus,
} from "../api/progress";
import { preloadChapter } from "../api/preloadChapter";
import type { ParsedBook, ParsedChapter } from "../types/book";
import type { ReadingPreloadRequest, ReadingPreloadViewModel } from "../types/readingPreload";
import { guestStore } from "./guestStore";

export const GUEST_BOOK_ID = "guest";

export interface BookProgressView {
  currentChapterIndex: number | null;
  chapterProgress: number | null;
  safePreviousSummary: string;
  /** Chapters that already have a prepared overview. */
  prepared: Set<number>;
}

export interface PreparedChapter {
  preview: ReadingPreloadViewModel;
  wordStatus: Record<string, WordStatus>;
}

export async function loadBook(bookId: string): Promise<ParsedBook | null> {
  if (bookId === GUEST_BOOK_ID) return guestStore.getBook();
  return openMyBook(bookId);
}

export async function loadProgress(bookId: string, book: ParsedBook): Promise<BookProgressView> {
  if (bookId === GUEST_BOOK_ID) {
    const progress = await guestStore.getProgress();
    return { ...progress, prepared: await guestStore.preparedChapters(book) };
  }
  const progress = await getBookProgress(bookId);
  return {
    currentChapterIndex: progress.currentChapterIndex,
    chapterProgress: progress.chapterProgress ?? null,
    safePreviousSummary: progress.safePreviousSummary,
    prepared: new Set(progress.chapters.filter((c) => c.hasPreview).map((c) => c.chapterIndex)),
  };
}

export async function saveProgress(
  bookId: string,
  patch: { currentChapterIndex?: number; chapterProgress?: number; safePreviousSummary?: string }
): Promise<void> {
  if (bookId === GUEST_BOOK_ID) return guestStore.updateProgress(patch);
  await updateBookProgress(bookId, patch);
}

/** A key for "who was this prepared for": a profile or language change prepares again. */
function readerKey(request: Pick<ReadingPreloadRequest, "userInput" | "explanationLanguage">): string {
  return JSON.stringify([request.explanationLanguage ?? "zh", request.userInput.testScore, request.userInput.selfReportedDifficulties]);
}

/** The prepared overview for this reader, if there is one. Never calls the model. */
export async function findPrepared(
  bookId: string,
  chapterIndex: number,
  request: Pick<ReadingPreloadRequest, "userInput" | "explanationLanguage">
): Promise<PreparedChapter | null> {
  if (bookId === GUEST_BOOK_ID) {
    const saved = await guestStore.getChapter(chapterIndex);
    return saved && saved.readerKey === readerKey(request) ? saved : null;
  }
  const saved = await getChapterState(bookId, chapterIndex);
  if (!saved.preview) return null;
  const sameLanguage = (saved.preview.explanationLanguage ?? "zh") === (request.explanationLanguage ?? "zh");
  const input = saved.userInput as { testScore?: string; selfReportedDifficulties?: string[] } | null;
  const sameReader =
    input?.testScore === request.userInput.testScore &&
    JSON.stringify(input?.selfReportedDifficulties ?? []) === JSON.stringify(request.userInput.selfReportedDifficulties);
  return sameLanguage && sameReader ? { preview: saved.preview, wordStatus: saved.wordStatus } : null;
}

/** Ask the model to prepare a chapter. Signed-in previews are saved by the server. */
export async function prepareChapter(params: {
  bookId: string;
  book: ParsedBook;
  chapter: ParsedChapter;
  request: Pick<ReadingPreloadRequest, "userInput" | "explanationLanguage">;
  safePreviousSummary: string;
  provider: string;
  deepseekApiKey?: string;
}): Promise<PreparedChapter> {
  const { bookId, book, chapter, request } = params;
  const preview = await preloadChapter(
    {
      explanationLanguage: request.explanationLanguage,
      userInput: request.userInput,
      chapterInput: { title: chapter.title || `Chapter ${chapter.index}`, content: chapter.content },
      readingProgress: {
        bookTitle: book.title,
        currentChapterIndex: chapter.index,
        currentChapterTitle: chapter.title || `Chapter ${chapter.index}`,
        ...(params.safePreviousSummary.trim() ? { safePreviousSummary: params.safePreviousSummary.trim() } : {}),
      },
    },
    {
      provider: params.provider,
      deepseekApiKey: params.deepseekApiKey,
      bookId: bookId === GUEST_BOOK_ID ? undefined : bookId,
    }
  );
  const prepared = { preview, wordStatus: {} };
  if (bookId === GUEST_BOOK_ID) {
    await guestStore.setChapter(chapter.index, { ...prepared, readerKey: readerKey(request) });
  }
  return prepared;
}

export async function saveWords(
  bookId: string,
  chapterIndex: number,
  wordStatus: Record<string, WordStatus>
): Promise<void> {
  if (bookId === GUEST_BOOK_ID) return guestStore.setWords(chapterIndex, wordStatus);
  await saveWordStatus(bookId, chapterIndex, wordStatus);
}

/** Chapters worth reading: skips contents pages, covers and empty sections. */
export function readableChapters(book: ParsedBook): ParsedChapter[] {
  const usable = book.chapters.filter(
    (chapter) =>
      chapter.content.trim().length > 0 &&
      chapter.wordCount >= 20 &&
      !/\b(table of contents|contents|cover|copyright|title page)\b/i.test(chapter.title)
  );
  return usable.length ? usable : book.chapters;
}
