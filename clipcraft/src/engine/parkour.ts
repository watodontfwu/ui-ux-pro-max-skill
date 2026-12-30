/**
 * A looping parkour scene: a blocky runner hopping across floating blocks. A frame is a pure
 * function of (id, t) and every length comes from the canvas size, so the same code fills a
 * portrait phone screen, a 4K export and a landscape video.
 */

export interface ParkourVariant {
  id: string;
  label: string;
  sky: [string, string];
  block: string;
  blockTop: string;
  accent: string;
  speed: number;
}

export const PARKOUR_VARIANTS: ParkourVariant[] = [
  {
    id: 'sunset-plains',
    label: 'Sunset plains',
    sky: ['#3a1f52', '#ff9a62'],
    block: '#7d4a33',
    blockTop: '#f5a35c',
    accent: '#ffe0a3',
    speed: 1,
  },
  {
    id: 'frozen-peaks',
    label: 'Frozen peaks',
    sky: ['#123a5c', '#a9dcf0'],
    block: '#4d6f8f',
    blockTop: '#eaf7ff',
    accent: '#bde9ff',
    speed: 0.82,
  },
  {
    id: 'jungle-ruins',
    label: 'Jungle ruins',
    sky: ['#0d2f24', '#5aa969'],
    block: '#46583a',
    blockTop: '#84d268',
    accent: '#e0f79a',
    speed: 1.15,
  },
  {
    id: 'neon-city',
    label: 'Neon city',
    sky: ['#120a2e', '#4a1a6b'],
    block: '#241a44',
    blockTop: '#ff56c8',
    accent: '#4ef0ff',
    speed: 1.45,
  },
  {
    id: 'night-desert',
    label: 'Night desert',
    sky: ['#080f28', '#33406e'],
    block: '#6b4a33',
    blockTop: '#cfa768',
    accent: '#f6ebc4',
    speed: 0.95,
  },
];

const TAU = Math.PI * 2;
/** Every variant loops on the same beat. */
const LOOP = 8;
const INK = '#0d0b16';

type Ctx = CanvasRenderingContext2D;
type Kind = 'hills' | 'peaks' | 'ruins' | 'towers' | 'mesas';

/** How a variant builds its background, and whether its sun is a moon. */
const LOOK: Record<string, { kind: Kind; night: boolean }> = {
  'sunset-plains': { kind: 'hills', night: false },
  'frozen-peaks': { kind: 'peaks', night: false },
  'jungle-ruins': { kind: 'ruins', night: false },
  'neon-city': { kind: 'towers', night: true },
  'night-desert': { kind: 'mesas', night: true },
};

/** The variant for an id; an unknown id still draws instead of throwing. */
function variantFor(id: string): ParkourVariant {
  for (const variant of PARKOUR_VARIANTS) if (variant.id === id) return variant;
  return PARKOUR_VARIANTS[0];
}

/** A finite number, or the fallback when the caller passes anything else. */
const safe = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

/** Wraps a value into [0, span) and never divides by zero. */
function wrap(value: number, span: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(span) || span <= 0) return 0;
  const rest = value % span;
  return rest < 0 ? rest + span : rest;
}

/**
 * A wobble in [-1, 1] that repeats every `period` slots. Each scrolling layer moves a whole number
 * of its own slots per loop, so shapes keyed on this wobble line up again at t = LOOP.
 */
const wobble = (slot: number, period: number, shift = 0) => Math.sin((TAU * slot) / Math.max(1, period) + shift);

/** One scrolling layer: the first slot on or before the left edge, and how many cover the width. */
function lattice(w: number, step: number, offset: number) {
  const first = Math.floor(offset / step) - 1;
  return { first, shown: Math.ceil(w / step) + 2 };
}

/** One shape of the parallax background: hills, peaks, ruins, towers or mesas. */
function backdropShape(ctx: Ctx, kind: Kind, x: number, base: number, width: number, height: number, body: string, accent: string) {
  if (kind === 'hills') {
    const rise = height * 0.6;
    ctx.fillStyle = body;
    ctx.fillRect(x, base - rise, width, rise);
    ctx.beginPath();
    ctx.arc(x + width / 2, base - rise, width / 2, Math.PI, TAU);
    ctx.fill();
    return;
  }
  if (kind === 'peaks') {
    ctx.fillStyle = body;
    ctx.fillRect(x, base - height * 0.4, width, height * 0.4);
    ctx.fillRect(x + width * 0.16, base - height * 0.74, width * 0.68, height * 0.36);
    ctx.fillRect(x + width * 0.33, base - height, width * 0.34, height * 0.3);
    ctx.fillStyle = accent;
    ctx.fillRect(x + width * 0.33, base - height, width * 0.34, height * 0.1);
    return;
  }
  if (kind === 'ruins') {
    ctx.fillStyle = body;
    ctx.fillRect(x + width * 0.18, base - height, width * 0.64, height);
    ctx.fillStyle = accent;
    ctx.fillRect(x + width * 0.12, base - height, width * 0.76, height * 0.08);
    ctx.fillRect(x + width * 0.06, base - height * 0.06, width * 0.88, height * 0.06);
    return;
  }
  if (kind === 'towers') {
    ctx.fillStyle = body;
    ctx.fillRect(x, base - height, width, height);
    ctx.fillStyle = accent;
    ctx.fillRect(x + width * 0.18, base - height * 0.88, width * 0.24, height * 0.12);
    ctx.fillRect(x + width * 0.58, base - height * 0.6, width * 0.24, height * 0.12);
    return;
  }
  ctx.fillStyle = body;
  ctx.fillRect(x, base - height * 0.72, width, height * 0.72);
  ctx.fillRect(x + width * 0.14, base - height, width * 0.72, height * 0.3);
  ctx.fillStyle = accent;
  ctx.fillRect(x + width * 0.14, base - height, width * 0.72, height * 0.07);
}

