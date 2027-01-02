export type PlanId = 'beginner' | 'standard' | 'pro';

export interface Plan {
  id: PlanId;
  name: string;
  /** Price in Australian dollars. */
  price: number;
  credits: number;
  /** How many videos those credits pay for. */
  videos: number;
  blurb: string;
}

/** Every finished video costs this much, whichever plan the credits came from. */
export const VIDEO_COST = 50;

export const PLANS: Plan[] = [
  { id: 'beginner', name: 'Beginner', price: 4, credits: 300, videos: 6, blurb: 'Six videos, to see how it fits your feed.' },
  { id: 'standard', name: 'Standard', price: 10, credits: 550, videos: 11, blurb: 'About eleven videos, the usual pick.' },
  { id: 'pro', name: 'Pro', price: 15, credits: 1500, videos: 30, blurb: 'Thirty videos, for posting every day.' },
];

export const planById = (id: string | null | undefined) => PLANS.find((plan) => plan.id === id);

/** Money the way the shop shows it: Australian dollars. */
export const dollars = (amount: number) => `$${amount} AUD`;
