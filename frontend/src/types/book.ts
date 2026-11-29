export interface ParsedChapter {
  id: string;
  index: number;
  title: string;
  content: string;
  wordCount: number;
  sourceHref?: string;
}

export interface ParsedBook {
  title: string;
  author?: string;
  sourceType: string;
  chapters: ParsedChapter[];
  metadata?: Record<string, unknown>;
  /** Set when a signed-in reader has this book on their shelf. */
  libraryBookId?: string | null;
  /** True when the upload worked but the reader's shelf was already full. */
  shelfFull?: boolean;
}
