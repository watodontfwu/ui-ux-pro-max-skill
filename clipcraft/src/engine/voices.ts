import { delivery, spokenText } from './speech';
import type { Message, Project } from './types';
import type { VoiceReply, VoiceRequest } from './voice.worker';

/** What the voice-over is busy with, for progress messages. */
export type VoiceProgress = { stage: 'download'; percent: number } | { stage: 'record'; done: number; total: number };

const recorded = new Map<string, AudioBuffer>();
const waiting = new Map<number, { resolve: (b: AudioBuffer) => void; reject: (e: Error) => void }>();
let worker: Worker | null = null;
let nextId = 0;
let onDownload: (percent: number) => void = () => {};

const failure = () =>
  new Error("The voices couldn't be loaded. Check your internet connection and try again, or turn voice-over off.");

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<VoiceReply>) => {
    if (data.type === 'download') return onDownload(data.percent);
    const job = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.type === 'error') job?.reject(failure());
    else job?.resolve(trimmed(data.samples, data.sampleRate));
  };
  worker.onerror = () => {
    waiting.forEach((job) => job.reject(failure()));
    waiting.clear();
    worker = null;
  };
  return worker;
}

/** Cuts the silence the model leaves around a line, so replies come quickly. */
function trimmed(samples: Float32Array<ArrayBuffer>, sampleRate: number): AudioBuffer {
  const loud = (v: number) => Math.abs(v) > 0.01;
  const pad = Math.round(sampleRate * 0.05);
  const start = Math.max(0, samples.findIndex(loud) - pad);
  const end = Math.min(samples.length, samples.findLastIndex(loud) + pad);
  const body = end > start ? samples.slice(start, end) : samples;
  const buffer = new AudioBuffer({ length: Math.max(1, body.length), numberOfChannels: 1, sampleRate });
  buffer.copyToChannel(body, 0);
  return buffer;
}

const keyOf = (voice: string, text: string) => `${voice}|${delivery(text).speed}|${spokenText(text)}`;

async function record(voice: string, text: string): Promise<AudioBuffer> {
  const key = keyOf(voice, text);
  const known = recorded.get(key);
  if (known) return known;
  const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    getWorker().postMessage({ id, text: spokenText(text), voice, speed: delivery(text).speed } satisfies VoiceRequest);
  });
  recorded.set(key, buffer);
  return buffer;
}

const voiceOf = (project: Project, message: Message) => project.people.find((p) => p.id === message.personId)?.voice;

/** The recorded line for a message, if voice-over is on and it has been recorded. */
export function voiceClip(project: Project, message: Message): AudioBuffer | undefined {
  const voice = voiceOf(project, message);
  return project.voiceOver && voice ? recorded.get(keyOf(voice, message.text)) : undefined;
}

/** Records every line that is still missing. */
export async function recordVoices(project: Project, onProgress: (p: VoiceProgress) => void, signal?: AbortSignal) {
  if (!project.voiceOver) return;
  const missing = project.messages.filter((m) => spokenText(m.text) && !voiceClip(project, m));
  if (!missing.length) return;
  onDownload = (percent) => onProgress({ stage: 'download', percent });
  let done = 0;
  onProgress({ stage: 'record', done, total: missing.length });
  for (const message of missing) {
    signal?.throwIfAborted();
    await record(voiceOf(project, message)!, message.text);
    onProgress({ stage: 'record', done: ++done, total: missing.length });
  }
  signal?.throwIfAborted();
}

let output: AudioContext | null = null;
/** Must first be called from a click, or browsers keep the sound off. */
export function audioOutput(): AudioContext {
  output ??= new AudioContext();
  void output.resume();
  return output;
}

let sampleSource: AudioBufferSourceNode | null = null;
/** Says a line in one voice, so people can hear it before choosing. */
export async function auditionVoice(voice: string, line: string, onProgress: (p: VoiceProgress) => void) {
  const context = audioOutput();
  onDownload = (percent) => onProgress({ stage: 'download', percent });
  const buffer = await record(voice, line);
  sampleSource?.stop();
  sampleSource = new AudioBufferSourceNode(context, { buffer });
  sampleSource.connect(context.destination);
  sampleSource.start();
}
