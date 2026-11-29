import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import f from "./forms.module.css";
import { useApp } from "../app/AppContext";
import { Button, ErrorNote, TopBar } from "../components/ui";
import { signInWithEmail, signInWithGoogle } from "../auth/supabase";
import { toUiError, type UiError } from "../lib/errors";

export function SignInPage() {
  const { t, isGuest, auth, authAvailable, settings, settingsReady } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<UiError | null>(null);

  // Coming back from the email link or Google: move on once signed in.
  useEffect(() => {
    if (auth.ready && !isGuest && settingsReady) {
      navigate(settings.onboardedAt ? "/shelf" : "/welcome", { replace: true });
    }
  }, [auth.ready, isGuest, settingsReady, settings.onboardedAt, navigate]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setState("sending");
    try {
      await signInWithEmail(email.trim());
      setState("sent");
    } catch (err) {
      setError(toUiError(err, t));
      setState("idle");
    }
  };

  return (
    <>
      <TopBar />
      <main className={f.narrow} style={{ maxWidth: 480 }}>
        <div className={f.head}>
          <h1 className={f.title}>{t.signin.title}</h1>
          <p className={f.lead}>{t.signin.sub}</p>
        </div>

        {authAvailable ? (
          <div className={f.card}>
            {state === "sent" ? (
              <p className={f.notice} role="status">
                {t.signin.linkSent(email.trim())}
              </p>
            ) : (
              <form onSubmit={onSubmit} className={f.field}>
                <label htmlFor="signin-email" className={f.label}>
                  {t.signin.emailLabel}
                </label>
                <input
                  id="signin-email"
                  type="email"
                  required
                  autoComplete="email"
                  className={f.input}
                  placeholder={t.signin.emailPh}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <Button type="submit" block busy={state === "sending"} disabled={state === "sending"}>
                  {state === "sending" ? t.signin.sending : t.signin.sendLink}
                </Button>
              </form>
            )}
            <div className={f.divider}>{t.signin.or}</div>
            <Button
              variant="secondary"
              block
              onClick={() => signInWithGoogle().catch((err) => setError(toUiError(err, t)))}
            >
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
              </svg>
              {t.signin.google}
            </Button>
            <ErrorNote error={error} />
          </div>
        ) : (
          <p className={f.notice}>{t.signin.notConfigured}</p>
        )}

        <div className={f.field}>
          <Link to="/welcome" style={{ fontWeight: 600 }}>
            {t.signin.guest}
          </Link>
          <p className={f.muted}>{t.signin.guestNote}</p>
        </div>
      </main>
    </>
  );
}
