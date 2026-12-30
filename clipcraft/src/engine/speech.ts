export interface Voice {
  id: string;
  label: string;
}

/** The three voices of the Kokoro speech model: a woman, a man and an Indian man. */
export const VOICES: Voice[] = [
  { id: 'af_bella', label: 'Bright young woman' },
  { id: 'am_fenrir', label: 'Confident man' },
  { id: 'hm_omega', label: 'Raj, Indian man' },
];

/** Puts a voice saved by an older version onto one of the three. */
export function voiceFor(saved: string): string {
  if (VOICES.some((v) => v.id === saved)) return saved;
  // Voice ids are language + gender, e.g. am_michael, bf_emma, hm_omega.
  if (/^h[fm]_/.test(saved)) return saved[1] === 'm' ? 'hm_omega' : 'af_bella';
  return saved[1] === 'm' ? 'am_fenrir' : 'af_bella';
}

const SLANG: Record<string, string> = {
  omg: 'oh my god',
  omw: 'on my way',
  idk: "I don't know",
  idc: "I don't care",
  brb: 'be right back',
  btw: 'by the way',
  ngl: 'not gonna lie',
  tbh: 'to be honest',
  fr: 'for real',
  rn: 'right now',
  wtf: 'what the',
  wth: 'what the heck',
  smh: 'shaking my head',
  nvm: 'never mind',
  ily: 'I love you',
  imo: 'in my opinion',
  ikr: 'I know, right',
  lmk: 'let me know',
  ty: 'thank you',
  pls: 'please',
  plz: 'please',
  u: 'you',
  ur: 'your',
  r: 'are',
  thx: 'thanks',
  lmao: 'ha ha ha',
  lol: 'ha ha',
  bc: 'because',
};

/** Turns a typed message into words a voice can read. Empty when there is nothing to say. */
export function spokenText(text: string): string {
  const words = text
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}\u{1f1e6}-\u{1f1ff}]/gu, ' ')
    .replace(/[\p{L}']+/gu, (word) => {
      const slang = Object.hasOwn(SLANG, word.toLowerCase()) ? SLANG[word.toLowerCase()] : undefined;
      if (slang) return slang;
      // Shouted words are otherwise spelled out letter by letter.
      return word.length > 3 && word === word.toUpperCase() ? word.toLowerCase() : word;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return /[\p{L}\p{N}]/u.test(words) ? words : '';
}

/**
 * How a phrase is said. Kokoro's own pace is a touch brisk for a chat, so every line starts
 * from `PACE`. Anything that expresses feeling pushes it: an exclamation is read a little
 * faster, louder and brighter, a question lifts, and a trailing-off line drops back.
 * `pitch` is a resampling factor applied to the recorded phrase (1 is unchanged).
 */
export interface Delivery {
  speed: number;
  gain: number;
  pitch: number;
}

/** The pace every phrase starts from. */
export const PACE = 0.97;

export function delivery(text: string): Delivery {
  const letters = text.replace(/[^\p{L}]/gu, '');
  const shouting = letters.length > 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  if (shouting || /!{2,}/.test(text)) return { speed: PACE * 1.1, gain: 1.35, pitch: 1.05 };
  if (/!\s*$/.test(text)) return { speed: PACE * 1.07, gain: 1.3, pitch: 1.04 };
  if (/\?\s*$/.test(text)) return { speed: PACE * 0.98, gain: 1.12, pitch: 1.02 };
  if (/(\.{3}|…)\s*$/.test(text)) return { speed: PACE * 0.92, gain: 0.8, pitch: 0.97 };
  return { speed: PACE, gain: 1, pitch: 1 };
}
