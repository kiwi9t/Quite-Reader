import type { ParsedBook } from "../ingestion/types";
import { prisma } from "./prisma";

/**
 * A signed-in reader's bookshelf. Books are shared and deduplicated by
 * content hash; UserBook records which readers have each one, and every
 * read goes through it so nobody can open a book that is not on their shelf.
 *
 * 登录用户的书架。书本身按内容去重、全局共享；UserBook 记录谁上传过，
 * 所有读取都先查 UserBook，读者只能打开自己书架上的书。
 */
export interface ShelfBook {
  bookId: string;
  title: string;
  author: string | null;
  filename: string;
  sourceType: string;
  chapterCount: number;
  /** True when the book has a cover image (GET /api/me/books/:id/cover). */
  hasCover: boolean;
  /** Chapter the reader is on, 1-based; null before they open one. */
  currentChapterIndex: number | null;
  /** How far into that chapter they scrolled, 0 to 1. */
  chapterProgress: number | null;
  uploadedAt: string;
  lastOpenedAt: string;
}

/** Most books one reader can keep on their shelf (database space is limited). */
export const MAX_SHELF_BOOKS = Number(process.env.MAX_SHELF_BOOKS ?? 50);

/**
 * Put an uploaded book on the reader's shelf (or refresh it if already there).
 * When the shelf is full a new book is not added and shelfFull is true.
 */
export async function addBookToShelf(params: {
  userId: string;
  contentHash: string;
  filename: string;
}): Promise<{ bookId: string | null; shelfFull: boolean }> {
  const book = await prisma.book.findUnique({
    where: { contentHash: params.contentHash },
    select: { id: true },
  });
  if (!book) return { bookId: null, shelfFull: false };

  const key = { userId_bookId: { userId: params.userId, bookId: book.id } };
  const existing = await prisma.userBook.findUnique({ where: key, select: { id: true } });

  if (existing) {
    await prisma.userBook.update({ where: key, data: { lastOpenedAt: new Date() } });
    return { bookId: book.id, shelfFull: false };
  }

  if ((await countShelfBooks(params.userId)) >= MAX_SHELF_BOOKS) {
    return { bookId: null, shelfFull: true };
  }

  await prisma.userBook.upsert({
    where: key,
    create: { userId: params.userId, bookId: book.id, filename: params.filename },
    update: { lastOpenedAt: new Date() },
  });
  return { bookId: book.id, shelfFull: false };
}

export async function isBookOnShelf(userId: string, bookId: string): Promise<boolean> {
  const row = await prisma.userBook.findUnique({
    where: { userId_bookId: { userId, bookId } },
    select: { id: true },
  });
  return row !== null;
}

export async function countShelfBooks(userId: string): Promise<number> {
  return prisma.userBook.count({ where: { userId } });
}

export async function listShelf(userId: string): Promise<ShelfBook[]> {
  const [rows, progressRows] = await Promise.all([
    prisma.userBook.findMany({
      where: { userId },
      orderBy: { lastOpenedAt: "desc" },
      include: {
        book: {
          select: {
            id: true,
            title: true,
            author: true,
            sourceType: true,
            coverMime: true,
            _count: { select: { chapters: true } },
          },
        },
      },
    }),
    prisma.userReadingProgress.findMany({
      where: { userId },
      select: { bookId: true, currentChapterIndex: true, chapterProgress: true },
    }),
  ]);
  const progressByBook = new Map(progressRows.map((row) => [row.bookId, row]));

  return rows.map((row) => ({
    bookId: row.book.id,
    title: row.book.title,
    author: row.book.author,
    filename: row.filename,
    sourceType: row.book.sourceType,
    chapterCount: row.book._count.chapters,
    hasCover: Boolean(row.book.coverMime),
    currentChapterIndex: progressByBook.get(row.book.id)?.currentChapterIndex ?? null,
    chapterProgress: progressByBook.get(row.book.id)?.chapterProgress ?? null,
    uploadedAt: row.uploadedAt.toISOString(),
    lastOpenedAt: row.lastOpenedAt.toISOString(),
  }));
}

/** Returns the parsed book if it is on this reader's shelf, else null. */
export async function openShelfBook(
  userId: string,
  bookId: string
): Promise<ParsedBook | null> {
  const owned = await prisma.userBook.updateMany({
    where: { userId, bookId },
    data: { lastOpenedAt: new Date() },
  });
  if (owned.count === 0) return null;

  const book = await prisma.book.findUnique({
    where: { id: bookId },
    include: { chapters: { orderBy: { index: "asc" } } },
  });
  if (!book) return null;

  return {
    title: book.title,
    author: book.author ?? undefined,
    sourceType: book.sourceType as ParsedBook["sourceType"],
    chapters: book.chapters.map((chapter) => ({
      id: chapter.sourceId,
      index: chapter.index,
      title: chapter.title,
      content: chapter.content,
      wordCount: chapter.wordCount,
      sourceHref: chapter.sourceHref ?? undefined,
    })),
    metadata: book.metadataJson
      ? (JSON.parse(book.metadataJson) as Record<string, unknown>)
      : undefined,
  };
}

/** Removes the book from this reader's shelf only; the shared book stays. */
export async function removeFromShelf(userId: string, bookId: string): Promise<boolean> {
  const result = await prisma.userBook.deleteMany({ where: { userId, bookId } });
  return result.count > 0;
}

/** The cover of a book on this reader's shelf, or null. 书架上某本书的封面。 */
export async function getShelfBookCover(
  userId: string,
  bookId: string
): Promise<{ data: Buffer; mimeType: string } | null> {
  if (!(await isBookOnShelf(userId, bookId))) return null;
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    select: { cover: true, coverMime: true },
  });
  if (!book?.cover || !book.coverMime) return null;
  return { data: Buffer.from(book.cover), mimeType: book.coverMime };
}
