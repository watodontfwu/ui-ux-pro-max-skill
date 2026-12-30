import { Check, Copy, LogOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import '../styles/account.css';

export interface CouponUser {
  email: string;
  /** The 10% coupon, e.g. CLIP10-AB12CD. */
  coupon: string;
}

interface Props {
  user: CouponUser | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NOTE = {
  idle: '',
  copied: 'Coupon code copied',
  failed: 'Copy failed. Select the code and copy it.',
} as const;

type Status = keyof typeof NOTE;

/** The account panel in the studio: who is signed in, their coupon, and the way out. */
export function CouponCard({ user, onSignIn, onSignOut }: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.coupon);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 4000);
  };

  return (
    <section className="panel coupon-card" aria-labelledby="coupon-heading">
      <header>
        <h2 id="coupon-heading">Your account</h2>
      </header>
      {user ? (
        <>
          <p className="coupon-email" title={user.email}>
            {user.email}
          </p>
          <p className="hint">10% off any plan, once, with this code:</p>
          <div className="coupon-code">
            <code>{user.coupon}</code>
            <button type="button" className="button quiet" onClick={copy} aria-label={`Copy the coupon code ${user.coupon}`}>
              {status === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
              {status === 'copied' ? 'Copied' : 'Copy'}
            </button>
          </div>
          <button type="button" className="button quiet wide" onClick={onSignOut}>
            <LogOut aria-hidden /> Sign out
          </button>
        </>
      ) : (
        <>
          <p className="hint">Sign in to keep your coupon code and your videos across visits.</p>
          <button type="button" className="button wide" onClick={onSignIn}>
            Sign in
          </button>
        </>
      )}
      <span className="visually-hidden" role="status">
        {NOTE[status]}
      </span>
    </section>
  );
}
