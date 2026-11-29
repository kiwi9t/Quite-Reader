import { requestJson } from "./client";
import type { ReadingPreloadViewModel } from "../types/readingPreload";

export type WordStatus = "known" | "fuzzy" | "forgot";

export interface BookProgress {
  currentChapterIndex: number | null;
  /** How far into the current chapter, 0 to 1. */
  chapterProgress?: number | null;
  safePreviousSummary: string;
  chapters: Array<{ chapterIndex: number; hasPreview: boolean; markedWords: number }>;
  updatedAt: string | null;
}

export interface ChapterState {
  userInput: unknown;
  preview: ReadingPreloadViewModel | null;
  wordStatus: Record<string, WordStatus>;
}

const base = (bookId: string) => `/api/me/books/${encodeURIComponent(bookId)}`;

export function getBookProgress(bookId: string): Promise<BookProgress> {
  return requestJson<BookProgress>(`${base(bookId)}/progress`);
}

export function updateBookProgress(
  bookId: string,
  patch: { currentChapterIndex?: number; chapterProgress?: number; safePreviousSummary?: string }
): Promise<BookProgress> {
  return requestJson<BookProgress>(`${base(bookId)}/progress`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export function getChapterState(bookId: string, chapterIndex: number, lang?: string): Promise<ChapterState> {
  const query = lang ? `?lang=${encodeURIComponent(lang)}` : "";
  return requestJson<ChapterState>(`${base(bookId)}/chapters/${chapterIndex}${query}`);
}

export function saveWordStatus(
  bookId: string,
  chapterIndex: number,
  wordStatus: Record<string, WordStatus>
): Promise<{ saved: boolean }> {
  return requestJson(`${base(bookId)}/chapters/${chapterIndex}/words`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wordStatus }),
  });
}
