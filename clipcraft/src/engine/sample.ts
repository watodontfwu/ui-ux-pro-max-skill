import { DEFAULT_SPEED, DEFAULT_VOICES } from './tts';
import { TEXT_SIZE, type Project } from './types';

export const SAMPLE_SCRIPT = `Mia: did you post the clip
Me: editing
Mia: it's nine seconds long
Me: the cut has to land
Mia: it's been an hour
Me: ok it's up
Mia: 40k views already
Me: told you the cut lands`;

const lines = SAMPLE_SCRIPT.split('\n').map((line) => line.split(': '));

export const SAMPLE_PROJECT: Project = {
  clipId: 'rooftop-pov',
  format: 'tiktok',
  quality: 'hd',
  app: 'imessage',
  theme: 'light',
  textSize: TEXT_SIZE.default,
  voiceOver: true,
  music: 'none',
  musicVolume: 1,
  meId: 'me',
  people: [
    { id: 'me', name: 'Me', voice: DEFAULT_VOICES[2].id, voiceSpeed: DEFAULT_SPEED },
    { id: 'mia', name: 'Mia', voice: DEFAULT_VOICES[0].id, voiceSpeed: DEFAULT_SPEED },
  ],
  messages: lines.map(([name, text], i) => ({ id: `sample-${i}`, personId: name.toLowerCase(), text })),
};
