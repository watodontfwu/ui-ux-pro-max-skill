import { useEffect, useState } from 'react';
import { AccountDialog, type AccountMode } from './account/AccountDialog';
import { CouponPopup } from './account/CouponPopup';
import { useAccount } from './account/useAccount';
import { Landing } from './landing/Landing';
import { collectPurchase } from './payments/credits';
import { setCoupon } from './payments/shopify';
import { SpeechPage } from './speech/SpeechPage';
import { Studio } from './studio/Studio';
import { useProject } from './useProject';

type Page = 'landing' | 'studio' | 'speak';

const pageOf = (): Page => {
  if (window.location.hash === '#studio') return 'studio';
  if (window.location.hash === '#speak') return 'speak';
  return 'landing';
};

export function App() {
  const [page, setPage] = useState<Page>(pageOf);
  const [project, update] = useProject();
  const account = useAccount();
  const [accountMode, setAccountMode] = useState<AccountMode | null>(null);
  const [couponDone, setCouponDone] = useState(false);

  // Shopify sends people back here with the plan they paid for.
  useEffect(() => {
    collectPurchase();
  }, []);

  // A signed-in account's 10% code rides along to the checkout.
  useEffect(() => {
    setCoupon(account.user?.coupon);
  }, [account.user]);

  useEffect(() => {
    const onHash = () => {
      setPage(pageOf());
      if (pageOf() !== 'landing') window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const signIn = () => setAccountMode('signin');

  return (
    <>
      {page === 'studio' ? (
        <Studio project={project} update={update} account={account} onSignIn={signIn} />
      ) : page === 'speak' ? (
        <SpeechPage />
      ) : (
        <Landing update={update} onSignIn={signIn} />
      )}
      <CouponPopup
        open={!account.user && !accountMode && !couponDone}
        onClose={() => setCouponDone(true)}
        onCreate={() => setAccountMode('signup')}
        onSignIn={signIn}
      />
      <AccountDialog
        open={accountMode !== null}
        initialMode={accountMode ?? 'signin'}
        onClose={() => setAccountMode(null)}
        onSignedIn={() => void account.refresh()}
      />
    </>
  );
}
