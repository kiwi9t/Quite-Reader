import { useState } from "react";
import { useNavigate } from "react-router-dom";

import f from "./forms.module.css";
import { useApp } from "../app/AppContext";
import { Button, ErrorNote, TopBar } from "../components/ui";
import type {
  EnglishLevel,
  ExplanationLanguage,
  NativeLanguage,
  ReadingGoal,
  UiLanguage,
} from "../api/me";
import { toUiError, type UiError } from "../lib/errors";
import { explanationLanguageOf } from "../lib/readerProfile";

const NATIVES: NativeLanguage[] = ["zh", "es", "en", "other"];
const LEVELS: EnglishLevel[] = ["a2b1", "b2", "c1"];
const GOALS: ReadingGoal[] = ["fun", "exam", "vocabulary", "work"];
const TOTAL = 3;

export function WelcomePage() {
  const { t, settings, updateSettings, setLang, lang } = useApp();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [native, setNative] = useState<NativeLanguage | undefined>(settings.nativeLanguage);
  const [level, setLevel] = useState<EnglishLevel | undefined>(settings.englishLevel ?? "b2");
  const [score, setScore] = useState(settings.testScore ?? settings.readingLevel ?? "");
  const [goals, setGoals] = useState<ReadingGoal[]>(settings.goals ?? ["fun"]);
  const [explain, setExplain] = useState<ExplanationLanguage | undefined>(settings.explanationLanguage);
  const [difficulties, setDifficulties] = useState(settings.readingDifficulties ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<UiError | null>(null);

  const chooseNative = (value: NativeLanguage) => {
    setNative(value);
    // Show the rest of the app in that language when we have it.
    if ((value === "zh" || value === "es" || value === "en") && value !== lang) setLang(value as UiLanguage);
  };

  const explainChoice = explain ?? explanationLanguageOf({ nativeLanguage: native });
  const explainOptions: ExplanationLanguage[] =
    native === "es" ? ["en", "es", "zh"] : native === "zh" ? ["en", "zh", "es"] : ["en", "es", "zh"];

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateSettings({
        nativeLanguage: native ?? "other",
        englishLevel: level,
        testScore: score.trim() || undefined,
        goals,
        explanationLanguage: explainChoice,
        readingDifficulties: difficulties.trim() || undefined,
        onboardedAt: new Date().toISOString(),
      });
      navigate("/shelf", { replace: true });
    } catch (err) {
      setError(toUiError(err, t));
      setSaving(false);
    }
  };

  return (
    <>
      <TopBar />
      <main className={f.narrow}>
        <div className={f.head}>
          <div className={f.progress} aria-hidden="true">
            {Array.from({ length: TOTAL }, (_, i) => (
              <span key={i} data-done={i < step} />
            ))}
          </div>
          <p className={f.muted}>{t.welcome.stepOf(step, TOTAL)}</p>
        </div>

        {step === 1 && (
          <section className={`${f.head} ${f.stepIn}`} key="s1">
            <h1 className={f.title}>{t.welcome.nativeTitle}</h1>
            <p className={f.lead}>{t.welcome.nativeSub}</p>
            <fieldset className={f.fieldset}>
              <legend className="visually-hidden">{t.welcome.nativeTitle}</legend>
              <div className={f.optionGrid}>
                {NATIVES.map((code) => (
                  <label key={code} className={f.option}>
                    <input type="radio" name="native" checked={native === code} onChange={() => chooseNative(code)} />
                    <span className={f.optionLabel}>{t.welcome.native[code]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
        )}

        {step === 2 && (
          <section className={`${f.head} ${f.stepIn}`} key="s2" style={{ gap: 28 }}>
            <div className={f.head}>
              <h1 className={f.title}>{t.welcome.levelTitle}</h1>
              <p className={f.lead}>{t.welcome.levelSub}</p>
            </div>
            <fieldset className={f.fieldset}>
              <legend className={f.legend}>{t.welcome.levelLegend}</legend>
              {LEVELS.map((code) => (
                <label key={code} className={f.option}>
                  <input type="radio" name="level" checked={level === code} onChange={() => setLevel(code)} />
                  <span className={f.optionText}>
                    <span className={f.optionLabel}>{t.welcome.levels[code].label}</span>
                    <span className={f.optionHint}>{t.welcome.levels[code].hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className={f.field}>
              <label htmlFor="welcome-score" className={f.label}>
                {t.welcome.scoreLabel}
              </label>
              <input
                id="welcome-score"
                className={f.input}
                placeholder={t.welcome.scorePh}
                value={score}
                onChange={(event) => setScore(event.target.value)}
                maxLength={80}
              />
            </div>
            <fieldset className={f.fieldset}>
              <legend className={f.legend}>{t.welcome.goalsLegend}</legend>
              <div className={f.chips}>
                {GOALS.map((goal) => {
                  const on = goals.includes(goal);
                  return (
                    <button
                      key={goal}
                      type="button"
                      className={f.chip}
                      aria-pressed={on}
                      onClick={() => setGoals(on ? goals.filter((g) => g !== goal) : [...goals, goal])}
                    >
                      {t.welcome.goals[goal]}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </section>
        )}

        {step === 3 && (
          <section className={`${f.head} ${f.stepIn}`} key="s3" style={{ gap: 28 }}>
            <div className={f.head}>
              <h1 className={f.title}>{t.welcome.explainTitle}</h1>
              <p className={f.lead}>{t.welcome.explainSub}</p>
            </div>
            <fieldset className={f.fieldset}>
              <legend className="visually-hidden">{t.welcome.explainTitle}</legend>
              {explainOptions.map((code) => (
                <label key={code} className={f.option}>
                  <input type="radio" name="explain" checked={explainChoice === code} onChange={() => setExplain(code)} />
                  <span className={f.optionText}>
                    <span className={f.optionLabel}>{t.welcome.explain[code].label}</span>
                    <span className={f.optionHint}>{t.welcome.explain[code].hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className={f.field}>
              <label htmlFor="welcome-difficulties" className={f.label}>
                {t.welcome.difficultiesLabel}
              </label>
              <textarea
                id="welcome-difficulties"
                className={f.textarea}
                placeholder={t.welcome.difficultiesPh}
                value={difficulties}
                onChange={(event) => setDifficulties(event.target.value)}
                maxLength={2000}
              />
            </div>
            <ErrorNote error={error} />
          </section>
        )}

        <div className={f.actions}>
          {step > 1 ? (
            <Button variant="ghost" onClick={() => setStep(step - 1)}>
              {t.common.back}
            </Button>
          ) : (
            <span />
          )}
          {step < TOTAL ? (
            <Button onClick={() => setStep(step + 1)} disabled={step === 1 && !native}>
              {t.welcome.continue}
            </Button>
          ) : (
            <Button onClick={finish} busy={saving} disabled={saving}>
              {saving ? t.welcome.saving : t.welcome.finish}
            </Button>
          )}
        </div>
      </main>
    </>
  );
}
