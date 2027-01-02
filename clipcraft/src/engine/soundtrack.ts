import { renderMusic } from './music';
import type { Timeline } from './timeline';
import type { Project } from './types';
import { voiceClip } from './voices';

/** The music loop is this long, so a short pattern repeats without a seam. */
const LOOP_SECONDS = 8;

/** How loud the music sits at 100%: under the voices, where a bed belongs. */
const MUSIC_GAIN = 0.32;

const loops = new Map<string, AudioBuffer>();

function musicLoop(context: BaseAudioContext, id: string): AudioBuffer {
  const key = `${id}|${context.sampleRate}`;
  const known = loops.get(key);
  if (known) return known;
  const samples = renderMusic(id, LOOP_SECONDS, context.sampleRate);
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);
  loops.set(key, buffer);
  return buffer;
}

/**
 * Schedules the background music on an audio context so that video time `from`
 * plays at context time `startAt`, looped for the whole video. Returns a stop function.
 */
export function scheduleMusic(context: BaseAudioContext, project: Project, from = 0, startAt = 0) {
  if (project.music === 'none' || project.musicVolume <= 0) return () => {};
  const source = new AudioBufferSourceNode(context, { buffer: musicLoop(context, project.music), loop: true });
  const gain = new GainNode(context, { gain: project.musicVolume * MUSIC_GAIN });
  source.connect(gain).connect(context.destination);
  source.start(startAt, from % LOOP_SECONDS);
  return () => source.stop();
}

/**
 * Schedules every voice-over on an audio context so that video time `from`
 * plays at context time `startAt`. Returns a function that stops them.
 */
export function scheduleVoices(context: BaseAudioContext, project: Project, timeline: Timeline, from = 0, startAt = 0) {
  const sources: AudioBufferSourceNode[] = [];
  for (const { message, showAt } of timeline.beats) {
    const buffer = voiceClip(project, message);
    if (!buffer || showAt + buffer.duration <= from) continue;
    const source = new AudioBufferSourceNode(context, { buffer });
    // The line's own emphasis is baked into the recorded audio, so it plays at one level.
    source.connect(context.destination);
    source.start(startAt + Math.max(0, showAt - from), Math.max(0, from - showAt));
    sources.push(source);
  }
  return () => sources.forEach((source) => source.stop());
}
