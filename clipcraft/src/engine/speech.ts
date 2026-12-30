export interface Voice {
  id: string;
  label: string;
}

/** Voices of the Kokoro speech model, ordered so neighbours sound different. */
export const VOICES: Voice[] = [
  { id: 'af_heart', label: 'Heart, warm American woman' },
  { id: 'am_michael', label: 'Michael, easygoing American man' },
  { id: 'af_bella', label: 'Bella, lively American woman' },
  { id: 'am_fenrir', label: 'Fenrir, intense American man' },
  { id: 'bf_emma', label: 'Emma, crisp British woman' },
  { id: 'bm_george', label: 'George, deep British man' },
  { id: 'af_nicole', label: 'Nicole, whispering American woman' },
  { id: 'am_puck', label: 'Puck, playful American man' },
  { id: 'af_sarah', label: 'Sarah, calm American woman' },
  { id: 'bm_fable', label: 'Fable, storyteller British man' },
];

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
 * The pace every line starts from. Kokoro's own pace is a touch brisk for a chat: reading a
 * little slower leaves the model room for its pitch contour, which is what makes a line sound
 * spoken rather than recited. Big speed jumps are what make a voice sound synthetic, so the
 * moods below only nudge it.
 */
export const PACE = 0.94;

/** How a line is said: a conversational pace, nudged by how it is written. */
export function delivery(text: string): { speed: number; gain: number } {
  const letters = text.replace(/[^\p{L}]/gu, '');
  const shouting = letters.length > 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  if (shouting || /!{2,}/.test(text)) return { speed: PACE * 1.08, gain: 1.12 };
  if (/(\.{3}|…)\s*$/.test(text)) return { speed: PACE * 0.93, gain: 0.85 };
  // A question is asked a little slower so it lifts at the end instead of rushing off it.
  if (/\?\s*$/.test(text)) return { speed: PACE * 0.97, gain: 1 };
  return { speed: PACE, gain: 1 };
}
