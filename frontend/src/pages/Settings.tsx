import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import f from "./forms.module.css";
import s from "./Settings.module.css";
import { useApp } from "../app/AppContext";
import { Button, ButtonLink, LanguageSelect, Segmented, TopBar } from "../components/ui";
import type { EnglishLevel, ExplanationLanguage, NativeLanguage, ReadingGoal, UserSettings } from "../api/me";
import { verifyDeepSeekKey } from "../api/providers";
import { maskApiKey } from "../api/userApiKey";
import { signOut } from "../auth/supabase";
import { explanationLanguageOf } from "../lib/readerProfile";

const NATIVES: NativeLanguage[] = ["zh", "es", "en", "other"];
const LEVELS: EnglishLevel[] = ["a2b1", "b2", "c1"];
const GOALS: ReadingGoal[] = ["fun", "exam", "vocabulary", "work"];
const EXPLAIN: ExplanationLanguage[] = ["en", "es", "zh"];
const PROVIDER_NAMES: Record<string, string> = {
  deepseek: "DeepSeek",
  lumen: "Lumen (Illinois)",
  gemini: "Gemini",
  openai: "OpenAI",
  mock: "Demo (no AI)",
};

export function SettingsPage() {
  const app = useApp();
  const { t, settings, updateSettings, isGuest, email, providers, provider, deepseekKey } = app;
  const navigate = useNavigate();
  const [savedFlash, setSavedFlash] = useState(false);
  const [score, setScore] = useState(settings.testScore ?? "");
  const [difficulties, setDifficulties] = useState(settings.readingDifficulties ?? "");

  useEffect(() => {
    setScore(settings.testScore ?? "");
  }, [settings.testScore]);
  useEffect(() => {
    setDifficulties(settings.readingDifficulties ?? "");
  }, [settings.readingDifficulties]);

  const save = (patch: UserSettings) => {
    void updateSettings(patch)
      .then(() => {
        setSavedFlash(true);
        window.setTimeout(() => setSavedFlash(false), 1600);
      })
      .catch(() => {});
  };

  const providerOptions = Array.from(
    new Set([...(providers.available ?? []), ...providers.userKey])
  ).filter((name) => name !== "mock" || import.meta.env.DEV || providers.available?.length === 1);
  const goals = settings.goals ?? [];
  const needsOwnKey = provider === "deepseek" && !providers.available?.includes("deepseek");

  return (
    <>
      <TopBar />
      <main className={f.narrow}>
        <div className={s.titleRow}>
          <h1 className={f.title}>{t.settings.title}</h1>
          <span className={s.saved} data-show={savedFlash} role="status">
            {savedFlash ? t.common.saved : ""}
          </span>
        </div>

        <section className={s.section}>
          <div className={s.field}>
            <span className={f.label}>{t.settings.explanationLanguage}</span>
            <Segmented
              label={t.settings.explanationLanguage}
              value={explanationLanguageOf(settings)}
              options={EXPLAIN.map((code) => ({ value: code, label: t.welcome.explain[code].label }))}
              onChange={(value) => save({ explanationLanguage: value })}
            />
            <p className={f.muted}>{t.welcome.explain[explanationLanguageOf(settings)].hint}</p>
          </div>
          <div className={s.field}>
            <label className={f.label} htmlFor="settings-language">
              {t.common.interfaceLanguage}
            </label>
            <div>
              <LanguageSelect id="settings-language" />
            </div>
          </div>
        </section>

        <section className={s.section}>
          <div className={f.head}>
            <h2 className={s.sectionTitle}>{t.settings.profile}</h2>
            <p className={f.muted}>{t.settings.profileSub}</p>
          </div>
          <div className={s.field}>
            <label className={f.label} htmlFor="settings-level">
              {t.settings.level}
            </label>
            <select
              id="settings-level"
              className={f.select}
              value={settings.englishLevel ?? "b2"}
              onChange={(event) => save({ englishLevel: event.target.value as EnglishLevel })}
            >
              {LEVELS.map((code) => (
                <option key={code} value={code}>
                  {t.welcome.levels[code].label}
                </option>
              ))}
            </select>
          </div>
          <div className={s.field}>
            <label className={f.label} htmlFor="settings-native">
              {t.settings.nativeLanguage}
            </label>
            <select
              id="settings-native"
              className={f.select}
              value={settings.nativeLanguage ?? "other"}
              onChange={(event) => save({ nativeLanguage: event.target.value as NativeLanguage })}
            >
              {NATIVES.map((code) => (
                <option key={code} value={code}>
                  {t.welcome.native[code]}
                </option>
              ))}
            </select>
          </div>
          <div className={s.field}>
            <label className={f.label} htmlFor="settings-score">
              {t.settings.score}
            </label>
            <input
              id="settings-score"
              className={f.input}
              value={score}
              maxLength={80}
              placeholder={t.welcome.scorePh}
              onChange={(event) => setScore(event.target.value)}
              onBlur={() => score !== (settings.testScore ?? "") && save({ testScore: score.trim() })}
            />
          </div>
          <div className={s.field}>
            <span className={f.label}>{t.settings.goals}</span>
            <div className={f.chips}>
              {GOALS.map((goal) => {
                const on = goals.includes(goal);
                return (
                  <button
                    key={goal}
                    type="button"
                    className={f.chip}
                    aria-pressed={on}
                    onClick={() => save({ goals: on ? goals.filter((g) => g !== goal) : [...goals, goal] })}
                  >
                    {t.welcome.goals[goal]}
                  </button>
                );
              })}
            </div>
          </div>
          <div className={s.field}>
            <label className={f.label} htmlFor="settings-difficulties">
              {t.settings.difficulties}
            </label>
            <textarea
              id="settings-difficulties"
              className={f.textarea}
              value={difficulties}
              maxLength={2000}
              placeholder={t.welcome.difficultiesPh}
              onChange={(event) => setDifficulties(event.target.value)}
              onBlur={() =>
                difficulties !== (settings.readingDifficulties ?? "") &&
                save({ readingDifficulties: difficulties.trim() })
              }
            />
          </div>
        </section>

        <section className={s.section}>
          <div className={f.head}>
            <h2 className={s.sectionTitle}>{t.settings.model}</h2>
            <p className={f.muted}>{t.settings.modelSub}</p>
          </div>
          {providerOptions.length > 1 && (
            <Segmented
              label={t.settings.model}
              value={provider}
              options={providerOptions.map((name) => ({ value: name, label: PROVIDER_NAMES[name] ?? name }))}
              onChange={(value) => save({ provider: value })}
            />
          )}
          {provider === "deepseek" && <DeepSeekKey optional={!needsOwnKey} />}
          {deepseekKey && provider !== "deepseek" && (
            <p className={f.muted}>{t.settings.keyStored(maskApiKey(deepseekKey.apiKey))}</p>
          )}
        </section>

        <section className={s.section}>
          <h2 className={s.sectionTitle}>{t.settings.account}</h2>
          {isGuest ? (
            <div className={s.accountRow}>
              <p className={f.muted}>{t.settings.guest}</p>
              <ButtonLink to="/signin" size="small">
                {t.common.signIn}
              </ButtonLink>
            </div>
          ) : (
            <div className={s.accountRow}>
              <p className={f.muted}>{t.settings.signedInAs(email ?? "")}</p>
              <Button
                variant="secondary"
                size="small"
                onClick={() => void signOut().then(() => navigate("/", { replace: true }))}
              >
                {t.common.signOut}
              </Button>
            </div>
          )}
        </section>
      </main>
    </>
  );
}

