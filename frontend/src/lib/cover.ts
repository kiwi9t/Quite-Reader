// Covers for books without one (TXT, Markdown, EPUBs with no image):
// a cloth colour picked from the title, so a book always gets the same cover.

const CLOTHS: Array<{ bg: string; ink: string; sub: string }> = [
  { bg: "#2f4a44", ink: "#ead9b4", sub: "#b9c9b8" },
  { bg: "#8f3f2c", ink: "#f8e6d6", sub: "#e6b9a4" },
  { bg: "#2f3f6e", ink: "#e1e6f6", sub: "#aeb9e0" },
  { bg: "#5b4a2a", ink: "#f2e4c4", sub: "#cdb98e" },
  { bg: "#4a2f4f", ink: "#f0dfee", sub: "#c9a9c5" },
  { bg: "#3d4a2a", ink: "#e9ecd0", sub: "#bcc59b" },
];

export function clothFor(title: string) {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return CLOTHS[hash % CLOTHS.length];
}