/** Three rectangles: a wide base with two lumps on top. */
function cloud(ctx: Ctx, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size * 1.7, size * 0.5);
  ctx.fillRect(x + size * 0.3, y - size * 0.42, size * 0.72, size * 0.46);
  ctx.fillRect(x + size * 0.92, y - size * 0.26, size * 0.5, size * 0.32);
}

/** The runner: head, body, arms and legs, all rectangles, running or tucking in the air. */
function runner(ctx: Ctx, cx: number, feet: number, unit: number, phase: number, variant: ParkourVariant, air: number) {
  const swing = Math.sin(TAU * 6 * phase) * (1 - 0.5 * air);
  const legTop = feet - unit * 1.05;
  const bodyTop = feet - unit * 2.6;

  ctx.fillStyle = variant.block;
  ctx.fillRect(cx - unit * 0.62, legTop, unit * 0.5, unit * 1.05 + swing * unit * 0.16);
  ctx.fillRect(cx + unit * 0.14, legTop, unit * 0.5, unit * 1.05 - swing * unit * 0.16);

  ctx.fillStyle = INK;
  ctx.fillRect(cx - unit * 0.68, feet - unit * 0.16 + swing * unit * 0.16, unit * 0.62, unit * 0.2);
  ctx.fillRect(cx + unit * 0.08, feet - unit * 0.16 - swing * unit * 0.16, unit * 0.62, unit * 0.2);

  ctx.fillStyle = variant.blockTop;
  ctx.fillRect(cx - unit * 0.66, bodyTop, unit * 1.32, unit * 1.55);

  ctx.fillStyle = INK;
  ctx.fillRect(cx - unit * 0.66, feet - unit * 1.36, unit * 1.32, unit * 0.15);

  ctx.fillStyle = variant.block;
  ctx.fillRect(cx - unit * 0.96, bodyTop + unit * 0.15 - swing * unit * 0.22, unit * 0.34, unit * 1.15);
  ctx.fillRect(cx + unit * 0.62, bodyTop + unit * 0.15 + swing * unit * 0.22, unit * 0.34, unit * 1.15);

  ctx.fillStyle = variant.accent;
  ctx.fillRect(cx - unit * 0.52, feet - unit * 3.62, unit * 1.08, unit * 1.08);

  ctx.fillStyle = variant.block;
  ctx.fillRect(cx - unit * 0.58, feet - unit * 3.72, unit * 1.2, unit * 0.3);

  ctx.fillStyle = INK;
  ctx.fillRect(cx + unit * 0.1, feet - unit * 3.2, unit * 0.22, unit * 0.24);
}

/**
 * Draws one frame of the parkour loop. The same (id, t) always issues the same calls, and
 * t = 0 and t = LOOP issue an identical sequence, so the scene loops without a seam.
 */
