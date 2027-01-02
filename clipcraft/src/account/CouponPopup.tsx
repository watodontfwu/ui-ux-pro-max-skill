import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import '../styles/account.css';

const SEEN = 'clipcraft-coupon-seen';
/** How long the page gets to settle before the offer comes in. */
const DELAY = 2500;

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(SEEN) === '1';
  } catch {
    return false;
  }
}

interface Props {
  /** False while someone is signed in, or while another dialog is open. */
  open: boolean;
  onClose: () => void;
  /** Opens the account dialog in sign-up mode. */
  onCreate: () => void;
  /** Opens the account dialog in sign-in mode. */
  onSignIn: () => void;
}

/**
 * The new-account offer: a card, not a modal. It comes in 2.5 seconds after the
 * page loads, never after it has been dismissed in this browser, and it sits in
 * the bottom corner so the page and its main button stay usable underneath.
 */
export function CouponPopup({ open, onClose, onCreate, onSignIn }: Props) {
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(wasDismissed);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), DELAY);
    return () => window.clearTimeout(timer);
  }, []);

  if (!open || dismissed || !ready) return null;

  const remember = () => {
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      // Private mode: the offer comes back next visit, which is harmless.
    }
    setDismissed(true);
  };

  const dismiss = () => {
    remember();
    onClose();
  };

  const choose = (next: () => void) => {
    remember();
    onClose();
    next();
  };

  return (
    <aside className="coupon-popup" aria-label="Offer for new accounts">
      <button type="button" className="icon-button coupon-popup-close" aria-label="Dismiss the offer" onClick={dismiss}>
        <X aria-hidden />
      </button>
      <p className="coupon-popup-kicker">New accounts</p>
      <p className="coupon-popup-title">10% off any plan</p>
      <p className="hint">Create an account and your coupon code is waiting in the studio.</p>
      <div className="coupon-popup-actions">
        <button type="button" className="button" onClick={() => choose(onCreate)}>
          Create my account
        </button>
        <button type="button" className="text-button" onClick={() => choose(onSignIn)}>
          Sign in
        </button>
      </div>
    </aside>
  );
}
