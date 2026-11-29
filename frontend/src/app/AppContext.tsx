import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { useAuth, type AuthState } from "../auth/useAuth";
import { isAuthAvailable } from "../auth/supabase";
import { getMe, updateMySettings, type UiLanguage, type UserSettings } from "../api/me";
import { getProviders } from "../api/providers";
import { getLimits } from "../api/limits";
import {
  clearDeepSeekApiKey,
  loadDeepSeekApiKey,
  saveDeepSeekApiKey,
  type StoredApiKey,
} from "../api/userApiKey";
import type { LimitsResponse } from "../types/api";
import { MESSAGES, detectUiLanguage, type Messages } from "../i18n";
import { readLocal, writeLocal } from "../lib/storage";

const GUEST_SETTINGS_KEY = "quietReader.guestSettings";
const UI_LANG_KEY = "quietReader.uiLang";
const THEME_KEY = "quietReader.theme";

export type Theme = "day" | "night";

export interface ProviderState {
  /** Providers with a key on the server. null while loading. */
  available: string[] | null;
  /** Providers that accept the reader's own key. */
  userKey: string[];
  serverDefault: string | null;
}

interface AppState {
  auth: AuthState;
  authAvailable: boolean;
  /** Signed-in email (or user id), null for guests. */
  email: string | null;
  isGuest: boolean;
  /** False until settings have loaded (account or browser). */
  settingsReady: boolean;
  settings: UserSettings;
  updateSettings: (patch: UserSettings) => Promise<void>;
  lang: UiLanguage;
  setLang: (lang: UiLanguage) => void;
  t: Messages;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  providers: ProviderState;
  provider: string;
  deepseekKey: StoredApiKey | null;
  saveDeepseekKey: (key: string, remember: boolean) => void;
  clearDeepseekKey: () => void;
  limits: LimitsResponse | null;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const session = auth.session;
  const isGuest = !session;

  const [accountSettings, setAccountSettings] = useState<UserSettings | null>(null);
  const [guestSettings, setGuestSettings] = useState<UserSettings>(
    () => readLocal<UserSettings>(GUEST_SETTINGS_KEY) ?? {}
  );
  const [localLang, setLocalLang] = useState<UiLanguage>(
    () => readLocal<UiLanguage>(UI_LANG_KEY) ?? detectUiLanguage()
  );
  const [theme, setThemeState] = useState<Theme>(() => readLocal<Theme>(THEME_KEY) ?? "day");
  const [providers, setProviders] = useState<ProviderState>({
    available: null,
    userKey: [],
    serverDefault: null,
  });
  const [deepseekKey, setDeepseekKey] = useState<StoredApiKey | null>(() => loadDeepSeekApiKey());
  const [limits, setLimits] = useState<LimitsResponse | null>(null);

  // Account settings follow the signed-in user.
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) {
      setAccountSettings(null);
      return;
    }
    let active = true;
    getMe()
      .then(async (me) => {
        // Answers given as a guest carry over to a new account once, so the
        // reader is never asked twice. 访客时填的资料，登录后自动带到账号里。
        const guest = readLocal<UserSettings>(GUEST_SETTINGS_KEY);
        if (!me.settings.onboardedAt && guest?.onboardedAt) {
          const { provider: _provider, ...profile } = guest;
          const saved = await updateMySettings(profile).catch(() => null);
          if (active) setAccountSettings(saved?.settings ?? { ...me.settings, ...profile });
          return;
        }
        if (active) setAccountSettings(me.settings);
      })
      .catch(() => active && setAccountSettings({}));
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    void getProviders()
      .then((data) =>
        setProviders({
          available: data.available,
          userKey: data.userKeyProviders ?? [],
          serverDefault: data.default ?? null,
        })
      )
      .catch(() => setProviders({ available: [], userKey: [], serverDefault: null }));
    void getLimits().then(setLimits);
  }, []);

  const settings = isGuest ? guestSettings : accountSettings ?? {};
  const settingsReady = auth.ready && (isGuest || accountSettings !== null);
  const lang: UiLanguage = settings.lang ?? localLang;

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "night" ? "#141719" : "#f4f5f2");
  }, [theme]);

  const updateSettings = useCallback(
    async (patch: UserSettings) => {
      if (isGuest) {
        setGuestSettings((current) => {
          const next = { ...current, ...patch };
          writeLocal(GUEST_SETTINGS_KEY, next);
          return next;
        });
        return;
      }
      setAccountSettings((current) => ({ ...(current ?? {}), ...patch }));
      const saved = await updateMySettings(patch);
      setAccountSettings(saved.settings);
    },
    [isGuest]
  );

  const setLang = useCallback(
    (next: UiLanguage) => {
      setLocalLang(next);
      writeLocal(UI_LANG_KEY, next);
      // The top-bar language is also the explanation language.
      void updateSettings({ lang: next, explanationLanguage: next }).catch(() => {});
    },
    [updateSettings]
  );

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    writeLocal(THEME_KEY, next);
  }, []);

  const provider = pickProvider(settings.provider, providers, deepseekKey);

  const value = useMemo<AppState>(
    () => ({
      auth,
      authAvailable: isAuthAvailable,
      email: session ? session.user.email ?? session.user.id : null,
      isGuest,
      settingsReady,
      settings,
      updateSettings,
      lang,
      setLang,
      t: MESSAGES[lang],
      theme,
      setTheme,
      providers,
      provider,
      deepseekKey,
      saveDeepseekKey: (key, remember) => {
        saveDeepSeekApiKey(key, remember);
        setDeepseekKey({ apiKey: key, remember });
      },
      clearDeepseekKey: () => {
        clearDeepSeekApiKey();
        setDeepseekKey(null);
      },
      limits,
    }),
    [auth, session, isGuest, settingsReady, settings, updateSettings, lang, setLang, theme, setTheme, providers, provider, deepseekKey, limits]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/**
 * The reader's chosen provider if it can be used, else the first one that
 * works: a server key, or DeepSeek with the reader's own key.
 */
function pickProvider(chosen: string | undefined, providers: ProviderState, key: StoredApiKey | null): string {
  const usable = (name: string) =>
    providers.available?.includes(name) || (providers.userKey.includes(name) && name === "deepseek" && !!key);
  if (chosen && (providers.available === null || usable(chosen))) return chosen;
  if (providers.serverDefault && usable(providers.serverDefault)) return providers.serverDefault;
  for (const name of ["lumen", "deepseek", "gemini", "openai", "mock"]) if (usable(name)) return name;
  return chosen ?? "deepseek";
}

export function useApp(): AppState {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
