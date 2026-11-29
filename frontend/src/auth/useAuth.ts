import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "./supabase";

export interface AuthState {
  /** false until the stored session (if any) has been read. */
  ready: boolean;
  session: Session | null;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ ready: !supabase, session: null });

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (active) setState({ ready: true, session: data.session });
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState({ ready: true, session });
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}
