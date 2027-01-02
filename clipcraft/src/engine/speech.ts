import { DEFAULT_VOICES } from './tts';

const WOMAN = DEFAULT_VOICES[0].id;
const OTHER_MAN = DEFAULT_VOICES[1].id;
const MAN = DEFAULT_VOICES[2].id;

/**
 * Puts a voice saved by an older version onto an ElevenLabs voice. Older saves
 * hold Kokoro ids, which look like `af_bella` or `hm_omega`; ElevenLabs ids do
 * not, and are kept as they are.
 */
export function voiceFor(saved: string): string {
  if (!/^[a-z]{2}_[a-z]+$/.test(saved)) return saved || WOMAN;
  // The Hindi voices (the old Indian man and woman) become the other voices.
  if (saved[0] === 'h') return saved[1] === 'm' ? OTHER_MAN : WOMAN;
  return saved[1] === 'm' ? MAN : WOMAN;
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
