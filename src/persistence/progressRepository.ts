import { z } from "zod";

import { prisma } from "./prisma";

/**
 * Reading progress and per-chapter state for signed-in readers.
 * Callers must check the book is on the reader's shelf first.
 *
 * 登录用户的阅读进度和每章状态。调用前须先确认书在该用户书架上。
 */
export const WordStatusMapSchema = z
  .record(z.string().max(200), z.enum(["known", "fuzzy", "forgot"]))
  .refine((value) => Object.keys(value).length <= 500, "Too many words.");

export const ProgressPatchSchema = z.object({
  currentChapterIndex: z.number().int().min(0).max(100_000).optional(),
  chapterProgress: z.number().min(0).max(1).optional(),
  safePreviousSummary: z.string().max(5000).optional(),
});

export type WordStatusMap = z.infer<typeof WordStatusMapSchema>;

export interface BookProgress {
  currentChapterIndex: number | null;
  /** How far into the current chapter, 0 to 1. */
  chapterProgress: number | null;
  safePreviousSummary: string;
  /** Chapters with a saved preview, and whether any words were marked. */
  chapters: Array<{ chapterIndex: number; hasPreview: boolean; markedWords: number }>;
  updatedAt: string | null;
}

export async function getBookProgress(userId: string, bookId: string): Promise<BookProgress> {
  const [progress, chapters] = await Promise.all([
    prisma.userReadingProgress.findUnique({ where: { userId_bookId: { userId, bookId } } }),
    prisma.userChapterState.findMany({
      where: { userId, bookId },
      select: { chapterIndex: true, previewJson: true, wordStatusJson: true },
      orderBy: { chapterIndex: "asc" },
    }),
  ]);

  return {
    currentChapterIndex: progress?.currentChapterIndex ?? null,
    chapterProgress: progress?.chapterProgress ?? null,
    safePreviousSummary: progress?.safePreviousSummary ?? "",
    chapters: chapters.map((row) => ({
      chapterIndex: row.chapterIndex,
      hasPreview: Boolean(row.previewJson),
      markedWords: row.wordStatusJson ? Object.keys(JSON.parse(row.wordStatusJson)).length : 0,
    })),
    updatedAt: progress?.updatedAt.toISOString() ?? null,
  };
}

export async function updateBookProgress(
  userId: string,
  bookId: string,
  patch: z.infer<typeof ProgressPatchSchema>
): Promise<void> {
  await prisma.userReadingProgress.upsert({
    where: { userId_bookId: { userId, bookId } },
    create: { userId, bookId, ...patch },
    update: patch,
  });
}

export async function getChapterState(userId: string, bookId: string, chapterIndex: number) {
  const row = await prisma.userChapterState.findUnique({
    where: { userId_bookId_chapterIndex: { userId, bookId, chapterIndex } },
  });
  return {
    userInput: row?.userInputJson ? (JSON.parse(row.userInputJson) as unknown) : null,
    preview: row?.previewJson ? (JSON.parse(row.previewJson) as unknown) : null,
    wordStatus: row?.wordStatusJson ? (JSON.parse(row.wordStatusJson) as WordStatusMap) : {},
  };
}

/**
 * Save the generated preview for a chapter (replaces an older one). Word marks
 * are cleared because they refer to the old preview's vocabulary ids.
 */
export async function saveChapterPreview(params: {
  userId: string;
  bookId: string;
  chapterIndex: number;
  userInput: unknown;
  preview: unknown;
}): Promise<void> {
  const { userId, bookId, chapterIndex } = params;
  const data = {
    userInputJson: JSON.stringify(params.userInput),
    previewJson: JSON.stringify(params.preview),
    wordStatusJson: null,
  };
  await prisma.userChapterState.upsert({
    where: { userId_bookId_chapterIndex: { userId, bookId, chapterIndex } },
    create: { userId, bookId, chapterIndex, ...data },
    update: data,
  });
}

export async function saveWordStatus(params: {
  userId: string;
  bookId: string;
  chapterIndex: number;
  wordStatus: WordStatusMap;
}): Promise<void> {
  const { userId, bookId, chapterIndex } = params;
  const wordStatusJson = JSON.stringify(params.wordStatus);
  await prisma.userChapterState.upsert({
    where: { userId_bookId_chapterIndex: { userId, bookId, chapterIndex } },
    create: { userId, bookId, chapterIndex, wordStatusJson },
    update: { wordStatusJson },
  });
}

/** Drop a reader's progress for a book when it leaves their shelf. */
export async function deleteBookProgress(userId: string, bookId: string): Promise<void> {
  await prisma.$transaction([
    prisma.userReadingProgress.deleteMany({ where: { userId, bookId } }),
    prisma.userChapterState.deleteMany({ where: { userId, bookId } }),
  ]);
}
