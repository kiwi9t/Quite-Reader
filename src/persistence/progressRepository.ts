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

type PreviewMap = Record<string, unknown>;

/** Language a saved preview was written in. Previews from before languages existed are Chinese. */
function previewLanguage(preview: unknown): string {
  const lang = (preview as { explanationLanguage?: unknown } | null)?.explanationLanguage;
  return typeof lang === "string" ? lang : "zh";
}

/**
 * A chapter's saved state. With `lang`, the preview is the one prepared in
 * that explanation language (or null), so switching languages back and forth
 * never prepares a chapter twice. 按讲解语言取已生成的预览，来回切换不重复生成。
 */
export async function getChapterState(userId: string, bookId: string, chapterIndex: number, lang?: string) {
  const row = await prisma.userChapterState.findUnique({
    where: { userId_bookId_chapterIndex: { userId, bookId, chapterIndex } },
  });
  const latest = row?.previewJson ? (JSON.parse(row.previewJson) as unknown) : null;
  const byLang = row?.previewsJson ? (JSON.parse(row.previewsJson) as PreviewMap) : {};
  const preview = !lang
    ? latest
    : byLang[lang] ?? (latest && previewLanguage(latest) === lang ? latest : null);
  return {
    userInput: row?.userInputJson ? (JSON.parse(row.userInputJson) as unknown) : null,
    preview,
    wordStatus: row?.wordStatusJson ? (JSON.parse(row.wordStatusJson) as WordStatusMap) : {},
  };
}

/**
 * Save the generated preview for a chapter. It becomes the latest one and is
 * kept alongside previews in other explanation languages. Word marks are kept:
 * they are keyed by the word itself, so they apply in every language.
 */
export async function saveChapterPreview(params: {
  userId: string;
  bookId: string;
  chapterIndex: number;
  userInput: unknown;
  preview: unknown;
}): Promise<void> {
  const { userId, bookId, chapterIndex } = params;
  const existing = await prisma.userChapterState.findUnique({
    where: { userId_bookId_chapterIndex: { userId, bookId, chapterIndex } },
    select: { previewJson: true, previewsJson: true },
  });
  const byLang: PreviewMap = existing?.previewsJson ? JSON.parse(existing.previewsJson) : {};
  if (existing?.previewJson) {
    const older = JSON.parse(existing.previewJson) as unknown;
    byLang[previewLanguage(older)] ??= older;
  }
  byLang[previewLanguage(params.preview)] = params.preview;
  const data = {
    userInputJson: JSON.stringify(params.userInput),
    previewJson: JSON.stringify(params.preview),
    previewsJson: JSON.stringify(byLang),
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
