import { useCallback, useEffect, useState } from 'react';
import { planById, VIDEO_COST, type Plan } from './plans';

const KEY = 'clipcraft-credits';

/** One video's worth, so the first video can be made before paying. */
export const STARTER_CREDITS = VIDEO_COST;

function read(): number {
  try {
    const stored = localStorage.getItem(KEY);
    const saved = Number(stored);
    if (stored !== null && Number.isFinite(saved) && saved >= 0) return Math.round(saved);
  } catch {
    // Storage is off: the balance still works for this visit.
  }
  return STARTER_CREDITS;
}

let balance = read();
const listeners = new Set<() => void>();

function save(next: number) {
  balance = Math.max(0, Math.round(next));
  try {
    localStorage.setItem(KEY, String(balance));
  } catch {
    // Not remembered, but the session keeps its credits.
  }
  listeners.forEach((listener) => listener());
}

/** The credits in this browser, and the two things that can happen to them. */
export function useCredits() {
  const [, bump] = useState(0);
  useEffect(() => {
    const listener = () => bump((n) => n + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const add = useCallback((credits: number) => save(balance + credits), []);
  const spend = useCallback((credits: number) => {
    if (balance < credits) return false;
    save(balance - credits);
    return true;
  }, []);
  return { credits: balance, videos: Math.floor(balance / VIDEO_COST), add, spend };
}

/**
 * Shopify sends people back with ?credits=<plan>. That is where the credits land,
 * once per plan per browser, so a refresh does not pay twice.
 */
export function collectPurchase(): Plan | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const plan = planById(url.searchParams.get('credits'));
  if (!plan) return null;
  url.searchParams.delete('credits');
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  const once = `clipcraft-paid-${plan.id}`;
  try {
    if (localStorage.getItem(once) === '1') return plan;
    localStorage.setItem(once, '1');
  } catch {
    // Without storage the credits are still added below.
  }
  save(balance + plan.credits);
  return plan;
}
