import { useEffect, useRef, useState } from 'react';
import { useCredits } from './credits';
import { dollars, PLANS, VIDEO_COST, type Plan } from './plans';
import { checkoutUrl } from './shopify';

/** The buy button: the Shopify checkout once the shop is connected, a labelled test purchase until then. */
function Buy({ plan }: { plan: Plan }) {
  const { add } = useCredits();
  const [testing, setTesting] = useState(false);
  const url = checkoutUrl(plan.id);
  if (url) {
    return (
      <a className="button wide" href={url} target="_blank" rel="noreferrer">
        Buy {plan.name}
      </a>
    );
  }
  return (
    <div className="buy-test">
      <button type="button" className="button quiet wide" onClick={() => setTesting((open) => !open)}>
        Test checkout
      </button>
      {testing && (
        <div className="test-note" role="status">
          <p>
            Shopify isn&rsquo;t connected yet, so this adds {plan.credits.toLocaleString()} credits without charging anything.
          </p>
          <div className="dialog-actions">
            <button type="button" className="button quiet" onClick={() => setTesting(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                add(plan.credits);
                setTesting(false);
              }}
            >
              Add credits
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Cards() {
  return (
    <ul className="plan-list">
      {PLANS.map((plan) => (
        <li key={plan.id} className="plan" data-featured={plan.id === 'standard'}>
          <h3>{plan.name}</h3>
          <p className="plan-price">{dollars(plan.price)}</p>
          <p className="plan-credits">{plan.credits.toLocaleString()} credits</p>
          <p className="hint">About {plan.videos} videos</p>
          <p>{plan.blurb}</p>
          <Buy plan={plan} />
        </li>
      ))}
    </ul>
  );
}

export function Plans() {
  return (
    <section className="plans" id="pricing" aria-labelledby="plans-heading">
      <header>
        <h2 id="plans-heading">Credits, not a subscription</h2>
        <p>
          Buy credits once, keep them until you use them. Every finished video costs {VIDEO_COST} credits, whichever plan
          you picked, and the first one is on us.
        </p>
      </header>
      <Cards />
      <p className="hint">Payments go through Shopify. Credits are added in this browser when you come back from checkout.</p>
    </section>
  );
}

/** The same plans inside the studio, for when a video needs more credits. */
export function CreditDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { credits } = useCredits();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return (
    <dialog ref={dialog} className="credit-dialog" onClose={onClose} aria-labelledby="credit-heading">
      <h2 id="credit-heading">Get credits</h2>
      <p>
        You have {credits.toLocaleString()} credits. A video costs {VIDEO_COST}.
      </p>
      <Cards />
      <div className="dialog-actions">
        <button type="button" className="button quiet" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
}
