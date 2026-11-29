import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import styles from "./Landing.module.css";
import { useApp } from "../app/AppContext";
import { BrandMark, ButtonLink, Segmented, ThemeToggle } from "../components/ui";
import { MESSAGES, UI_LANGUAGES } from "../i18n";
import type { UiLanguage } from "../api/me";

/** The demo paragraph: the opening of the sample chapter, with its key words. */
const DEMO_WORDS = ["floorboards", "brass", "flicker"] as const;
type DemoWord = (typeof DEMO_WORDS)[number];

const GLOSSES: Record<DemoWord, Record<UiLanguage, { type: string; text: string }>> = {
  floorboards: {
    en: { type: "noun", text: "The long wooden boards that make up a floor." },
    zh: { type: "名词", text: "地板上一条条的木板。" },
    es: { type: "sustantivo", text: "Las tablas de madera que forman el suelo." },
  },
  brass: {
    en: { type: "adjective", text: "Made of a shiny yellow metal. Here it tells you the lantern is old." },
    zh: { type: "形容词", text: "黄铜做的。这里说明灯很旧，带出房间的年代感。" },
    es: { type: "adjetivo", text: "De latón, un metal dorado. Aquí indica que la lámpara es antigua." },
  },
  flicker: {
    en: { type: "noun", text: "A quick, unsteady flash of light, like a small flame moving." },
    zh: { type: "名词", text: "（火光）一闪一闪地摇曳。" },
    es: { type: "sustantivo", text: "Un parpadeo rápido de luz, como una llama pequeña que se mueve." },
  },
};

const STEP_MS = 3400;

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function Demo() {
  const { lang, t } = useApp();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(1);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % DEMO_WORDS.length), STEP_MS);
    return () => window.clearInterval(timer);
  }, [reduced, paused]);

  const active = DEMO_WORDS[index];
  const gloss = GLOSSES[active][lang];

  const word = (w: DemoWord) => (
    <button
      type="button"
      className={styles.demoWord}
      data-active={w === active}
      onClick={() => {
        setIndex(DEMO_WORDS.indexOf(w));
        setPaused(true);
      }}
    >
      {w}
    </button>
  );

  return (
    <figure className={styles.demo} aria-label={t.landing.demoLabel}>
      <div className={styles.page}>
        <div className={styles.pageMeta}>{t.landing.exampleSource}</div>
        <p className={styles.pageText}>
          Mira found the old reading room just before sunset. The windows were tall, the {word("floorboards")} were
          quiet, and a {word("brass")} lantern waited on the desk as if someone had left it there only a moment ago.
        </p>
        <p className={`${styles.pageText} ${styles.pageFade}`}>
          Outside, the town bell rang six times. Inside, the lantern gave a small golden {word("flicker")}.
        </p>
      </div>
      <figcaption className={styles.gloss} key={`${active}-${lang}`} aria-live="polite">
        <div className={styles.glossHead}>
          <span className={styles.glossWord}>{active}</span>
          <span className={styles.glossType}>{gloss.type}</span>
        </div>
        <p className={styles.glossText}>{gloss.text}</p>
        <div className={styles.glossFoot}>{t.landing.exampleFor}</div>
        {!reduced && (
          <span
            className={styles.glossTimer}
            data-paused={paused}
            style={{ animationDuration: `${STEP_MS}ms` }}
            aria-hidden="true"
          />
        )}
      </figcaption>
    </figure>
  );
}

export function LandingPage() {
  const { t, lang, setLang, isGuest, auth, settings } = useApp();
  const signedIn = auth.ready && !isGuest;
  const startTo = signedIn ? (settings.onboardedAt ? "/shelf" : "/welcome") : "/signin";

  return (
    <div className={styles.root}>
      <header className={styles.nav}>
        <Link to="/" className={styles.brand}>
          <BrandMark />
          {t.common.appName}
        </Link>
        <div className={styles.navActions}>
          <Segmented
            label={t.common.interfaceLanguage}
            value={lang}
            onChange={setLang}
            options={UI_LANGUAGES.map((code) => ({ value: code, label: MESSAGES[code].langName }))}
          />
          <ThemeToggle />
          {!signedIn && (
            <Link to="/signin" className={styles.navLink}>
              {t.landing.signInLink}
            </Link>
          )}
        </div>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <h1 className={styles.headline}>{t.landing.headline}</h1>
            <p className={styles.sub}>{t.landing.sub}</p>
            <div className={styles.ctaRow}>
              <ButtonLink to={startTo} className={styles.cta}>
                {signedIn ? t.landing.ctaSignedIn : t.landing.cta}
              </ButtonLink>
              {!signedIn && (
                <Link to="/welcome" className={styles.guestLink}>
                  {t.landing.tryGuest}
                </Link>
              )}
            </div>
            <p className={styles.fileTypes}>{t.landing.fileTypes}</p>
          </div>
          <Demo />
        </section>

        <section className={styles.steps} aria-labelledby="steps-title">
          <h2 id="steps-title" className={styles.sectionTitle}>
            {t.landing.stepsTitle}
          </h2>
          <ol className={styles.stepList}>
            {t.landing.steps.map((step, i) => (
              <li key={step.title} className={styles.step}>
                <span className={styles.stepNum} aria-hidden="true">
                  {i + 1}
                </span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.langs} aria-labelledby="langs-title">
          <div className={styles.langsInner}>
            <div className={styles.langsCopy}>
              <h2 id="langs-title" className={styles.sectionTitle}>
                {t.landing.langsTitle}
              </h2>
              <p>{t.landing.langsSub}</p>
            </div>
            <div className={styles.langCards}>
              {(["en", "es", "zh"] as const).map((code) => (
                <div key={code} className={styles.langCard}>
                  <div className={styles.langCardHead}>
                    <span className={styles.glossWord}>brass</span>
                    <span className={styles.langTag}>{code === "en" ? "English → English" : MESSAGES[code].langName}</span>
                  </div>
                  <p lang={code === "zh" ? "zh-CN" : code}>{GLOSSES.brass[code].text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.final}>
          <h2 className={styles.finalTitle}>{t.landing.finalTitle}</h2>
          <p>{t.landing.finalSub}</p>
          <ButtonLink to={startTo} className={styles.cta}>
            {signedIn ? t.landing.ctaSignedIn : t.landing.cta}
          </ButtonLink>
        </section>
      </main>

      <footer className={styles.footer}>
        <span>{t.common.appName}</span>
        <span>{t.landing.fileTypes}</span>
      </footer>
    </div>
  );
}
