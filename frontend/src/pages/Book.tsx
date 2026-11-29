import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import s from "./Book.module.css";
import { useApp } from "../app/AppContext";
import { BookCover, Button, ButtonLink, ErrorNote, Spinner, TopBar } from "../components/ui";
import { fetchCoverUrl } from "../api/library";
import {
  findPrepared,
  loadBook,
  loadProgress,
  prepareChapter,
  readableChapters,
  saveProgress,
  GUEST_BOOK_ID,
  type BookProgressView,
  type PreparedChapter,
} from "../lib/bookSource";
import { buildUserInput, explanationLanguageOf, levelShort, readingMinutes } from "../lib/readerProfile";
import { toUiError, type UiError } from "../lib/errors";
import { languageName } from "../i18n";
import type { ParsedBook } from "../types/book";

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

export function BookPage() {
  const { bookId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const app = useApp();
  const { t, settings, lang, isGuest } = app;

  const [book, setBook] = useState<ParsedBook | null>(null);
  const [progress, setProgress] = useState<BookProgressView | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<UiError | null>(null);
  const [prepared, setPrepared] = useState<PreparedChapter | null>(null);
  const [checking, setChecking] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  const [summary, setSummary] = useState("");

  const request = useMemo(
    () => ({ userInput: buildUserInput(settings), explanationLanguage: explanationLanguageOf(lang) }),
    [settings, lang]
  );

  useEffect(() => {
    let active = true;
    setBook(null);
    setLoadError(null);
    loadBook(bookId)
      .then(async (loaded) => {
        if (!active) return;
        if (!loaded) {
          navigate("/shelf", { replace: true });
          return;
        }
        setBook(loaded);
        const p = await loadProgress(bookId, loaded, lang);
        if (!active) return;
        setProgress(p);
        setSummary(p.safePreviousSummary);
      })
      .catch((err) => active && setLoadError(toUiError(err, t)));
    if (bookId !== GUEST_BOOK_ID && !isGuest) void fetchCoverUrl(bookId).then((url) => active && setCover(url));
    return () => {
      active = false;
    };
    // t only formats errors
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, isGuest, navigate, lang]);

  const chapters = useMemo(() => (book ? readableChapters(book) : []), [book]);
  const requested = Number(params.get("ch"));
  const chapter =
    chapters.find((c) => c.index === requested) ??
    chapters.find((c) => c.index === progress?.currentChapterIndex) ??
    chapters[0] ??
    null;

  // Look for an overview already prepared for this reader.
  useEffect(() => {
    if (!book || !chapter) return;
    let active = true;
    setPrepared(null);
    setError(null);
    setChecking(true);
    findPrepared(bookId, chapter.index, request)
      .then((found) => active && setPrepared(found))
      .catch(() => active && setPrepared(null))
      .finally(() => active && setChecking(false));
    return () => {
      active = false;
    };
  }, [book, bookId, chapter, request]);

  const onPrepare = async () => {
    if (!book || !chapter) return;
    setPreparing(true);
    setError(null);
    try {
      if (summary !== (progress?.safePreviousSummary ?? "")) {
        void saveProgress(bookId, { safePreviousSummary: summary }).catch(() => {});
      }
      const result = await prepareChapter({
        bookId,
        book,
        chapter,
        request,
        safePreviousSummary: summary,
        provider: app.provider,
        deepseekApiKey: app.provider === "deepseek" ? app.deepseekKey?.apiKey : undefined,
      });
      setPrepared(result);
      setProgress((p) => (p ? { ...p, prepared: new Set(p.prepared).add(chapter.index) } : p));
    } catch (err) {
      setError(toUiError(err, t));
    } finally {
      setPreparing(false);
    }
  };

  if (loadError) {
    return (
      <>
        <TopBar />
        <main className={s.center}>
          <ErrorNote error={loadError} />
          <ButtonLink to="/shelf" variant="secondary">
            {t.book.backToShelf}
          </ButtonLink>
        </main>
      </>
    );
  }

  if (!book || !chapter) {
    return (
      <>
        <TopBar />
        <main className={s.center}>
          <Spinner /> {t.common.loading}
        </main>
      </>
    );
  }

  const words = prepared
    ? [...prepared.preview.previewCards.vocabulary].sort(
        (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
      )
    : [];
  const needsKey = error?.code === "BAD_REQUEST" && /api key/i.test(error.message);
  const explainLang = prepared?.preview.explanationLanguage ?? "zh";

  const chapterList = (
    <ol className={s.chapterList}>
      {chapters.map((c) => {
        const active = c.index === chapter.index;
        return (
          <li key={c.id}>
            <button
              type="button"
              className={s.chapterItem}
              aria-current={active ? "true" : undefined}
              onClick={() => setParams({ ch: String(c.index) })}
            >
              <span className={s.chapterNum}>{c.index}</span>
              <span className={s.chapterName}>{c.title || t.common.chapterN(c.index)}</span>
              {progress?.prepared.has(c.index) && (
                <span className={s.ready} title={t.book.ready}>
                  <span className="visually-hidden">{t.book.ready}</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );

  return (
    <>
      <TopBar />
      <div className={s.layout}>
        <aside className={s.side}>
          <Link to="/shelf" className={s.back}>
            ← {t.book.backToShelf}
          </Link>
          <div className={s.bookHead}>
            <div className={s.bookCover}>
              <BookCover title={book.title} author={book.author} imageUrl={cover} />
            </div>
            <div className={s.bookInfo}>
              <h1 className={s.bookTitle}>{book.title}</h1>
              <p className={s.muted}>
                {[book.author, t.common.chapterCount(chapters.length)].filter(Boolean).join(", ")}
              </p>
            </div>
          </div>
          <details className={s.mobileChapters}>
            <summary>
              {t.book.menu}: {chapter.title || t.common.chapterN(chapter.index)}
            </summary>
            {chapterList}
          </details>
          <nav className={s.desktopChapters} aria-label={t.book.chapters}>
            <h2 className={s.sideTitle}>{t.book.chapters}</h2>
            {chapterList}
          </nav>
        </aside>

        <main className={s.main} key={chapter.index}>
          <header className={s.chapterHead}>
            <div>
              <p className={s.muted}>
                {t.common.chapterN(chapter.index)}, {t.book.chapterMeta(chapter.wordCount, readingMinutes(chapter.wordCount))}
              </p>
              <h2 className={s.chapterTitle}>{chapter.title || t.common.chapterN(chapter.index)}</h2>
            </div>
            {prepared && (
              <ButtonLink to={`/book/${bookId}/read/${chapter.index}`} className={s.startButton}>
                {t.book.startReading}
              </ButtonLink>
            )}
          </header>

          {checking ? (
            <div className={s.skeleton} aria-busy="true">
              <span />
              <span />
              <span />
            </div>
          ) : prepared ? (
            <div className={s.overview}>
              <section className={s.before}>
                <h3>{t.book.beforeYouRead}</h3>
                <p>{prepared.preview.chapterHeader.nonSpoilerPreview}</p>
                <p className={s.safe}>{t.book.noSpoilers}</p>
              </section>

              <div className={s.columns}>
                <section className={s.words}>
                  <div className={s.sectionHead}>
                    <h3>{t.book.keyWords}</h3>
                    <span className={s.muted}>{t.book.keyWordsSub}</span>
                  </div>
                  <ul className={s.wordList}>
                    {words.map((word, i) => (
                      <li key={word.id} className={s.word} style={{ animationDelay: `${i * 40}ms` }}>
                        <span className={s.wordText}>{word.text}</span>
                        <span className={s.wordMeaning}>
                          {word.meaningInContextZh}
                          {word.whyItMatters && <span className={s.wordWhy}>{word.whyItMatters}</span>}
                        </span>
                        <span className={s.severity} data-level={word.severity}>
                          {t.book.severity[word.severity]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className={s.context}>
                  <h3>{t.book.background}</h3>
                  {prepared.preview.previewCards.context.length === 0 ? (
                    <p className={s.muted}>{t.book.noBackground}</p>
                  ) : (
                    prepared.preview.previewCards.context.map((item) => (
                      <div key={item.id} className={s.contextCard}>
                        <div className={s.contextTopic}>{item.topic}</div>
                        <p>{item.explanationZh}</p>
                      </div>
                    ))
                  )}
                  <p className={s.generatedFor}>
                    {t.book.generatedFor(levelShort(settings), languageName(explainLang, lang))}{" "}
                    <Link to="/settings">{t.book.changeInSettings}</Link>
                  </p>
                </section>
              </div>
            </div>
          ) : (
            <section className={s.prepare}>
              {preparing ? (
                <div className={s.preparing} role="status">
                  <div className={s.preparingLines} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  <p>{t.book.preparing}</p>
                </div>
              ) : (
                <>
                  <p className={s.prepareSub}>{t.book.prepareSub}</p>
                  {chapter.index > 1 && (
                    <div className={s.field}>
                      <label htmlFor="prev-summary">{t.book.summaryLabel}</label>
                      <textarea
                        id="prev-summary"
                        value={summary}
                        maxLength={5000}
                        placeholder={t.book.summaryPh}
                        onChange={(event) => setSummary(event.target.value)}
                      />
                    </div>
                  )}
                  <div>
                    <Button onClick={onPrepare}>{t.book.prepare}</Button>
                  </div>
                </>
              )}
              {needsKey ? (
                <div className={s.keyNote}>
                  <p>{t.book.needsKey}</p>
                  <ButtonLink to="/settings" variant="secondary" size="small">
                    {t.book.openSettings}
                  </ButtonLink>
                </div>
              ) : (
                <ErrorNote error={error} />
              )}
            </section>
          )}
        </main>
      </div>
    </>
  );
}
