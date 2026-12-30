/** The model speaks one phrase at a time; these are the pauses around the whole line. */
const HEAD = 0.08;
const TAIL = 0.3;

/** Each phrase is faded in and out over this long, so the joins between them never click. */
const FADE = 0.008;

/** The model reads a limited length at once. */
const MAX_PHRASE = 220;

/** Shorter than this, a clause is said in the same breath as the one after it. */
const MIN_PHRASE = 24;

/** A pause after a phrase, in seconds. Its length follows the punctuation, the way a breath does. */
export function pauseAfter(text: string): number {
  const line = text.trim();
  if (!line) return 0.1;
  if (/[?!]$/.test(line)) return 0.34;
  if (/(\.{2,}|…)$/.test(line)) return 0.26;
  if (/\.$/.test(line)) return 0.3;
  if (/[,;:]$/.test(line)) return 0.16;
  if (/[-—–]$/.test(line)) return 0.2;
  return 0.12;
}

/**
 * Cuts a message into the phrases the model speaks one by one. The model gives each phrase
 * one intonation contour, so a long run-on message is read with the shape of speech instead
 * of flat. Clauses too short to carry a contour of their own join their neighbour.
 */
export function phrases(text: string): string[] {
  const clauses: string[] = [];
  for (const sentence of text.match(/[^.!?…]+[.!?…]*\s*|[.!?…]+/g) ?? [text]) {
    for (const clause of sentence.match(/[^,;:—–-]+[,;:—–-]*\s*|[^,;:—–-]+/g) ?? [sentence]) {
      const piece = clause.trim();
      if (piece) clauses.push(piece);
    }
  }
  const out: string[] = [];
  for (const piece of clauses) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length < MIN_PHRASE && !/[.!?…]$/.test(last)) out[out.length - 1] = `${last} ${piece}`;
    else out.push(piece);
  }
  return out.flatMap(splitLong);
}

/** A phrase longer than the model can read in one go is cut at a word boundary. */
function splitLong(text: string): string[] {
  if (text.length <= MAX_PHRASE) return [text];
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (line && line.length + word.length + 1 > MAX_PHRASE) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out;
}

/** Silence the model leaves around a phrase is cut back to this much, so it never drags. */
const TRIM = 0.03;

/** Trims the model's own lead and trail silence, keeping a hair so no sound is clipped off. */
function tightened(samples: Float32Array, sampleRate: number): Float32Array {
  const loud = (v: number) => Math.abs(v) > 0.008;
  const pad = Math.round(TRIM * sampleRate);
  const start = Math.max(0, samples.findIndex(loud) - pad);
  const end = Math.min(samples.length, samples.findLastIndex(loud) + pad);
  return end > start ? samples.slice(start, end) : samples;
}

/** Resamples a phrase, so an excited one can be a touch brighter (or a flat one duller). */
function pitched(samples: Float32Array, factor: number): Float32Array {
  const length = Math.max(1, Math.round(samples.length / factor));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const at = i * factor;
    const low = Math.floor(at);
    const high = Math.min(samples.length - 1, low + 1);
    const mix = at - low;
    out[i] = samples[low] * (1 - mix) + samples[high] * mix;
  }
  return out;
}

/** Fades a phrase in and out so it starts and stops cleanly against the silence around it. */
function faded(samples: Float32Array, sampleRate: number): Float32Array {
  const out = samples.slice();
  const fade = Math.min(Math.round(FADE * sampleRate), Math.floor(out.length / 2));
  for (let i = 0; i < fade; i++) {
    const gain = i / fade;
    out[i] *= gain;
    out[out.length - 1 - i] *= gain;
  }
  return out;
}

/** Quiet lines are lifted to a clear, even level; loud ones are left alone. */
function levelled(samples: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  if (peak > 0 && peak < 0.92) {
    const gain = 0.92 / peak;
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  }
  return samples;
}

/** One spoken phrase, with the emphasis it was written with. */
export interface SpokenPart {
  samples: Float32Array;
  text: string;
  /** Emphasis, applied before the line is levelled so a shouted phrase stands out. */
  gain?: number;
  /** Resampling factor, so an excited phrase sits a little brighter. */
  pitch?: number;
}

/** Joins the per-phrase clips into one line, with a pause that follows each phrase's punctuation. */
export function joinParts(parts: SpokenPart[], sampleRate: number): Float32Array<ArrayBuffer> {
  // Each phrase's own lead and trail silence would otherwise stack up between them.
  const pieces = parts.map((part) => {
    const body = part.pitch && part.pitch !== 1 ? pitched(part.samples, part.pitch) : part.samples;
    const trimmed = tightened(body, sampleRate);
    const gain = part.gain ?? 1;
    const shaped = gain === 1 ? trimmed : trimmed.slice();
    if (gain !== 1) for (let i = 0; i < shaped.length; i++) shaped[i] *= gain;
    return faded(shaped, sampleRate);
  });
  const gaps = parts.map((part, i) => (i === parts.length - 1 ? 0 : Math.round(pauseAfter(part.text) * sampleRate)));
  const body = pieces.reduce((n, piece) => n + piece.length, 0) + gaps.reduce((n, gap) => n + gap, 0);
  const head = Math.round(HEAD * sampleRate);
  const out = new Float32Array(head + body + Math.round(TAIL * sampleRate));
  let at = head;
  pieces.forEach((piece, i) => {
    out.set(piece, at);
    at += piece.length + gaps[i];
  });
  return levelled(out);
}

/** A normal 16-bit mono WAV file, so a recorded line can be saved and played anywhere. */
export function wavBlob(samples: Float32Array, sampleRate: number): Blob {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(value * 32767), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

/** Lays recorded lines one after another with a pause, the way they are said in the video. */
export function joinLines(lines: { samples: Float32Array; gap: number }[], sampleRate: number): Float32Array<ArrayBuffer> {
  const length =
    lines.reduce((n, line) => n + line.samples.length + Math.round(line.gap * sampleRate), 0) + Math.round(0.2 * sampleRate);
  const out = new Float32Array(length);
  let at = 0;
  for (const line of lines) {
    out.set(line.samples, at);
    at += line.samples.length + Math.round(line.gap * sampleRate);
  }
  return out;
}
