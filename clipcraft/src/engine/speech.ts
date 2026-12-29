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
 * How a line is said. Speech stays close to normal pace: big speed jumps are what make
 * a generated voice sound synthetic, so shouting is only a touch quicker and louder.
 */
export function delivery(text: string): { speed: number; gain: number } {
  const letters = text.replace(/[^\p{L}]/gu, '');
  const shouting = letters.length > 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  if (shouting || /!{2,}/.test(text)) return { speed: 1.05, gain: 1.15 };
  if (/(\.{3}|…)\s*$/.test(text)) return { speed: 0.96, gain: 0.85 };
  return { speed: 1, gain: 1 };
}
