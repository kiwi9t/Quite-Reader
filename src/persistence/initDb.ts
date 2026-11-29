import { Client } from "pg";
import { getDatabaseUrl } from "./databaseUrl";

// Idempotent schema setup for Postgres (e.g. Supabase). Mirrors prisma/schema.prisma.
const TABLES = [
  "UserProfileCache",
  "Book",
  "Chapter",
  "ChapterAnalysisCache",
  "NonSpoilerContextCache",
  "ReadingProgressRecord",
  "UserSettings",
  "UserBook",
  "UserReadingProgress",
  "UserChapterState",
] as const;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "UserProfileCache" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userInputHash" TEXT NOT NULL,
  "userInputJson" TEXT NOT NULL,
  "profileJson" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "Book" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "contentHash" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "author" TEXT,
  "sourceType" TEXT NOT NULL,
  "metadataJson" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "Chapter" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "bookId" TEXT NOT NULL,
  "chapterHash" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "index" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "wordCount" INTEGER NOT NULL,
  "sourceHref" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Chapter_bookId_fkey"
    FOREIGN KEY ("bookId") REFERENCES "Book" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "ChapterAnalysisCache" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "chapterHash" TEXT NOT NULL,
  "userProfileHash" TEXT NOT NULL,
  "analysisJson" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "NonSpoilerContextCache" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "chapterHash" TEXT NOT NULL,
  "readingProgressHash" TEXT NOT NULL,
  "contextJson" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "ReadingProgressRecord" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "readingProgressHash" TEXT NOT NULL,
  "bookTitle" TEXT NOT NULL,
  "currentChapterIndex" INTEGER NOT NULL,
  "currentChapterTitle" TEXT NOT NULL,
  "safePreviousSummary" TEXT,
  "progressJson" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

-- Per-user settings; "userId" is the Supabase Auth user id.
CREATE TABLE IF NOT EXISTS "UserSettings" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT,
  "settingsJson" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

-- Books on each signed-in reader's shelf.
CREATE TABLE IF NOT EXISTS "UserBook" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastOpenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserBook_bookId_fkey"
    FOREIGN KEY ("bookId") REFERENCES "Book" ("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserBook_userId_bookId_key"
  ON "UserBook"("userId", "bookId");
CREATE INDEX IF NOT EXISTS "UserBook_userId_lastOpenedAt_idx"
  ON "UserBook"("userId", "lastOpenedAt");

-- Reading progress and per-chapter state for signed-in readers.
CREATE TABLE IF NOT EXISTS "UserReadingProgress" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "currentChapterIndex" INTEGER,
  "safePreviousSummary" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserReadingProgress_userId_bookId_key"
  ON "UserReadingProgress"("userId", "bookId");

CREATE TABLE IF NOT EXISTS "UserChapterState" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "bookId" TEXT NOT NULL,
  "chapterIndex" INTEGER NOT NULL,
  "userInputJson" TEXT,
  "previewJson" TEXT,
  "wordStatusJson" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "UserChapterState_userId_bookId_chapterIndex_key"
  ON "UserChapterState"("userId", "bookId", "chapterIndex");

CREATE UNIQUE INDEX IF NOT EXISTS "UserProfileCache_userInputHash_key"
  ON "UserProfileCache"("userInputHash");
CREATE UNIQUE INDEX IF NOT EXISTS "Book_contentHash_key"
  ON "Book"("contentHash");
CREATE UNIQUE INDEX IF NOT EXISTS "Chapter_chapterHash_key"
  ON "Chapter"("chapterHash");
CREATE UNIQUE INDEX IF NOT EXISTS "Chapter_bookId_index_key"
  ON "Chapter"("bookId", "index");
CREATE UNIQUE INDEX IF NOT EXISTS "ChapterAnalysisCache_chapterHash_userProfileHash_key"
  ON "ChapterAnalysisCache"("chapterHash", "userProfileHash");
CREATE UNIQUE INDEX IF NOT EXISTS "NonSpoilerContextCache_chapterHash_readingProgressHash_key"
  ON "NonSpoilerContextCache"("chapterHash", "readingProgressHash");
CREATE UNIQUE INDEX IF NOT EXISTS "ReadingProgressRecord_readingProgressHash_key"
  ON "ReadingProgressRecord"("readingProgressHash");

-- Columns added after the tables first shipped. ADD COLUMN IF NOT EXISTS keeps
-- this safe to run on every deploy against an existing database.
ALTER TABLE "Book" ADD COLUMN IF NOT EXISTS "cover" BYTEA;
ALTER TABLE "Book" ADD COLUMN IF NOT EXISTS "coverMime" TEXT;
ALTER TABLE "UserReadingProgress" ADD COLUMN IF NOT EXISTS "chapterProgress" DOUBLE PRECISION;
ALTER TABLE "UserChapterState" ADD COLUMN IF NOT EXISTS "previewsJson" TEXT;

-- Row Level Security with no policies: Supabase's anon/authenticated API keys
-- cannot read or write these tables. The backend connects as the table owner
-- via DATABASE_URL, which is not subject to RLS.
${TABLES.map((t) => `ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`).join("\n")}
`;

async function main() {
  const client = new Client({ connectionString: getDatabaseUrl() });
  await client.connect();

  try {
    await client.query(SCHEMA_SQL);
  } finally {
    await client.end();
  }

  console.log("Postgres persistence schema is ready.");
}

main().catch((error) => {
  console.error("Failed to initialise database schema:", error);
  process.exit(1);
});
