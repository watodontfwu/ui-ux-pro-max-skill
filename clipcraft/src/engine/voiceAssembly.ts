/** The model speaks one sentence at a time; these are the pauses around the whole line. */
const HEAD = 0.08;
const TAIL = 0.3;

/** A pause after a sentence, in seconds, so lines breathe instead of running together. */
export function pauseAfter(text: string): number {
  const line = text.trim();
  if (!line) return 0.12;
  if (/[.!?…]$/.test(line)) return 0.3;
  if (/[,;:—-]$/.test(line)) return 0.18;
  return 0.14;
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

/** Joins the per-sentence clips into one line, with a natural pause between sentences. */
export function joinParts(parts: { samples: Float32Array; text: string }[], sampleRate: number): Float32Array<ArrayBuffer> {
  const gaps = parts.map((part, i) => (i === parts.length - 1 ? 0 : Math.round(pauseAfter(part.text) * sampleRate)));
  const body = parts.reduce((n, part) => n + part.samples.length, 0) + gaps.reduce((n, gap) => n + gap, 0);
  const head = Math.round(HEAD * sampleRate);
  const out = new Float32Array(head + body + Math.round(TAIL * sampleRate));
  let at = head;
  parts.forEach((part, i) => {
    out.set(part.samples, at);
    at += part.samples.length + gaps[i];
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
