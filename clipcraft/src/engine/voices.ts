/**
 * The voice-over of a clip. Every line is spoken by ElevenLabs through
 * ClipCraft's own API, and the audio is kept (see `tts.ts`) so a line is made
 * once and then plays instantly in the preview and in the exported file.
 */
import { spokenText } from './speech';
import { DEFAULT_SPEED, MAX_SPEED, MIN_SPEED, PREVIEW_LINE, joinMp3, knownBuffer, speechBlob, speechBuffer } from './tts';
import type { Message, Person, Project } from './types';

/** What the voice-over is busy with, for progress messages. */
export type VoiceProgress = { stage: 'generate'; done: number; total: number; reused: number };

const speedOf = (person: Person) => Math.min(MAX_SPEED, Math.max(MIN_SPEED, person.voiceSpeed ?? DEFAULT_SPEED));

const personOf = (project: Project, message: Message) => project.people.find((p) => p.id === message.personId);

/** The line for a message, once it has been made. */
export function voiceClip(project: Project, message: Message): AudioBuffer | undefined {
  const person = personOf(project, message);
  if (!project.voiceOver || !person) return undefined;
  const text = spokenText(message.text);
  return text ? knownBuffer(text, person.voice, speedOf(person)) : undefined;
}

/** Every message that has something to say, in the order they are said. */
const spokenLines = (project: Project) => project.messages.filter((m) => spokenText(m.text) && personOf(project, m));

/** Makes every line that is still missing, and reports how many were already there. */
export async function recordVoices(project: Project, onProgress: (p: VoiceProgress) => void, signal?: AbortSignal) {
  if (!project.voiceOver) return;
  const lines = spokenLines(project);
  const missing = lines.filter((m) => !voiceClip(project, m));
  const reused = lines.length - missing.length;
  let done = 0;
  onProgress({ stage: 'generate', done, total: missing.length, reused });
  for (const message of missing) {
    signal?.throwIfAborted();
    const person = personOf(project, message)!;
    await speechBuffer(spokenText(message.text), person.voice, speedOf(person), signal);
    onProgress({ stage: 'generate', done: ++done, total: missing.length, reused });
  }
  signal?.throwIfAborted();
}

let sample: HTMLAudioElement | null = null;

/** Says a line in one person's voice, so they can be heard before the video is made. */
export async function auditionVoice(person: Person, line: string) {
  const text = spokenText(line) || PREVIEW_LINE;
  const blob = await speechBlob(text, person.voice, speedOf(person));
  const url = URL.createObjectURL(blob);
  sample?.pause();
  sample = new Audio(url);
  sample.onended = () => URL.revokeObjectURL(url);
  // A blocked autoplay is not a failure: the preview's own play button still works.
  await sample.play().catch(() => {});
}

/**
 * Everything one person says as one MP3 file, made of the same clips the video
 * uses. Returns null when that person has nothing to say yet.
 */
export async function downloadVoice(project: Project, personId: string, onProgress: (p: VoiceProgress) => void) {
  const person = project.people.find((p) => p.id === personId);
  if (!person) throw new Error('That person is not in this video any more.');
  const lines = spokenLines(project).filter((m) => m.personId === personId);
  if (!lines.length) return null;
  const parts: Blob[] = [];
  let done = 0;
  onProgress({ stage: 'generate', done, total: lines.length, reused: 0 });
  for (const message of lines) {
    parts.push(await speechBlob(spokenText(message.text), person.voice, speedOf(person)));
    onProgress({ stage: 'generate', done: ++done, total: lines.length, reused: 0 });
  }
  return joinMp3(parts);
}

let output: AudioContext | null = null;

/** The sound of the preview. Must first be called from a click, or browsers keep it off. */
export function audioOutput(): AudioContext {
  output ??= new AudioContext();
  void output.resume();
  return output;
}
