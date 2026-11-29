// A signed-out reader keeps one book, its progress and its prepared chapters
// in this browser's IndexedDB (a parsed book is often larger than
// localStorage allows). Every call fails soft: private windows and blocked
// storage just mean nothing is remembered.
//
// 访客的一本书、阅读进度和已准备的章节存在浏览器 IndexedDB 里。

import type { ParsedBook } from "../types/book";
import type { ReadingPreloadViewModel } from "../types/readingPreload";
import type { WordStatus } from "../api/progress";

const DB_NAME = "quietReader";
const STORE = "guest";

export interface GuestProgress {
  currentChapterIndex: number | null;
  chapterProgress: number | null;
  safePreviousSummary: string;
}

export interface GuestChapter {
  preview: ReadingPreloadViewModel;
  wordStatus: Record<string, WordStatus>;
  /** userInput the preview was made for; a profile change prepares it again. */
  readerKey: string;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(STORE, mode);
      const request = fn(tx.objectStore(STORE));
      request.onsuccess = () => resolve((request.result as T) ?? null);
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

const get = <T,>(key: string) => run<T>("readonly", (s) => s.get(key));
const put = (key: string, value: unknown) => run("readwrite", (s) => s.put(value, key));

export const guestStore = {
  getBook: () => get<ParsedBook>("book"),

  /** Replaces the guest book and forgets everything about the old one. */
  async setBook(book: ParsedBook): Promise<void> {
    await run("readwrite", (s) => s.clear());
    await put("book", book);
  },

  async removeBook(): Promise<void> {
    await run("readwrite", (s) => s.clear());
  },

  async getProgress(): Promise<GuestProgress> {
    return (
      (await get<GuestProgress>("progress")) ?? {
        currentChapterIndex: null,
        chapterProgress: null,
        safePreviousSummary: "",
      }
    );
  },

  async updateProgress(patch: Partial<GuestProgress>): Promise<void> {
    const current = await guestStore.getProgress();
    await put("progress", { ...current, ...patch });
  },

  getChapter: (index: number) => get<GuestChapter>(`chapter:${index}`),

  async setChapter(index: number, value: GuestChapter): Promise<void> {
    await put(`chapter:${index}`, value);
  },

  async setWords(index: number, wordStatus: Record<string, WordStatus>): Promise<void> {
    const chapter = await guestStore.getChapter(index);
    if (chapter) await put(`chapter:${index}`, { ...chapter, wordStatus });
  },

  async preparedChapters(book: ParsedBook): Promise<Set<number>> {
    const ready = new Set<number>();
    for (const chapter of book.chapters) {
      if (await get(`chapter:${chapter.index}`)) ready.add(chapter.index);
    }
    return ready;
  },
};
