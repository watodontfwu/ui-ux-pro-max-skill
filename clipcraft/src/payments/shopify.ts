import { PLANS, type PlanId } from './plans';

const domain = (import.meta.env.VITE_SHOPIFY_DOMAIN as string | undefined)?.replace(/^https?:\/\//, '').replace(/\/+$/, '');

const variants: Record<PlanId, string | undefined> = {
  beginner: import.meta.env.VITE_SHOPIFY_BEGINNER_VARIANT as string | undefined,
  standard: import.meta.env.VITE_SHOPIFY_STANDARD_VARIANT as string | undefined,
  pro: import.meta.env.VITE_SHOPIFY_PRO_VARIANT as string | undefined,
};

/** True when the shop and a product variant for every plan are configured. */
export const shopifyReady = Boolean(domain) && PLANS.every((plan) => Boolean(variants[plan.id]));

/**
 * The Shopify checkout for one plan. Cart permalinks need no API token, so the
 * static site can send people straight to the shop; Shopify returns them here
 * with the plan they paid for.
 */
export function checkoutUrl(planId: PlanId): string | null {
  const variant = variants[planId];
  if (!domain || !variant || typeof window === 'undefined') return null;
  const back = new URL(window.location.origin + window.location.pathname);
  back.searchParams.set('credits', planId);
  back.hash = '';
  return `https://${domain}/cart/${variant}:1?return_url=${encodeURIComponent(back.toString())}`;
}
