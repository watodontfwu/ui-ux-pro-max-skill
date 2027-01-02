export type ChatApp = 'imessage' | 'snapchat';
export type ChatTheme = 'light' | 'dark';
export type FormatId = 'tiktok' | 'reels' | 'shorts' | 'youtube';
/** 1080p at 30 fps, or 4K at 60 fps for the upload. */
export type QualityId = 'hd' | 'uhd';

export interface Person {
  id: string;
  name: string;
  /** An ElevenLabs voice id. */
  voice: string;
  /** How fast this person speaks: 0.7 to 1.2, 1 is ElevenLabs' own pace. */
  voiceSpeed: number;
}

export interface Message {
  id: string;
  personId: string;
  text: string;
  /** A picture sent with the message, saved as a small data URL. */
  photo?: string;
  /** How long the picture stays on screen, in seconds. */
  photoSeconds?: number;
}

export interface Project {
  clipId: string;
  format: FormatId;
  quality: QualityId;
  app: ChatApp;
  theme: ChatTheme;
  /** Message text height in pixels of the finished 1080p video. */
  textSize: number;
  voiceOver: boolean;
  /** Background music track id, or 'none'. */
  music: string;
  /** Background music level, 0 to 2 (0% to 200%). */
  musicVolume: number;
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

export const QUALITIES: Record<QualityId, { label: string; scale: number; fps: number; bitrate: number }> = {
  hd: { label: '1080p · 30 fps', scale: 1, fps: 30, bitrate: 9_000_000 },
  uhd: { label: '4K · 60 fps', scale: 2, fps: 60, bitrate: 45_000_000 },
};

export const TEXT_SIZE = { min: 32, max: 72, default: 46 };

/** How long a picture stays on screen, in seconds. */
export const PHOTO_SECONDS = { min: 1, max: 8, default: 2.4 };

/** A picture a browser can show: the formats the photo button accepts. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
