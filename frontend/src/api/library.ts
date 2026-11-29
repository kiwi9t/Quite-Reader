import { requestJson } from "./client";
import type { ParsedBook } from "../types/book";

export interface ShelfBook {
  bookId: string;
  title: string;
  author: string | null;
  filename: string;
  sourceType: string;
  chapterCount: number;
  uploadedAt: string;
  lastOpenedAt: string;
}

export function listMyBooks(): Promise<{ books: ShelfBook[]; maxBooks: number }> {
  return requestJson("/api/me/books");
}

export function openMyBook(bookId: string): Promise<ParsedBook> {
  return requestJson<ParsedBook>(`/api/me/books/${encodeURIComponent(bookId)}`);
}

export function removeMyBook(bookId: string): Promise<{ removed: boolean }> {
  return requestJson(`/api/me/books/${encodeURIComponent(bookId)}`, { method: "DELETE" });
}
