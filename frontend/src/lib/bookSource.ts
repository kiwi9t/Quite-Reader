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

export async function loadProgress(bookId: string, book: ParsedBook, lang: string): Promise<BookProgressView> {
  if (bookId === GUEST_BOOK_ID) {
    const progress = await guestStore.getProgress();
    return { ...progress, prepared: await guestStore.preparedChapters(book, lang) };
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

/** Which explanation language a request asks for (older previews are Chinese). */
function languageOf(request: Pick<ReadingPreloadRequest, "explanationLanguage">): string {
  return request.explanationLanguage ?? "zh";
}

/**
 * The prepared overview for this chapter, if there is one in the reader's
 * explanation language. Never calls the model: a chapter prepared once is
 * reused even after small profile changes, to save tokens.
 * 已生成过的章节直接复用（只要讲解语言相同），不再调用模型。
 */
export async function findPrepared(
  bookId: string,
  chapterIndex: number,
  request: Pick<ReadingPreloadRequest, "userInput" | "explanationLanguage">
): Promise<PreparedChapter | null> {
  const saved =
    bookId === GUEST_BOOK_ID
      ? await guestStore.getChapter(chapterIndex, languageOf(request))
      : await getChapterState(bookId, chapterIndex, languageOf(request));
  if (!saved?.preview) return null;
  if ((saved.preview.explanationLanguage ?? "zh") !== languageOf(request)) return null;
  return { preview: saved.preview, wordStatus: saved.wordStatus ?? {} };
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
  if (bookId === GUEST_BOOK_ID) {
    await guestStore.setChapter(chapter.index, languageOf(request), { preview, wordStatus: {}, readerKey: languageOf(request) });
  }
  // Word marks survive a new preview, so read back whatever the reader marked before.
  const saved = await findPrepared(bookId, chapter.index, request).catch(() => null);
  return { preview, wordStatus: saved?.wordStatus ?? {} };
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
