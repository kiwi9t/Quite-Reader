import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import s from "./Shelf.module.css";
import { useApp } from "../app/AppContext";
import { BookCover, ButtonLink, ConfirmDialog, ErrorNote, Spinner, TopBar } from "../components/ui";
import { fetchCoverUrl, listMyBooks, removeMyBook, type ShelfBook } from "../api/library";
import { uploadBook } from "../api/uploadBook";
import { guestStore } from "../lib/guestStore";
import { GUEST_BOOK_ID } from "../lib/bookSource";
import { toUiError, type UiError } from "../lib/errors";
import { ApiClientError } from "../types/api";
import type { ParsedBook } from "../types/book";

interface ShelfItem {
  id: string;
  title: string;
  author: string | null;
  chapterCount: number;
  hasCover: boolean;
  currentChapterIndex: number | null;
  chapterProgress: number | null;
}

const ACCEPT = ".epub,.txt,.md,.markdown";
const MB = 1024 * 1024;

export function ShelfPage() {
  const { t, isGuest, auth, limits } = useApp();
  const navigate = useNavigate();
  const [items, setItems] = useState<ShelfItem[] | null>(null);
  const [maxBooks, setMaxBooks] = useState(50);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [error, setError] = useState<UiError | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [removing, setRemoving] = useState<ShelfItem | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      if (isGuest) {
        const [book, progress] = await Promise.all([guestStore.getBook(), guestStore.getProgress()]);
        setItems(
          book
            ? [
                {
                  id: GUEST_BOOK_ID,
                  title: book.title,
                  author: book.author ?? null,
                  chapterCount: book.chapters.length,
                  hasCover: false,
                  currentChapterIndex: progress.currentChapterIndex,
                  chapterProgress: progress.chapterProgress,
                },
              ]
            : []
        );
        return;
      }
      const data = await listMyBooks();
      setMaxBooks(data.maxBooks);
      setItems(data.books.map(fromShelfBook));
    } catch (err) {
      setError(toUiError(err, t));
      setItems([]);
    }
  }, [isGuest, t]);

  useEffect(() => {
    if (auth.ready) void load();
  }, [auth.ready, load]);

  // Covers need the sign-in token, so they load as object URLs.
  useEffect(() => {
    if (!items || isGuest) return;
    let active = true;
    const created: string[] = [];
    for (const item of items) {
      if (!item.hasCover || covers[item.id]) continue;
      void fetchCoverUrl(item.id).then((url) => {
        if (!url) return;
        created.push(url);
        if (active) setCovers((current) => ({ ...current, [item.id]: url }));
      });
    }
    return () => {
      active = false;
    };
    // covers is only read to skip ones already loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, isGuest]);

  const sizeLimit = isGuest
    ? limits?.maxGuestUploadBytes ?? 5 * MB
    : limits?.maxUploadBytes ?? 20 * MB;

  const startUpload = (file: File) => {
    setError(null);
    if (file.size > sizeLimit) {
      const mb = Math.round(sizeLimit / MB);
      setError({ message: isGuest ? t.shelf.tooLargeGuest(mb) : t.shelf.tooLarge(mb) });
      return;
    }
    if (isGuest && items && items.length > 0) {
      setPendingFile(file);
      return;
    }
    void upload(file);
  };

  const upload = async (file: File) => {
    setPendingFile(null);
    setUploading(true);
    try {
      const book: ParsedBook = await uploadBook(file);
      if (isGuest) {
        await guestStore.setBook(book);
        navigate(`/book/${GUEST_BOOK_ID}`);
        return;
      }
      if (book.shelfFull || !book.libraryBookId) {
        setError({ message: t.shelf.shelfFull(maxBooks) });
        return;
      }
      navigate(`/book/${book.libraryBookId}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "BODY_TOO_LARGE") {
        const mb = Math.round(sizeLimit / MB);
        setError({ message: isGuest ? t.shelf.tooLargeGuest(mb) : t.shelf.tooLarge(mb) });
      } else {
        setError(toUiError(err, t));
      }
    } finally {
      setUploading(false);
    }
  };

  const confirmRemove = async () => {
    const item = removing;
    setRemoving(null);
    if (!item) return;
    try {
      if (item.id === GUEST_BOOK_ID) await guestStore.removeBook();
      else await removeMyBook(item.id);
      setItems((current) => current?.filter((i) => i.id !== item.id) ?? null);
    } catch (err) {
      setError(toUiError(err, t));
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) startUpload(file);
  };

  const current = items?.find((item) => item.currentChapterIndex !== null) ?? null;

  return (
    <>
      <TopBar />
      <main className={s.main} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        {isGuest && (
          <div className={s.guestBanner}>
            <p>{t.shelf.guestBanner}</p>
            <ButtonLink to="/signin" variant="secondary" size="small">
              {t.common.signIn}
            </ButtonLink>
          </div>
        )}

        {current && (
          <section className={s.continue} aria-label={t.shelf.continueLabel}>
            <div className={s.continueCover}>
              <BookCover title={current.title} author={current.author} imageUrl={covers[current.id]} />
            </div>
            <div className={s.continueText}>
              <p className={s.continueLabel}>{t.shelf.continueLabel}</p>
              <h2 className={s.continueTitle}>{current.title}</h2>
              <p className={s.continueMeta}>
                {t.shelf.continueMeta(
                  current.currentChapterIndex ?? 1,
                  current.chapterCount,
                  Math.round((current.chapterProgress ?? 0) * 100)
                )}
              </p>
            </div>
            <ButtonLink
              to={`/book/${current.id}/read/${current.currentChapterIndex}`}
              className={s.continueButton}
            >
              {t.shelf.continueBtn}
            </ButtonLink>
          </section>
        )}

        <section className={s.shelf} aria-labelledby="shelf-title">
          <div className={s.shelfHead}>
            <h1 id="shelf-title" className={s.title}>
              {t.shelf.title}
            </h1>
            {items && items.length > 0 && <span className={s.count}>{t.shelf.count(items.length)}</span>}
          </div>

          <ErrorNote error={error} />

          {items === null ? (
            <div className={s.loading}>
              <Spinner /> {t.common.loading}
            </div>
          ) : (
            <ul className={s.grid}>
              {items.map((item, i) => (
                <li key={item.id} className={s.book} style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                  <Link to={`/book/${item.id}`} className={s.bookLink}>
                    <BookCover title={item.title} author={item.author} imageUrl={covers[item.id]} className={s.bookCover} />
                    <span className={s.bar} aria-hidden="true">
                      <span style={{ width: `${progressOf(item) * 100}%` }} />
                    </span>
                    <span className={s.bookTitle}>{item.title}</span>
                    <span className={s.bookMeta}>
                      {item.currentChapterIndex
                        ? t.shelf.onChapter(item.currentChapterIndex, item.chapterCount)
                        : t.shelf.notStarted}
                    </span>
                  </Link>
                  <button
                    type="button"
                    className={s.remove}
                    aria-label={`${t.common.remove}: ${item.title}`}
                    title={t.common.remove}
                    onClick={() => setRemoving(item)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </button>
                </li>
              ))}
              <li className={s.book}>
                <button
                  type="button"
                  className={s.uploadTile}
                  data-dragging={dragging}
                  disabled={uploading}
                  onClick={() => fileInput.current?.click()}
                  onDragEnter={() => setDragging(true)}
                  onDragLeave={() => setDragging(false)}
                >
                  {uploading ? (
                    <>
                      <Spinner />
                      <span>{t.shelf.uploading}</span>
                    </>
                  ) : (
                    <>
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      </svg>
                      <span className={s.uploadLabel}>{t.shelf.upload}</span>
                      <span className={s.uploadHint}>{t.shelf.uploadTypes}</span>
                    </>
                  )}
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept={ACCEPT}
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) startUpload(file);
                  }}
                />
              </li>
            </ul>
          )}

          {items && items.length === 0 && (
            <div className={s.empty}>
              <h2>{t.shelf.emptyTitle}</h2>
              <p>{t.shelf.emptySub}</p>
            </div>
          )}
        </section>
      </main>

      {pendingFile && items?.[0] && (
        <ConfirmDialog
          title={t.shelf.guestReplaceTitle}
          body={t.shelf.guestReplaceSub(items[0].title)}
          confirmLabel={t.shelf.guestReplace}
          danger
          onConfirm={() => void upload(pendingFile)}
          onCancel={() => setPendingFile(null)}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={t.shelf.removeTitle(removing.title)}
          body={t.shelf.removeSub}
          confirmLabel={t.common.remove}
          danger
          onConfirm={() => void confirmRemove()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}

function fromShelfBook(book: ShelfBook): ShelfItem {
  return {
    id: book.bookId,
    title: book.title,
    author: book.author,
    chapterCount: book.chapterCount,
    hasCover: Boolean(book.hasCover),
    currentChapterIndex: book.currentChapterIndex ?? null,
    chapterProgress: book.chapterProgress ?? null,
  };
}

/** Rough share of the book read: finished chapters plus the current one. */
function progressOf(item: ShelfItem): number {
  if (!item.currentChapterIndex || item.chapterCount === 0) return 0;
  const done = item.currentChapterIndex - 1 + (item.chapterProgress ?? 0);
  return Math.min(1, Math.max(0, done / item.chapterCount));
}

