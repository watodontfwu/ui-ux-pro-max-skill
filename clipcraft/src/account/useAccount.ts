import { useCallback, useEffect, useState } from 'react';
import {
  currentUser,
  signIn as apiSignIn,
  signOut as apiSignOut,
  signUp as apiSignUp,
  type Account,
} from './api';

export type { Account };

export interface AccountState {
  /** The signed-in account, or null. */
  user: Account | null;
  /** True while GET /api/me is in flight: once on mount, and during a refresh. */
  loading: boolean;
  /** The last failure, in the server's words. Cleared by the next attempt. */
  error: string;
  /** Resolves with the new account, or null after setting `error`. */
  signUp: (email: string, password: string) => Promise<Account | null>;
  /** Resolves with the account, or null after setting `error`. */
  signIn: (email: string, password: string) => Promise<Account | null>;
  signOut: () => Promise<void>;
  /**
   * Asks GET /api/me again. Handy after a sign-in that happened elsewhere, such
   * as inside AccountDialog, so this copy of the account catches up.
   */
  refresh: () => Promise<Account | null>;
}

function message(e: unknown): string {
  return e instanceof Error && e.message !== '' ? e.message : 'Something went wrong. Try again.';
}

/**
 * The account for this browser: loaded once on mount, then kept in step by the
 * calls below. Failures land in `error` instead of throwing, so a form can
 * simply check whether it got an account back.
 */
export function useAccount(): AccountState {
  const [user, setUser] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async (): Promise<Account | null> => {
    setLoading(true);
    try {
      const me = await currentUser();
      setUser(me);
      setError('');
      return me;
    } catch (e) {
      setError(message(e));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const attempt = useCallback(async (call: () => Promise<Account>): Promise<Account | null> => {
    setError('');
    try {
      const me = await call();
      setUser(me);
      return me;
    } catch (e) {
      setError(message(e));
      return null;
    }
  }, []);

  const signUp = useCallback(
    (email: string, password: string) => attempt(() => apiSignUp(email, password)),
    [attempt],
  );
  const signIn = useCallback(
    (email: string, password: string) => attempt(() => apiSignIn(email, password)),
    [attempt],
  );
  const signOut = useCallback(async () => {
    setError('');
    try {
      await apiSignOut();
      setUser(null);
    } catch (e) {
      setError(message(e));
    }
  }, []);

  return { user, loading, signUp, signIn, signOut, error, refresh };
}
