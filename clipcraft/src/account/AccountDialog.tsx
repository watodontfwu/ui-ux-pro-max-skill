import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import '../styles/account.css';
import { useAccount, type Account } from './useAccount';

export type AccountMode = 'signin' | 'signup';

interface Props {
  open: boolean;
  /** Called whenever the dialog closes: the Cancel button, Escape, or after signing in. */
  onClose: () => void;
  /** Called with the account once it is signed in; the dialog closes itself first. */
  onSignedIn?: (user: Account) => void;
  initialMode?: AccountMode;
}

/** Sign in or create an account, in the same dialog the rest of the app uses. */
export function AccountDialog({ open, onClose, onSignedIn, initialMode = 'signin' }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const heading = useId();
  const group = useId();
  const [mode, setMode] = useState<AccountMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const { signIn, signUp, error } = useAccount();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open) {
      setMode(initialMode);
      setPassword('');
      setBusy(false);
      setAttempted(false);
      if (!element.open) element.showModal();
      emailField.current?.focus();
    } else if (element.open) {
      element.close();
    }
  }, [open, initialMode]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    setBusy(true);
    const account = mode === 'signup' ? await signUp(email, password) : await signIn(email, password);
    setBusy(false);
    if (!account) return;
    setPassword('');
    onSignedIn?.(account);
    dialog.current?.close();
  };

  const message = attempted ? error : '';

  return (
    <dialog ref={dialog} className="dialog account-dialog" onClose={onClose} aria-labelledby={heading}>
      <h2 id={heading}>{mode === 'signup' ? 'Create your account' : 'Sign in'}</h2>
      <p className="hint">
        {mode === 'signup'
          ? 'New accounts get 10% off any plan. Your coupon code is waiting in the studio.'
          : 'Sign in to keep your coupon code and your videos across visits.'}
      </p>

      <div className="segmented account-toggle" role="group" aria-label="Sign in or create an account">
        <label>
          <input
            type="radio"
            name={group}
            value="signin"
            checked={mode === 'signin'}
            disabled={busy}
            onChange={() => setMode('signin')}
          />
          Sign in
        </label>
        <label>
          <input
            type="radio"
            name={group}
            value="signup"
            checked={mode === 'signup'}
            disabled={busy}
            onChange={() => setMode('signup')}
          />
          Create account
        </label>
      </div>

      <form className="account-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">Email</span>
          <input
            ref={emailField}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            required
            placeholder="you@example.com"
            value={email}
            disabled={busy}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input
            type="password"
            name="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            value={password}
            disabled={busy}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <p className="error account-error" role="alert" aria-live="assertive">
          {message}
        </p>

        <div className="dialog-actions">
          <button type="button" className="button quiet" disabled={busy} onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={busy || email.trim() === '' || password === ''}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
