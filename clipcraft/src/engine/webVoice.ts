import { delivery, spokenText } from './speech';
import type { Timeline } from './timeline';
import type { Project } from './types';

/**
 * The voices the device itself can speak with, through the Web Speech API. They are the
 * natural-sounding ones and cost nothing to load, but only the visitor's own browser has
 * them: a bare Linux Chrome reports none at all.
 */
export function browserVoices(): SpeechSynthesisVoice[] {
  return typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();
}

export const hasBrowserVoices = () => browserVoices().length > 0;

/** What each ClipCraft voice looks for in the device's voices, most telling first. */
const WANTED: Record<string, RegExp[]> = {
  af_bella: [/google us english/i, /samantha|aria|jenny|zira|karen|moira|tessa|serena/i, /\bfemale\b|\bwoman\b/i],
  am_fenrir: [/google uk english male/i, /daniel|alex|guy|david|ryan|george|fred|james/i, /\bmale\b|\bman\b/i],
  hm_omega: [/en[-_]in/i, /rishi|prabhat|aditi|veena|india/i, /\bmale\b|\bman\b/i],
};

const ENGLISH = /^en([-_]|$)/i;

/** The device voice that best stands in for one of the three ClipCraft voices. */
export function systemVoice(voiceId: string): SpeechSynthesisVoice | undefined {
  const voices = browserVoices().filter((voice) => ENGLISH.test(voice.lang));
  const wanted = WANTED[voiceId] ?? [];
  let best: SpeechSynthesisVoice | undefined;
  let score = 0;
  for (const voice of voices) {
    const found = wanted.filter((pattern) => pattern.test(`${voice.name} ${voice.lang}`)).length;
    if (found > score) {
      best = voice;
      score = found;
    }
  }
  return best ?? voices[0];
}

/** One whole message as an utterance, at the pace and emphasis its punctuation asks for. */
export function utterance(text: string, voiceId: string): SpeechSynthesisUtterance | null {
  const line = spokenText(text);
  if (!line || typeof SpeechSynthesisUtterance === 'undefined') return null;
  const said = new SpeechSynthesisUtterance(line);
  const voice = systemVoice(voiceId);
  if (voice) {
    said.voice = voice;
    said.lang = voice.lang;
  }
  const { speed, gain } = delivery(line);
  said.rate = Math.min(2, Math.max(0.5, speed));
  said.volume = Math.min(1, gain);
  return said;
}

/** Says one line out loud, so a person can be heard before the whole video is played. */
export function speakLine(text: string, voiceId: string) {
  const said = utterance(text, voiceId);
  if (!said || typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  speechSynthesis.speak(said);
}

/**
 * Speaks every message as the video plays, so the chat is heard in the device's own
 * voices. Returns a function that stops the speech, for a pause or an edit.
 */
export function scheduleBrowserVoices(
  project: Project,
  timeline: Timeline,
  from: number,
  startAt: number,
  context: BaseAudioContext,
) {
  if (typeof speechSynthesis === 'undefined') return () => {};
  speechSynthesis.cancel();
  if (!project.voiceOver) return () => {};
  const timers: number[] = [];
  // The picture starts a moment after the sound does, so the lines do too.
  const lead = Math.max(0, startAt - context.currentTime);
  for (const { message, showAt } of timeline.beats) {
    const person = project.people.find((p) => p.id === message.personId);
    if (!person || !spokenText(message.text)) continue;
    const delay = showAt - from + lead;
    if (delay < -0.25) continue; // Said before the point playback started from.
    const said = utterance(message.text, person.voice);
    if (said) timers.push(window.setTimeout(() => speechSynthesis.speak(said), Math.max(0, delay) * 1000));
  }
  return () => {
    for (const timer of timers) clearTimeout(timer);
    speechSynthesis.cancel();
  };
}
