export interface Clip {
  id: string;
  title: string;
  /** Page the footage was downloaded from (Pexels License: free to use). */
  source?: string;
}

const pexels = (slug: string) => `https://www.pexels.com/video/${slug}/`;

const RUNS: Clip[] = [
  { id: 'rooftop-pov', title: 'Rooftop run, first person', source: pexels('extreme-rooftop-parkour-adventure-29576052') },
  { id: 'terracotta-vault', title: 'Terracotta roof vault', source: pexels('daring-parkour-on-rooftop-in-urban-landscape-37403353') },
  { id: 'sea-gap', title: 'Sprint and gap by the sea', source: pexels('urban-parkour-athlete-leaping-across-rooftops-30447059') },
  { id: 'ledge-pov', title: 'Ledge run, first person', source: pexels('daredevil-on-rooftop-with-ocean-view-31043536') },
  { id: 'concrete-frame', title: 'Concrete frame run', source: pexels('a-man-jumping-off-a-building-in-the-middle-of-a-city-27973995') },
  { id: 'wall-tops', title: 'Along the wall tops', source: pexels('parkour-stunts-on-abandoned-building-rooftop-29845883') },
  { id: 'sun-leap', title: 'Leap into the sun', source: pexels('daring-rooftop-parkour-stunt-in-sunny-urban-setting-29681204') },
  { id: 'long-drop', title: 'Brick block drop', source: pexels('adrenalina-27974045') },
  { id: 'graffiti-wall', title: 'Graffiti wall jump', source: pexels('dynamic-parkour-jump-on-urban-rooftops-39493686') },
  { id: 'wide-edge', title: 'Roof edge, wide shot', source: pexels('daring-parkour-on-abandoned-building-rooftop-35652526') },
];

/** The blocky parkour gameplay that was sent in, cut to a minute like the rooftop runs. */
const SUPPLIED: Clip[] = [{ id: 'parkour-game', title: 'Minecraft parkour run' }];

/** Every backdrop is filmed: the first one is the default for a new video. */
export const CLIPS: Clip[] = [...RUNS, ...SUPPLIED];

export const clipById = (id: string) => CLIPS.find((clip) => clip.id === id);

export const clipVideo = (id: string) => `/clips/${id}.mp4`;
export const clipPoster = (id: string) => `/clips/${id}.webp`;
