import { requestJson } from "./client";
import type { ParsedBook } from "../types/book";

/**
 * Add a book. The file is hashed in the browser first: if the server has
 * already parsed it, the parsed book comes back without uploading or parsing
 * again. 先算哈希，服务器解析过的书不再上传和解析。
 */
export async function uploadBook(file: File): Promise<ParsedBook> {
  const filename = encodeURIComponent(file.name || "upload.bin");

  const hash = await sha256(file).catch(() => null);
  if (hash) {
    const known = await requestJson<ParsedBook | null>(
      `/api/book/by-hash/${hash}?filename=${filename}`
    ).catch(() => null);
    if (known) return known;
  }

  return requestJson<ParsedBook>(`/api/book/upload?filename=${filename}`, {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
    },
    body: file,
  });
}

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
