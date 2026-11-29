import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";

import styles from "./ui.module.css";
import { useApp } from "../app/AppContext";
import { UI_LANGUAGES, MESSAGES } from "../i18n";
import type { UiLanguage } from "../api/me";
import { clothFor } from "../lib/cover";
import type { UiError } from "../lib/errors";

type Variant = "primary" | "secondary" | "ghost" | "danger";

function buttonClass(variant: Variant = "primary", size?: "small", block?: boolean) {
  return [styles.button, styles[variant], size === "small" && styles.small, block && styles.block]
    .filter(Boolean)
    .join(" ");
}

export function Button({
  variant,
  size,
  block,
  busy,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "small"; block?: boolean; busy?: boolean }) {
  return (
    <button {...rest} className={[buttonClass(variant, size, block), className].filter(Boolean).join(" ")}>
      {busy && <span className={styles.spinner} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  block,
  className,
  ...rest
}: LinkProps & { variant?: Variant; size?: "small"; block?: boolean }) {
  return <Link {...rest} className={[buttonClass(variant, size, block), className].filter(Boolean).join(" ")} />;
}

export function Spinner() {
  return <span className={styles.spinner} aria-hidden="true" />;
}

export function ErrorNote({ error }: { error: UiError | null }) {
  const { t } = useApp();
  if (!error) return null;
  return (
    <div className={styles.error} role="alert">
      <span>{error.message}</span>
      {error.requestId && <span className={styles.errorId}>{t.common.errorId(error.requestId)}</span>}
    </div>
  );
}

export function LanguageSelect({ id = "ui-language" }: { id?: string }) {
  const { lang, setLang, t } = useApp();
  return (
    <>
      <label htmlFor={id} className="visually-hidden">
        {t.common.interfaceLanguage}
      </label>
      <select
        id={id}
        className={styles.langSelect}
        value={lang}
        onChange={(event) => setLang(event.target.value as UiLanguage)}
      >
        {UI_LANGUAGES.map((code) => (
          <option key={code} value={code}>
            {MESSAGES[code].langName}
          </option>
        ))}
      </select>
    </>
  );
}

export function ThemeToggle() {
  const { theme, setTheme, t } = useApp();
  const night = theme === "night";
  return (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={night ? t.common.dayMode : t.common.nightMode}
      title={night ? t.common.dayMode : t.common.nightMode}
      onClick={() => setTheme(night ? "day" : "night")}
    >
      {night ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20 14.6A8 8 0 0 1 9.4 4a8 8 0 1 0 10.6 10.6Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

export function BrandMark() {
  // An open book with a lamp glow: the product's one mark.
  return (
    <svg className={styles.brandMark} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 6.5c3-1.2 6-1 9 1v12c-3-2-6-2.2-9-1v-12Z" fill="var(--accent)" opacity="0.9" />
      <path d="M21 6.5c-3-1.2-6-1-9 1v12c3-2 6-2.2 9-1v-12Z" fill="var(--accent)" opacity="0.55" />
      <circle cx="12" cy="3.2" r="1.6" fill="var(--mark-ink)" />
    </svg>
  );
}

export function TopBar({ children }: { children?: ReactNode }) {
  const { t, isGuest, auth } = useApp();
  return (
    <header className={styles.topbar}>
      <div className={styles.topbarInner}>
        <Link to={isGuest && auth.ready ? "/" : "/shelf"} className={styles.brand}>
          <BrandMark />
          {t.common.appName}
        </Link>
        <div className={styles.topActions}>
          {children}
          <span className={styles.hideNarrow}>
            <LanguageSelect id="topbar-language" />
          </span>
          <ThemeToggle />
          <Link to="/settings" className={styles.iconButton} aria-label={t.common.settings} title={t.common.settings}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="8" r="3.6" stroke="currentColor" strokeWidth="1.7" />
              <path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function BookCover({
  title,
  author,
  imageUrl,
  className,
}: {
  title: string;
  author?: string | null;
  imageUrl?: string | null;
  className?: string;
}) {
  const cloth = clothFor(title);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);
  const showImage = imageUrl && !failed;
  return (
    <div className={[styles.cover, className].filter(Boolean).join(" ")} style={{ background: cloth.bg, color: cloth.ink }} aria-hidden="true">
      {showImage ? (
        <img className={styles.coverImg} src={imageUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <>
          <div>
            <div className={styles.coverTitle}>{title}</div>
            <div className={styles.coverRule} style={{ background: cloth.sub }} />
          </div>
          {author && (
            <div className={styles.coverAuthor} style={{ color: cloth.sub }}>
              {author}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useApp();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className={styles.backdrop} onClick={onCancel}>
      <div
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="confirm-title">{title}</h2>
        <p>{body}</p>
        <div className={styles.dialogActions}>
          <Button variant="secondary" onClick={onCancel} autoFocus>
            {t.common.cancel}
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className={styles.segmented} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.segment}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
