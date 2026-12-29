import { TEXT_SIZE, type Project } from './types';

export const SAMPLE_SCRIPT = `Mia: where are you??
Me: on the roof
Mia: WHICH roof
Me: ok so technically all of them
Mia: I can see you from the kitchen
Me: wave back then
Mia: jumping is NOT a commute
Me: home in two minutes`;

const lines = SAMPLE_SCRIPT.split('\n').map((line) => line.split(': '));

export const SAMPLE_PROJECT: Project = {
  clipId: 'rooftop-pov',
  format: 'tiktok',
  app: 'imessage',
  theme: 'light',
  textSize: TEXT_SIZE.default,
  voiceOver: true,
  meId: 'me',
  people: [
    { id: 'me', name: 'Me', voice: 'am_michael' },
    { id: 'mia', name: 'Mia', voice: 'af_heart' },
  ],
  messages: lines.map(([name, text], i) => ({ id: `sample-${i}`, personId: name.toLowerCase(), text })),
};
