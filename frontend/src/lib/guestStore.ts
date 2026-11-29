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
  /** Explanation language of the preview. */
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

  /**
   * The chapter prepared in this explanation language. Previews are kept per
   * language, so switching back never prepares the chapter again. Word marks
   * are shared across languages. 每种讲解语言各存一份，生词标记共用。
   */
  async getChapter(index: number, lang: string): Promise<GuestChapter | null> {
    const chapter = (await get<GuestChapter>(`chapter:${index}:${lang}`)) ?? (await get<GuestChapter>(`chapter:${index}`));
    if (!chapter || (chapter.preview.explanationLanguage ?? "zh") !== lang) return null;
    const words = await get<Record<string, WordStatus>>(`words:${index}`);
    return { ...chapter, wordStatus: words ?? chapter.wordStatus ?? {} };
  },

  async setChapter(index: number, lang: string, value: GuestChapter): Promise<void> {
    await put(`chapter:${index}:${lang}`, value);
  },

  async setWords(index: number, wordStatus: Record<string, WordStatus>): Promise<void> {
    await put(`words:${index}`, wordStatus);
  },

  async preparedChapters(book: ParsedBook, lang: string): Promise<Set<number>> {
    const ready = new Set<number>();
    for (const chapter of book.chapters) {
      if (await guestStore.getChapter(chapter.index, lang)) ready.add(chapter.index);
    }
    return ready;
  },
};
