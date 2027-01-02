import { photoImage } from './photos';
import type { Beat, Timeline } from './timeline';
import type { Project } from './types';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const IMESSAGE_FONT = '"Inter Variable", sans-serif';
const SNAPCHAT_FONT = '"Figtree Variable", sans-serif';

const IMESSAGE = {
  light: { bg: '#ffffff', bar: '#f6f6f8', line: '#d9d9de', text: '#000000', muted: '#7d7d83', them: '#e9e9eb', me: '#0a7cff', link: '#0a7cff' },
  dark: { bg: '#000000', bar: '#161618', line: '#2f2f33', text: '#ffffff', muted: '#98989f', them: '#29292c', me: '#0a7cff', link: '#3d9bff' },
};
const SNAPCHAT = {
  light: { bg: '#ffffff', bar: '#ffffff', line: '#e6e8eb', text: '#16191c', muted: '#656d78', chip: '#f0f1f2' },
  dark: { bg: '#121212', bar: '#121212', line: '#2b2b2b', text: '#ededed', muted: '#9a9fa6', chip: '#2a2a2a' },
};
const SNAP_ME = '#f23c57';
const SNAP_THEM = ['#0eadff', '#9b55f7', '#ff8a00', '#02b790', '#e0349b'];

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3;
/** Overshoots a little, for the pop when a message lands. */
const pop = (v: number) => {
  const x = clamp(v) - 1;
  return 1 + 2.4 * x ** 3 + 1.4 * x ** 2;
};

const wrapCache = new Map<string, string[]>();

