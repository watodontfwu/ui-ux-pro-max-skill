export type ChatApp = 'imessage' | 'snapchat';
export type ChatTheme = 'light' | 'dark';
export type FormatId = 'tiktok' | 'reels' | 'shorts' | 'youtube';

export interface Person {
  id: string;
  name: string;
  voice: string;
}

export interface Message {
  id: string;
  personId: string;
  text: string;
  /** A picture sent with the message, saved as a small data URL. */
  photo?: string;
}

export interface Project {
  clipId: string;
  format: FormatId;
  app: ChatApp;
  theme: ChatTheme;
  /** Message text height in pixels of the finished 1080p video. */
  textSize: number;
  voiceOver: boolean;
  /** The person whose phone we are looking at. */
  meId: string;
  people: Person[];
  messages: Message[];
}

export const FORMATS: Record<FormatId, { label: string; width: number; height: number }> = {
  tiktok: { label: 'TikTok', width: 1080, height: 1920 },
  reels: { label: 'Instagram Reel', width: 1080, height: 1920 },
  shorts: { label: 'YouTube Short', width: 1080, height: 1920 },
  youtube: { label: 'YouTube wide', width: 1920, height: 1080 },
};

export const TEXT_SIZE = { min: 32, max: 72, default: 46 };