export function drawParkour(ctx: Ctx, id: string, t: number, width: number, height: number): void {
  const variant = variantFor(id);
  const look = LOOK[variant.id] ?? LOOK['sunset-plains'];
  const w = Math.max(1, safe(width, 1080));
  const h = Math.max(1, safe(height, 1920));
  /** 0 at the top of the loop and just under 1 at its end. */
  const phase = wrap(safe(t, 0), LOOP) / LOOP;
  /** The runner's block: the same size on a phone and on a wide screen. */
  const unit = Math.min(h * 0.055, w * 0.1);
  const horizon = h * 0.42;
  const groundY = h * 0.68;
  /** How far the ground travels in one loop, and the distance each layer shares in it. */
  const travel = variant.speed * w * 1.5;
  const scrolled = travel * phase;
  const hop = Math.max(0, Math.sin(TAU * 2 * phase)) * unit * 1.9;

  // Sky, then a soft band where the two sky colours meet.
  ctx.fillStyle = variant.sky[0];
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = variant.sky[1];
  ctx.fillRect(0, horizon, w, h - horizon);
  ctx.globalAlpha = 0.35;
  ctx.fillRect(0, horizon - h * 0.16, w, h * 0.16);
  ctx.globalAlpha = 1;

  // A big square sun with a square glow, or a moon with a bite taken out of it.
  const sun = Math.min(w, h) * 0.2;
  const sunX = w * 0.58;
  const sunY = h * 0.09 + Math.sin(TAU * phase) * h * 0.008;
  if (look.night) {
    ctx.fillStyle = variant.accent;
    ctx.fillRect(sunX, sunY, sun, sun);
    ctx.fillStyle = variant.sky[0];
    ctx.fillRect(sunX + sun * 0.36, sunY - sun * 0.16, sun * 0.94, sun * 0.94);
  } else {
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = variant.accent;
    ctx.fillRect(sunX - sun * 0.28, sunY - sun * 0.28, sun * 1.56, sun * 1.56);
    ctx.globalAlpha = 1;
    ctx.fillRect(sunX, sunY, sun, sun);
  }
  // A handful of stars twinkle above the skyline at night.
  if (look.night) {
    ctx.fillStyle = variant.accent;
    for (let i = 0; i < 5; i++) {
      ctx.globalAlpha = 0.3 + 0.45 * (0.5 + 0.5 * Math.sin(TAU * phase + i * 1.7));
      ctx.fillRect(w * (0.1 + 0.16 * i), h * (0.05 + 0.04 * (i % 3)), unit * 0.13, unit * 0.13);
    }
    ctx.globalAlpha = 1;
  }

  // Chunky square clouds, drifting slower than anything else.
  const cloudStep = travel * 0.22;
  const cloudStart = lattice(w, cloudStep, cloudStep * 2 * phase);
  ctx.globalAlpha = 0.32;
  for (let i = 0; i < cloudStart.shown; i++) {
    const slot = cloudStart.first + i;
    const x = slot * cloudStep - cloudStep * 2 * phase;
    const size = unit * 1.5 * (0.85 + 0.3 * wobble(slot, 2, 2.4));
    cloud(ctx, x, h * (0.13 + 0.07 * (0.5 + 0.5 * wobble(slot, 2, 1.1))), size, variant.accent);
  }
  ctx.globalAlpha = 1;

  // Far hills or towers, then the nearer and darker range in front of them.
  const farStep = (travel * 0.42) / 2;
  const far = lattice(w, farStep, travel * 0.42 * phase);
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < far.shown; i++) {
    const slot = far.first + i;
    const height = h * (0.08 + 0.06 * (0.5 + 0.5 * wobble(slot, 2, 0.6)));
    backdropShape(ctx, look.kind, slot * farStep - travel * 0.42 * phase, h * 0.56, farStep * 0.92, height, variant.sky[0], variant.accent);
  }
  ctx.globalAlpha = 1;

  const nearStep = (travel * 0.72) / 2;
  const near = lattice(w, nearStep, travel * 0.72 * phase);
  for (let i = 0; i < near.shown; i++) {
    const slot = near.first + i;
    const height = h * (0.13 + 0.08 * (0.5 + 0.5 * wobble(slot, 2, 2.1)));
    backdropShape(ctx, look.kind, slot * nearStep - travel * 0.72 * phase, h * 0.65, nearStep * 0.94, height, variant.sky[0], variant.accent);
  }

  // The floating blocks the runner crosses: two heights, alternating so the loop repeats.
  const slots = 2 * Math.max(1, Math.round(travel / (2 * w * 0.2)));
  const step = travel / slots;
  const blocks = lattice(w, step, scrolled);
  const grassTop = h * 0.014;
  for (let i = 0; i < blocks.shown; i++) {
    const slot = blocks.first + i;
    const x = slot * step - scrolled;
    const bw = step * 0.74;
    const bh = h * (wobble(slot, 2, 1.5) > 0 ? 0.062 : 0.042);
    ctx.fillStyle = variant.block;
    ctx.fillRect(x, groundY, bw, bh);
    ctx.fillStyle = variant.blockTop;
    ctx.fillRect(x - step * 0.02, groundY, bw + step * 0.04, grassTop);
    ctx.fillRect(x + bw * 0.3, groundY - grassTop * 0.8, bw * 0.09, grassTop * 0.8);
    ctx.fillStyle = variant.accent;
    ctx.fillRect(x + bw * 0.2, groundY + bh * 0.44, bw * 0.16, bh * 0.2);
    ctx.fillRect(x + bw * 0.62, groundY + bh * 0.2, bw * 0.12, bh * 0.16);
  }

  runner(ctx, w * 0.34, groundY - hop, unit, phase, variant, Math.min(1, hop / Math.max(1e-6, unit * 1.9)));

  // The dark foreground band, with blocky ridges on its top edge.
  ctx.fillStyle = INK;
  ctx.fillRect(0, h * 0.9, w, h * 0.1);
  const ridgeStep = travel / 2;
  const ridges = lattice(w, ridgeStep, scrolled);
  for (let i = 0; i < ridges.shown; i++) {
    const slot = ridges.first + i;
    const x = slot * ridgeStep - scrolled;
    const rise = h * (0.05 + 0.04 * (0.5 + 0.5 * wobble(slot, 2, 0.2)));
    ctx.fillRect(x, h * 0.9 - rise, ridgeStep * 0.86, rise);
    ctx.fillRect(x + ridgeStep * 0.2, h * 0.9 - rise - h * 0.012, ridgeStep * 0.3, h * 0.012);
  }
}