function wrap(ctx: Ctx, text: string, font: string, maxWidth: number): string[] {
  const key = `${font}|${Math.round(maxWidth)}|${text}`;
  const cached = wrapCache.get(key);
  if (cached) return cached;
  ctx.font = font;
  const lines: string[] = [];
  for (const paragraph of text.trim().split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      let rest = word;
      const joined = line ? `${line} ${rest}` : rest;
      if (ctx.measureText(joined).width <= maxWidth) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      // A single word wider than the bubble breaks anywhere.
      while (ctx.measureText(rest).width > maxWidth) {
        const chars = Array.from(rest);
        let n = chars.length - 1;
        while (n > 1 && ctx.measureText(chars.slice(0, n).join('')).width > maxWidth) n--;
        lines.push(chars.slice(0, n).join(''));
        rest = chars.slice(n).join('');
      }
      line = rest;
    }
    lines.push(line);
  }
  if (wrapCache.size > 800) wrapCache.clear();
  wrapCache.set(key, lines);
  return lines;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function text(ctx: Ctx, value: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

/** Text on one line, shortened with an ellipsis when it does not fit. */
function fit(ctx: Ctx, value: string, font: string, maxWidth: number) {
  ctx.font = font;
  if (ctx.measureText(value).width <= maxWidth) return value;
  let out = value;
  while (out && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}

function stroke(ctx: Ctx, path: string, x: number, y: number, scale: number, color: string, fill = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const p = new Path2D(path);
  if (fill) {
    ctx.fillStyle = color;
    ctx.fill(p);
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(p);
  }
  ctx.restore();
}

// 24×24 icon outlines.
const ICON = {
  back: 'M15 4 7 12l8 8',
  video: 'M4 7h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z M15 11l6-3.5v9L15 13',
  phone: 'M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3Z',
  plus: 'M12 5v14 M5 12h14',
  up: 'M12 19V5 M6 11l6-6 6 6',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4Z M12 10a3.4 3.4 0 1 0 .01 0Z',
  smile: 'M12 3a9 9 0 1 0 .01 0Z M8.5 14.5a4.5 4.5 0 0 0 7 0 M9 9.5v.5 M15 9.5v.5',
};

function avatar(ctx: Ctx, name: string, cx: number, cy: number, r: number, color: string | [string, string], font: string) {
  let fill: string | CanvasGradient;
  if (typeof color === 'string') fill = color;
  else {
    fill = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    fill.addColorStop(0, color[0]);
    fill.addColorStop(1, color[1]);
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  text(ctx, (Array.from(name.trim())[0] ?? '?').toUpperCase(), cx, cy + r * 0.36, `600 ${r}px ${font}`, '#ffffff', 'center');
}

/** How big a picture sits in the chat: its own proportions, within the room it has. */
function photoBox(image: HTMLImageElement | null, maxWidth: number, maxHeight: number) {
  // A picture that has not arrived yet is drawn as a landscape, the commonest phone photo.
  const width = image?.naturalWidth ?? 4;
  const height = image?.naturalHeight ?? 3;
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { w: Math.round(width * scale), h: Math.round(height * scale) };
}

/** A picture message: the photo itself, rounded like a bubble. */
function picture(ctx: Ctx, image: HTMLImageElement | null, x: number, y: number, w: number, h: number, radius: number, empty: string) {
  ctx.save();
  roundRect(ctx, x, y, w, h, radius);
  ctx.clip();
  if (image) ctx.drawImage(image, x, y, w, h);
  else {
    ctx.fillStyle = empty;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function dots(ctx: Ctx, x: number, cy: number, size: number, t: number, color: string) {
  for (let i = 0; i < 3; i++) {
    const wave = 0.5 + 0.5 * Math.sin(t * 7 - i * 0.9);
    ctx.globalAlpha = 0.35 + 0.65 * wave;
    ctx.beginPath();
    ctx.arc(x + i * size * 1.5, cy - wave * size * 0.25, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** What I have typed so far into the text box, if I am typing at time t. */
function draft(beats: Beat[], t: number): string {
  const beat = beats.find((b) => b.mine && t >= b.typeAt && t < b.showAt);
  if (!beat) return '';
  const chars = Array.from(beat.message.text.replace(/\s+/g, ' '));
  const progress = clamp((t - beat.typeAt) / ((beat.showAt - beat.typeAt) * 0.88));
  return chars.slice(0, Math.ceil(chars.length * progress)).join('');
}

/** The text box content; long drafts scroll left so the newest letters stay visible. */
function drawDraft(ctx: Ctx, value: string, x: number, cy: number, w: number, font: string, size: number, color: string, caret: string) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, cy - 40, w, 80);
  ctx.clip();
  ctx.font = font;
  const width = ctx.measureText(value).width;
  const left = Math.min(x, x + w - width - 8);
  text(ctx, value, left, cy + size * 0.36, font, color);
  ctx.fillStyle = caret;
  ctx.fillRect(left + width + 3, cy - size * 0.55, 3, size * 1.1);
  ctx.restore();
}

interface Block {
  height: number;
  /** Paints the finished message with its top at y. */
  paint: (y: number, age: number, isRunEnd: boolean) => void;
}

interface Style {
  bg: string;
  line: string;
  headHeight: number;
  footHeight: number;
  stampHeight: number;
  typingHeight: number;
  head: () => void;
  foot: (y: number, value: string) => void;
  stamp: (y: number) => void;
  typing: (beat: Beat, y: number) => void;
  block: (beat: Beat, prev: Beat | undefined) => Block;
}

function imessage(ctx: Ctx, p: Project, w: number, t: number): Style {
  const c = IMESSAGE[p.theme];
  const f = p.textSize;
  const F = IMESSAGE_FONT;
  const others = p.people.filter((x) => x.id !== p.meId);
  const group = others.length > 1;
  const margin = 34;
  const bubbleRadius = f * 0.78;
  const padX = f * 0.62;
  const padY = f * 0.36;
  const lineHeight = f * 1.26;
  const font = `400 ${f}px ${F}`;

  const bubble = (x: number, y: number, bw: number, bh: number, mine: boolean, tail: boolean) => {
    ctx.fillStyle = mine ? c.me : c.them;
    roundRect(ctx, x, y, bw, bh, bubbleRadius);
    ctx.fill();
    if (!tail) return;
    const s = (f / 46) * (mine ? 1 : -1);
    const edge = mine ? x + bw : x;
    const base = y + bh;
    const k = Math.abs(s);
    ctx.beginPath();
    ctx.moveTo(edge, base - 30 * k);
    ctx.bezierCurveTo(edge, base - 14 * k, edge + 4 * s, base - 5 * k, edge + 15 * s, base);
    ctx.bezierCurveTo(edge - 2 * s, base + 2 * k, edge - 16 * s, base - 3 * k, edge - 24 * s, base - 12 * k);
    ctx.closePath();
    ctx.fill();
  };

  return {
    bg: c.bg,
    line: c.line,
    headHeight: 176,
    footHeight: 108,
    stampHeight: 74,
    typingHeight: f * 0.45 + lineHeight + padY * 2,
    head() {
      ctx.fillStyle = c.bar;
      ctx.fillRect(0, 0, w, 176);
      stroke(ctx, ICON.back, 24, 46, 2.1, c.link);
      stroke(ctx, ICON.video, w - 84, 50, 2.1, c.link);
      const shown = (others.length ? others : p.people).slice(0, 3);
      shown.forEach((person, i) =>
        avatar(ctx, person.name, w / 2 + (i - (shown.length - 1) / 2) * 62, 66, 44, ['#a8aebd', '#7f8492'], F),
      );
      const title = fit(ctx, shown.map((x) => x.name).join(', '), `500 27px ${F}`, w - 260);
      text(ctx, title, w / 2, 150, `500 27px ${F}`, c.text, 'center');
    },
    foot(y, value) {
      const cy = y + 54;
      ctx.beginPath();
      ctx.arc(54, cy, 29, 0, Math.PI * 2);
      ctx.fillStyle = c.them;
      ctx.fill();
      stroke(ctx, ICON.plus, 36, cy - 18, 1.5, c.muted);
      ctx.strokeStyle = c.line;
      ctx.lineWidth = 2.5;
      roundRect(ctx, 100, cy - 34, w - 134, 68, 34);
      ctx.stroke();
      if (!value) {
        text(ctx, 'iMessage', 126, cy + 11, `400 31px ${F}`, c.muted);
        return;
      }
      drawDraft(ctx, value, 126, cy, w - 230, `400 31px ${F}`, 31, c.text, c.link);
      ctx.beginPath();
      ctx.arc(w - 68, cy, 26, 0, Math.PI * 2);
      ctx.fillStyle = c.me;
      ctx.fill();
      stroke(ctx, ICON.up, w - 84, cy - 16, 1.35, '#ffffff');
    },
    stamp(y) {
      text(ctx, 'Today 9:41 AM', w / 2, y + 48, `500 23px ${F}`, c.muted, 'center');
    },
    typing(beat, y) {
      const bh = lineHeight + padY * 2;
      const top = y + f * 0.45;
      const k = pop((t - beat.typeAt) / 0.3);
      ctx.save();
      ctx.translate(margin, top + bh);
      ctx.scale(k, k);
      ctx.translate(-margin, -top - bh);
      bubble(margin, top, padX * 2 + f * 1.3, bh, false, true);
      dots(ctx, margin + padX + f * 0.17, top + bh / 2, f * 0.32, t, c.muted);
      ctx.restore();
    },
    block(beat, prev) {
      const { mine } = beat;
      const newRun = prev?.person.id !== beat.person.id;
      const label = group && !mine && newRun ? f * 0.72 : 0;
      const gap = newRun ? f * 0.45 : f * 0.1;
      const photo = beat.message.photo;
      const shot = photo ? photoBox(photoImage(photo), Math.min(w * 0.62, f * 10), f * 9.4) : { w: 0, h: 0 };
      const lines = beat.message.text.trim() ? wrap(ctx, beat.message.text, font, w * 0.76 - padX * 2) : [];
      ctx.font = font;
      const bw = lines.length ? Math.max(...lines.map((l) => ctx.measureText(l).width)) + padX * 2 : 0;
      const bh = lines.length ? lines.length * lineHeight + padY * 2 : 0;
      const under = shot.h && bh ? f * 0.12 : 0;
      return {
        height: gap + label + shot.h + under + bh,
        paint(y, age, isRunEnd) {
          const top = y + gap + label;
          const x = mine ? w - margin - bw : margin;
          if (label) text(ctx, beat.person.name, margin + padX, top - f * 0.18, `500 ${f * 0.48}px ${F}`, c.muted);
          const k = 0.7 + 0.3 * pop(age / 0.32);
          const ox = mine ? w - margin : margin;
          const bottom = top + shot.h + under + bh;
          ctx.save();
          ctx.globalAlpha = clamp(age / 0.08);
          ctx.translate(ox, bottom);
          ctx.scale(k, k);
          ctx.translate(-ox, -bottom);
          if (shot.h) picture(ctx, photoImage(photo), mine ? w - margin - shot.w : margin, top, shot.w, shot.h, bubbleRadius, c.them);
          if (bh) {
            const bubbleTop = top + shot.h + under;
            bubble(x, bubbleTop, bw, bh, mine, isRunEnd);
            lines.forEach((l, i) =>
              text(ctx, l, x + padX, bubbleTop + padY + lineHeight * (i + 0.5) + f * 0.36, font, mine ? '#ffffff' : c.text),
            );
          }
          ctx.restore();
        },
      };
    },
  };
}

function snapchat(ctx: Ctx, p: Project, w: number, t: number): Style {
  const c = SNAPCHAT[p.theme];
  const f = p.textSize;
  const F = SNAPCHAT_FONT;
  const others = p.people.filter((x) => x.id !== p.meId);
  const colorOf = (id: string) => (id === p.meId ? SNAP_ME : SNAP_THEM[others.findIndex((x) => x.id === id) % SNAP_THEM.length]);
  const margin = 38;
  const lineHeight = f * 1.3;
  const font = `500 ${f}px ${F}`;

  const chip = (icon: string, cx: number, cy: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fillStyle = c.chip;
    ctx.fill();
    stroke(ctx, icon, cx - 19, cy - 19, 1.6, c.text);
  };

  return {
    bg: c.bg,
    line: c.line,
    headHeight: 128,
    footHeight: 116,
    stampHeight: 66,
    typingHeight: f * 1.75,
    head() {
      ctx.fillStyle = c.bar;
      ctx.fillRect(0, 0, w, 128);
      stroke(ctx, ICON.back, 14, 40, 2, c.text);
      const shown = (others.length ? others : p.people).slice(0, 3);
      shown.forEach((person, i) => avatar(ctx, person.name, 112 + i * 44, 64, 38, colorOf(person.id), F));
      const left = 168 + (shown.length - 1) * 44;
      const nameFont = `700 38px ${F}`;
      text(ctx, fit(ctx, shown.map((x) => x.name).join(', '), nameFont, w - left - 190), left, 77, nameFont, c.text);
      chip(ICON.phone, w - 146, 64);
      chip(ICON.video, w - 64, 64);
    },
    foot(y, value) {
      const cy = y + 58;
      chip(ICON.camera, 64, cy);
      ctx.fillStyle = c.chip;
      roundRect(ctx, 116, cy - 36, w - 232, 72, 36);
      ctx.fill();
      if (value) drawDraft(ctx, value, 146, cy, w - 292, `500 33px ${F}`, 33, c.text, SNAP_THEM[0]);
      else text(ctx, 'Send a chat', 146, cy + 12, `500 33px ${F}`, c.muted);
      chip(ICON.smile, w - 64, cy);
    },
    stamp(y) {
      text(ctx, 'TODAY', w / 2, y + 44, `700 22px ${F}`, c.muted, 'center');
    },
    typing(beat, y) {
      const k = pop((t - beat.typeAt) / 0.3);
      const cy = y + f * 1.05;
      const r = f * 0.55;
      ctx.save();
      ctx.translate(margin, cy);
      ctx.scale(k, k);
      ctx.translate(-margin, -cy);
      avatar(ctx, beat.person.name, margin + r, cy, r, colorOf(beat.person.id), F);
      ctx.fillStyle = c.chip;
      roundRect(ctx, margin + r * 2.4, cy - r, f * 1.9, r * 2, r);
      ctx.fill();
      dots(ctx, margin + r * 2.4 + f * 0.5, cy, f * 0.28, t, colorOf(beat.person.id));
      ctx.restore();
    },
    block(beat, prev) {
      const newRun = prev?.person.id !== beat.person.id;
      const color = colorOf(beat.person.id);
      const gap = newRun ? f * 0.42 : 0;
      const label = newRun ? f * 0.78 : 0;
      const photo = beat.message.photo;
      const shot = photo ? photoBox(photoImage(photo), w - margin * 2 - f * 0.5, f * 10) : { w: 0, h: 0 };
      const lines = beat.message.text.trim() ? wrap(ctx, beat.message.text, font, w - margin * 2 - f * 0.5) : [];
      const body = lines.length * lineHeight;
      const under = shot.h && body ? f * 0.22 : 0;
      return {
        height: gap + label + shot.h + under + body,
        paint(y, age) {
          const slide = (1 - ease(age / 0.25)) * 26;
          ctx.save();
          ctx.globalAlpha = clamp(age / 0.12);
          const name = beat.mine ? 'ME' : beat.person.name.toUpperCase();
          if (label) text(ctx, name, margin, y + gap + f * 0.5, `800 ${f * 0.52}px ${F}`, color);
          const top = y + gap + label;
          if (shot.h) picture(ctx, photoImage(photo), margin + f * 0.5 - slide, top, shot.w, shot.h, f * 0.3, c.chip);
          const textTop = top + shot.h + under;
          if (body) {
            ctx.fillStyle = color;
            ctx.fillRect(margin, textTop, 5, body);
            lines.forEach((l, i) =>
              text(ctx, l, margin + f * 0.5 - slide, textTop + lineHeight * (i + 0.5) + f * 0.35, font, c.text),
            );
          }
          ctx.restore();
        },
      };
    },
  };
}

/** Draws the texting animation at time t, centred in a W×H frame (1080p units). */
export function drawChat(ctx: Ctx, project: Project, timeline: Timeline, t: number, W: number, H: number) {
  const wide = W > H;
  const cardW = wide ? 860 : 900;
  const style = (project.app === 'imessage' ? imessage : snapchat)(ctx, project, cardW, t);
  const started = timeline.beats.filter((b) => t >= b.typeAt);

  const rows: { height: number; paint: (y: number) => void }[] = [{ height: style.stampHeight, paint: style.stamp }];
  started.forEach((beat, i) => {
    const age = t - beat.showAt;
    if (age < 0) {
      if (!beat.mine) {
        rows.push({ height: style.typingHeight * ease((t - beat.typeAt) / 0.2), paint: (y) => style.typing(beat, y) });
      }
      return;
    }
    const block = style.block(beat, started[i - 1]);
    const from = beat.mine ? 0 : style.typingHeight;
    const next = started[i + 1];
    const isRunEnd = !next || t < next.showAt || next.person.id !== beat.person.id;
    rows.push({
      height: from + (block.height - from) * ease(age / 0.22),
      paint: (y) => block.paint(y, age, isRunEnd),
    });
  });

  const bottomPad = 34;
  const content = rows.reduce((sum, row) => sum + row.height, bottomPad);
  const maxArea = (wide ? 960 : 1180) - style.headHeight - style.footHeight;
  const area = Math.min(maxArea, Math.max(content, project.textSize * 4));
  const cardH = style.headHeight + area + style.footHeight;

  ctx.save();
  ctx.translate((W - cardW) / 2, (H - cardH) / 2);
  ctx.shadowColor = 'rgba(8, 3, 24, 0.5)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = style.bg;
  roundRect(ctx, 0, 0, cardW, cardH, 46);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, style.headHeight, cardW, area);
  ctx.clip();
  // Short chats start under the header; long ones scroll up to the newest message.
  let y = style.headHeight + Math.min(0, area - content);
  for (const row of rows) {
    if (y + row.height > style.headHeight) row.paint(y);
    y += row.height;
  }
  ctx.restore();

  style.head();
  ctx.fillStyle = style.line;
  ctx.fillRect(0, style.headHeight - 2, cardW, 2);
  style.foot(style.headHeight + area, draft(timeline.beats, t));
  ctx.restore();
}

/** Draws one finished video frame: the footage cropped to fill, then the chat. */
export function drawFrame(
  ctx: Ctx,
  background: { image: CanvasImageSource; width: number; height: number } | null,
  project: Project,
  timeline: Timeline,
  t: number,
  W: number,
  H: number,
) {
  ctx.fillStyle = '#1c1336';
  ctx.fillRect(0, 0, W, H);
  if (background) {
    const scale = Math.max(W / background.width, H / background.height);
    const w = background.width * scale;
    const h = background.height * scale;
    ctx.drawImage(background.image, (W - w) / 2, (H - h) / 2, w, h);
  }
  drawChat(ctx, project, timeline, t, W, H);
}
