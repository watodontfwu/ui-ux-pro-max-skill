import type { BackgroundScene } from './drawChat';
import { drawParkour, PARKOUR_VARIANTS } from './parkour';

export interface Clip {
  id: string;
  title: string;
  /** Filmed footage or a scene painted frame by frame. */
  kind: 'video' | 'parkour';
  /** Page the footage was downloaded from (Pexels License: free to use). */
  source?: string;
  /** Which blocky parkour scene a painted clip shows. */
  variant?: string;
}

const pexels = (slug: string) => `https://www.pexels.com/video/${slug}/`;

const RUNS: Clip[] = [
  { id: 'rooftop-pov', title: 'Rooftop run, first person', kind: 'video', source: pexels('extreme-rooftop-parkour-adventure-29576052') },
  { id: 'terracotta-vault', title: 'Terracotta roof vault', kind: 'video', source: pexels('daring-parkour-on-rooftop-in-urban-landscape-37403353') },
  { id: 'sea-gap', title: 'Sprint and gap by the sea', kind: 'video', source: pexels('urban-parkour-athlete-leaping-across-rooftops-30447059') },
  { id: 'ledge-pov', title: 'Ledge run, first person', kind: 'video', source: pexels('daredevil-on-rooftop-with-ocean-view-31043536') },
  { id: 'concrete-frame', title: 'Concrete frame run', kind: 'video', source: pexels('a-man-jumping-off-a-building-in-the-middle-of-a-city-27973995') },
  { id: 'wall-tops', title: 'Along the wall tops', kind: 'video', source: pexels('parkour-stunts-on-abandoned-building-rooftop-29845883') },
  { id: 'sun-leap', title: 'Leap into the sun', kind: 'video', source: pexels('daring-rooftop-parkour-stunt-in-sunny-urban-setting-29681204') },
  { id: 'long-drop', title: 'Brick block drop', kind: 'video', source: pexels('adrenalina-27974045') },
  { id: 'graffiti-wall', title: 'Graffiti wall jump', kind: 'video', source: pexels('dynamic-parkour-jump-on-urban-rooftops-39493686') },
  { id: 'wide-edge', title: 'Roof edge, wide shot', kind: 'video', source: pexels('daring-parkour-on-abandoned-building-rooftop-35652526') },
];

/** Five blocky parkour worlds, painted in the browser so the footage is our own. */
const PARKOUR: Clip[] = PARKOUR_VARIANTS.map((variant) => ({
  id: `parkour-${variant.id}`,
  title: variant.label,
  kind: 'parkour',
  variant: variant.id,
}));

export const CLIPS: Clip[] = [...RUNS, ...PARKOUR];

export const clipById = (id: string) => CLIPS.find((clip) => clip.id === id);

export const clipVideo = (id: string) => `/clips/${id}.mp4`;
export const clipPoster = (id: string) => `/clips/${id}.webp`;

/** The painter for a blocky parkour backdrop, or nothing for filmed footage. */
export function sceneFor(id: string): BackgroundScene | undefined {
  const clip = clipById(id);
  if (clip?.kind !== 'parkour' || !clip.variant) return undefined;
  const { variant } = clip;
  return (ctx, t, width, height) => drawParkour(ctx as CanvasRenderingContext2D, variant, t, width, height);
}
