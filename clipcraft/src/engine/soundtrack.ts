import { delivery } from './speech';
import type { Timeline } from './timeline';
import type { Project } from './types';
import { voiceClip } from './voices';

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
    source.connect(new GainNode(context, { gain: delivery(message.text).gain })).connect(context.destination);
    source.start(startAt + Math.max(0, showAt - from), Math.max(0, from - showAt));
    sources.push(source);
  }
  return () => sources.forEach((source) => source.stop());
}
