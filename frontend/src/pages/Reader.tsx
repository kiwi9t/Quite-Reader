import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import s from "./Reader.module.css";
import { useApp } from "../app/AppContext";
import { ButtonLink, Spinner, ThemeToggle } from "../components/ui";
import {
  findPrepared,
  loadBook,
  loadProgress,
  readableChapters,
  saveProgress,
  saveWords,
  type PreparedChapter,
} from "../lib/bookSource";
import { buildUserInput, explanationLanguageOf, readingMinutes } from "../lib/readerProfile";
import type { WordStatus } from "../api/progress";
import type { ParsedBook } from "../types/book";

type Severity = "low" | "medium" | "high";

interface Mark {
  id: string;
  text: string;
  meaning: string;
  severity: Severity;
  wordType?: string;
  sentence?: string;
  why?: string;
}

const STATUSES: WordStatus[] = ["known", "fuzzy", "forgot"];

/** Word marks are keyed by the word, so they carry across explanation languages. */
const keyOf = (mark: Mark) => mark.text.toLowerCase();
const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function ReaderPage() {
  const { bookId = "", chapter: chapterParam = "1" } = useParams();
  const chapterIndex = Number(chapterParam);
  const navigate = useNavigate();
  const { t, settings, lang } = useApp();

  const [book, setBook] = useState<ParsedBook | null>(null);
  const [prepared, setPrepared] = useState<PreparedChapter | null>(null);
  const [status, setStatus] = useState<Record<string, WordStatus>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pct, setPct] = useState(0);
  const articleRef = useRef<HTMLElement>(null);
  const restoreTo = useRef<number | null>(null);

  const request = useMemo(
    () => ({ userInput: buildUserInput(settings), explanationLanguage: explanationLanguageOf(lang) }),
    [settings, lang]
  );

  useEffect(() => {
    let active = true;
    setPrepared(null);
    setSelectedId(null);
    setPct(0);
    (async () => {
      const loaded = await loadBook(bookId);
      if (!active) return;
      if (!loaded) return navigate("/shelf", { replace: true });
      setBook(loaded);
      const [found, progress] = await Promise.all([
        findPrepared(bookId, chapterIndex, request),
        loadProgress(bookId, loaded, lang),
      ]);
      if (!active) return;
      if (!found) return navigate(`/book/${bookId}?ch=${chapterIndex}`, { replace: true });
      restoreTo.current = progress.currentChapterIndex === chapterIndex ? progress.chapterProgress ?? 0 : 0;
      setPrepared(found);
      setStatus(found.wordStatus);
      void saveProgress(bookId, { currentChapterIndex: chapterIndex }).catch(() => {});
    })().catch(() => active && navigate(`/book/${bookId}`, { replace: true }));
    return () => {
      active = false;
    };
  }, [bookId, chapterIndex, request, navigate]);

  const chapters = useMemo(() => (book ? readableChapters(book) : []), [book]);
  const position = chapters.findIndex((c) => c.index === chapterIndex);
  const chapter = chapters[position] ?? book?.chapters.find((c) => c.index === chapterIndex) ?? null;
  const prev = position > 0 ? chapters[position - 1] : null;
  const next = position >= 0 && position < chapters.length - 1 ? chapters[position + 1] : null;

  const marks = useMemo(() => (prepared ? collectMarks(prepared) : []), [prepared]);
  const selected = marks.find((m) => m.id === selectedId) ?? null;
  const knownCount = marks.filter((m) => status[keyOf(m)] === "known").length;

  // Restore the reading position once the text is on the page.
  useEffect(() => {
    if (!prepared || restoreTo.current === null) return;
    const target = restoreTo.current;
    restoreTo.current = null;
    requestAnimationFrame(() => {
      const el = articleRef.current;
      if (!el || target <= 0.02) return window.scrollTo({ top: 0 });
      const top = el.offsetTop + (el.offsetHeight - window.innerHeight) * target;
      window.scrollTo({ top: Math.max(0, top) });
    });
  }, [prepared]);

  // Track and save how far into the chapter the reader is.
  useEffect(() => {
    if (!prepared) return;
    let timer = 0;
    let last = -1;
    const onScroll = () => {
      const el = articleRef.current;
      if (!el) return;
      const span = Math.max(1, el.offsetHeight - window.innerHeight);
      const value = Math.min(1, Math.max(0, (window.scrollY - el.offsetTop) / span));
      setPct(value);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (Math.abs(value - last) < 0.01) return;
        last = value;
        void saveProgress(bookId, { currentChapterIndex: chapterIndex, chapterProgress: value }).catch(() => {});
      }, 1200);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timer);
    };
  }, [prepared, bookId, chapterIndex]);

  const select = useCallback((id: string | null) => {
    setSelectedId((current) => (current === id ? null : id));
    if (id) setSheetOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedId(null);
        setSheetOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const setWordStatus = (key: string, value: WordStatus) => {
    const nextStatus = { ...status, [key]: value };
    setStatus(nextStatus);
    void saveWords(bookId, chapterIndex, nextStatus).catch(() => {});
  };

  const paragraphs = useMemo(() => {
    if (!chapter) return [];
    return chapter.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [chapter]);

  if (!book || !chapter || !prepared) {
    return (
      <div className={s.loading}>
        <Spinner /> {t.common.loading}
      </div>
    );
  }

  const minutesLeft = Math.max(1, Math.round(readingMinutes(chapter.wordCount) * (1 - pct)));
  const chapterHref = (index: number) => `/book/${bookId}?ch=${index}`;
  const title = chapter.title || t.common.chapterN(chapter.index);

  const detail = selected && (
    <WordDetail mark={selected} status={status[keyOf(selected)]} onStatus={(v) => setWordStatus(keyOf(selected), v)} />
  );

  const list = (
    <ul className={s.list}>
      {marks.map((m) => (
        <li key={m.id}>
          <button
            type="button"
            className={s.listItem}
            aria-pressed={m.id === selectedId}
            onClick={() => {
              select(m.id);
              document.getElementById(`mark-${m.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
            }}
          >
            <span className={s.listWord}>{m.text}</span>
            <span className={s.listStatus} data-status={status[keyOf(m)] ?? "none"}>
              {status[keyOf(m)] ? t.reader.status[status[keyOf(m)]] : ""}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={s.root} lang="en">
      <div className={s.progressBar} aria-hidden="true">
        <span style={{ transform: `scaleX(${pct})` }} />
      </div>
      <header className={s.bar} lang={lang === "zh" ? "zh-CN" : lang}>
        <Link to={chapterHref(chapter.index)} className={s.barBack}>
          ← <span className={s.barBackText}>{t.reader.overview}</span>
        </Link>
        <span className={s.barTitle}>{book.title}</span>
        <div className={s.barActions}>
          <span className={s.barProgress}>{t.reader.progress(Math.round(pct * 100), minutesLeft)}</span>
          <ThemeToggle />
        </div>
      </header>

      <div className={s.layout}>
        <article ref={articleRef} className={s.article}>
          {!/\bchapter\b|^\d/i.test(title) && (
            <p className={s.kicker} lang={lang === "zh" ? "zh-CN" : lang}>
              {t.common.chapterN(chapter.index)}
            </p>
          )}
          <h1 className={s.title}>{title}</h1>
          {paragraphs.map((paragraph, i) => (
            <p key={i} className={s.para}>
              {annotate(paragraph, marks, selectedId, select, i)}
            </p>
          ))}
          <footer className={s.end} lang={lang === "zh" ? "zh-CN" : lang}>
            <p>{t.reader.end}</p>
            <div className={s.endNav}>
              {prev ? (
                <ButtonLink to={chapterHref(prev.index)} variant="secondary">
                  {t.reader.prev}
                </ButtonLink>
              ) : (
                <span />
              )}
              {next && <ButtonLink to={chapterHref(next.index)}>{t.reader.next}</ButtonLink>}
            </div>
          </footer>
        </article>

        <aside className={s.panel} lang={lang === "zh" ? "zh-CN" : lang}>
          <div className={s.panelHead}>
            <h2>{t.reader.words}</h2>
            <span className={s.muted}>{t.reader.learned(knownCount, marks.length)}</span>
          </div>
          {detail ?? <p className={s.hint}>{t.reader.hint}</p>}
          {list}
        </aside>
      </div>

      {/* Phones: a sheet for the chosen word, or the whole list. */}
      <div className={s.mobileDock} lang={lang === "zh" ? "zh-CN" : lang}>
        {sheetOpen ? (
          <div className={s.sheet} role="dialog" aria-label={t.reader.words}>
            <div className={s.sheetHead}>
              <span className={s.muted}>{t.reader.learned(knownCount, marks.length)}</span>
              <button
                type="button"
                className={s.sheetClose}
                onClick={() => {
                  setSheetOpen(false);
                  setSelectedId(null);
                }}
              >
                {t.common.close}
              </button>
            </div>
            <div className={s.sheetBody}>{detail ?? list}</div>
          </div>
        ) : (
          <button type="button" className={s.dockButton} onClick={() => setSheetOpen(true)}>
            {t.reader.showWords}
            <span className={s.dockCount}>{marks.length}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function WordDetail({
  mark,
  status,
  onStatus,
}: {
  mark: Mark;
  status: WordStatus | undefined;
  onStatus: (value: WordStatus) => void;
}) {
  const { t } = useApp();
  return (
    <div className={s.detail} key={mark.id}>
      <div className={s.detailHead}>
        <span className={s.detailWord} lang="en">
          {mark.text}
        </span>
        {mark.wordType && <span className={s.muted}>{mark.wordType}</span>}
      </div>
      <p className={s.detailMeaning}>{mark.meaning}</p>
      {mark.why && <p className={s.detailWhy}>{mark.why}</p>}
      {mark.sentence && (
        <blockquote className={s.detailSentence} lang="en">
          {mark.sentence}
        </blockquote>
      )}
      <div className={s.statusRow} role="group" aria-label={mark.text}>
        {STATUSES.map((value) => (
          <button
            key={value}
            type="button"
            className={s.statusButton}
            data-status={value}
            aria-pressed={status === value}
            onClick={() => onStatus(value)}
          >
            {t.reader.status[value]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Key words plus inline notes, one entry per word, hardest first. */
function collectMarks(prepared: PreparedChapter): Mark[] {
  const byText = new Map<string, Mark>();
  for (const v of prepared.preview.previewCards.vocabulary) {
    const key = v.text.trim().toLowerCase();
    if (!key || byText.has(key)) continue;
    byText.set(key, {
      id: v.id,
      text: v.text.trim(),
      meaning: v.meaningInContextZh,
      severity: v.severity,
      wordType: v.wordType,
      sentence: v.sourceSentence,
      why: v.whyItMatters,
    });
  }
  for (const a of prepared.preview.inlineAnnotations) {
    const key = a.text.trim().toLowerCase();
    if (!key || byText.has(key)) continue;
    byText.set(key, { id: a.id, text: a.text.trim(), meaning: a.meaningInContextZh, severity: a.severity, sentence: a.sentence });
  }
  return [...byText.values()].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

const firstSeen = new WeakMap<Mark[], Set<string>>();

/** Wrap each key word in the paragraph. Only the first match in the chapter gets the anchor id. */
function annotate(
  text: string,
  marks: Mark[],
  selectedId: string | null,
  onSelect: (id: string) => void,
  paragraphIndex: number
): ReactNode {
  const found: Array<{ start: number; end: number; mark: Mark }> = [];
  const claimed: boolean[] = [];
  // Longer phrases first so "turn up" wins over "turn".
  for (const mark of [...marks].sort((a, b) => b.text.length - a.text.length)) {
    const regex = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(mark.text)}(?![\\p{L}\\p{N}])`, "giu");
    for (const match of text.matchAll(regex)) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      let free = true;
      for (let i = start; i < end; i++) if (claimed[i]) free = false;
      if (!free) continue;
      for (let i = start; i < end; i++) claimed[i] = true;
      found.push({ start, end, mark });
    }
  }
  if (found.length === 0) return text;
  found.sort((a, b) => a.start - b.start);

  if (paragraphIndex === 0) firstSeen.set(marks, new Set());
  const seen = firstSeen.get(marks) ?? new Set<string>();

  const nodes: ReactNode[] = [];
  let cursor = 0;
  found.forEach(({ start, end, mark }, i) => {
    if (start > cursor) nodes.push(text.slice(cursor, start));
    const anchor = !seen.has(mark.id);
    seen.add(mark.id);
    nodes.push(
      <button
        key={i}
        type="button"
        id={anchor ? `mark-${mark.id}` : undefined}
        className={s.mark}
        data-level={mark.severity}
        aria-pressed={selectedId === mark.id}
        onClick={() => onSelect(mark.id)}
      >
        {text.slice(start, end)}
      </button>
    );
    cursor = end;
  });
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
