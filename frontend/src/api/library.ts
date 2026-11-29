import { API_BASE_URL, requestJson } from "./client";
import { getAccessToken } from "../auth/supabase";
import type { ParsedBook } from "../types/book";

export interface ShelfBook {
  bookId: string;
  title: string;
  author: string | null;
  filename: string;
  sourceType: string;
  chapterCount: number;
  hasCover?: boolean;
  currentChapterIndex?: number | null;
  chapterProgress?: number | null;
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

/**
 * The cover needs the sign-in token, which an <img> cannot send, so it is
 * fetched as a blob and shown through an object URL. Null when there is none.
 */
export async function fetchCoverUrl(bookId: string): Promise<string | null> {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/me/books/${encodeURIComponent(bookId)}/cover`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) return null;
    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  }
}