function DeepSeekKey({ optional }: { optional: boolean }) {
  const { t, deepseekKey, saveDeepseekKey, clearDeepseekKey } = useApp();
  const [value, setValue] = useState("");
  const [remember, setRemember] = useState(deepseekKey?.remember ?? true);
  const [state, setState] = useState<"idle" | "testing" | "ok" | "bad">("idle");

  const test = async (key: string) => {
    setState("testing");
    try {
      const result = await verifyDeepSeekKey(key);
      setState(result.isAvailable ? "ok" : "bad");
    } catch {
      setState("bad");
    }
  };

  return (
    <div className={s.keyBox}>
      {optional && <p className={f.muted}>{t.settings.serverKey}</p>}
      {deepseekKey ? (
        <div className={s.accountRow}>
          <span>{t.settings.keyStored(maskApiKey(deepseekKey.apiKey))}</span>
          <div className={s.keyActions}>
            <Button
              variant="secondary"
              size="small"
              busy={state === "testing"}
              onClick={() => void test(deepseekKey.apiKey)}
            >
              {state === "testing" ? t.settings.keyTesting : t.settings.keyTest}
            </Button>
            <Button variant="ghost" size="small" onClick={clearDeepseekKey}>
              {t.settings.keyClear}
            </Button>
          </div>
        </div>
      ) : (
        <form
          className={s.field}
          onSubmit={(event) => {
            event.preventDefault();
            const key = value.trim();
            if (!key) return;
            saveDeepseekKey(key, remember);
            setValue("");
            void test(key);
          }}
        >
          <label className={f.label} htmlFor="deepseek-key">
            {t.settings.keyLabel}
          </label>
          <input
            id="deepseek-key"
            className={f.input}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={t.settings.keyPh}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <label className={s.check}>
            <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
            {t.settings.keyRemember}
          </label>
          <div className={s.keyActions}>
            <Button type="submit" size="small" disabled={!value.trim()}>
              {t.settings.keySave}
            </Button>
            <a href="https://platform.deepseek.com/api_keys" target="_blank" rel="noreferrer" className={s.link}>
              {t.settings.getKey}
            </a>
          </div>
        </form>
      )}
      {state === "ok" && <p className={s.ok}>{t.settings.keyOk}</p>}
      {state === "bad" && <p className={s.bad}>{t.settings.keyBad}</p>}
      <p className={f.muted}>{t.settings.keyNote}</p>
    </div>
  );
}
