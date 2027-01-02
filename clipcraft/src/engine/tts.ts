/**
 * ElevenLabs speech, through ClipCraft's own API. The browser never sees the
 * key: it asks the server, and the server talks to ElevenLabs.
 *
 * Every line that comes back is kept, on this page and in this browser, so a
 * line is only paid for once. The limits here mirror server/elevenlabs.mjs,
 * which enforces them again.
 */

export interface Voice {
  id: string;
  name: string;
  description: string;
}

export const MAX_TEXT = 2000;
export const MIN_SPEED = 0.7;
export const MAX_SPEED = 1.2;
export const SPEED_STEP = 0.05;
export const DEFAULT_SPEED = 1;

/** What a voice says when it is previewed. */
export const PREVIEW_LINE = 'Hey, it’s me. This is how I sound in your clip.';

/**
 * ElevenLabs' own default voices. A new person starts on one of these, and a
 * key scoped without `voices_read` can still speak with them.
 */
export const DEFAULT_VOICES: Voice[] = [
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', description: 'female · american · soft' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', description: 'male · american · well-rounded' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', description: 'male · american · deep' },
  { id: 'XrExE9yKIg1WjnnlVkGX', name: 'Matilda', description: 'female · american · warm' },
  { id: 'N2lVS1w4EtoT3dr4eOWO', name: 'Callum', description: 'male · american · intense' },
];

/* -------------------------------------------------------------------------- */
/* The API                                                                     */
/* -------------------------------------------------------------------------- */

function isVoice(value: unknown): value is Voice {
  if (typeof value !== 'object' || value === null) return false;
  const { id, name } = value as Partial<Voice>;
  return typeof id === 'string' && typeof name === 'string';
}

async function failure(response: Response): Promise<Error> {
  try {
    const body: unknown = await response.json();
    const message = (body as { error?: unknown })?.error;
    if (typeof message === 'string' && message.trim()) return new Error(message);
  } catch {
    /* not JSON: fall through */
  }
  if (response.status === 429) return new Error('Too many voices at once. Wait a moment and try again.');
  return new Error(`ClipCraft could not make that voice (${response.status}). Try again.`);
}

let voiceList: Promise<Voice[]> | null = null;

/** GET /api/tts/voices: the voices this ClipCraft server can use. Asked once a page. */
export function loadVoices(): Promise<Voice[]> {
  voiceList ??= (async () => {
    let response: Response;
    try {
      response = await fetch('/api/tts/voices', { credentials: 'include' });
    } catch {
      voiceList = null;
      throw new Error('Cannot reach ClipCraft. Check your connection and try again.');
    }
    if (!response.ok) {
      voiceList = null;
      throw await failure(response);
    }
    const body: unknown = await response.json().catch(() => null);
    const voices = (body as { voices?: unknown })?.voices;
    const list = Array.isArray(voices) ? voices.filter(isVoice) : [];
    return list.length ? list : DEFAULT_VOICES;
  })();
  return voiceList;
}

/** POST /api/tts/speech: MP3 audio of `text` in `voiceId` at `speed`. */
async function request(text: string, voiceId: string, speed: number, signal?: AbortSignal): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch('/api/tts/speech', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voiceId, speed }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Cannot reach ClipCraft. Check your connection and try again.');
  }
  if (!response.ok) throw await failure(response);
  const blob = await response.blob();
  if (!blob.size) throw new Error('The voice came back empty. Try again.');
  return blob;
}

/* -------------------------------------------------------------------------- */
/* Keeping what was paid for                                                   */
/* -------------------------------------------------------------------------- */

const keyOf = (text: string, voiceId: string, speed: number) => `${voiceId}|${speed.toFixed(2)}|${text}`;

/** The audio of this page's lines, so playing again costs nothing. */
const blobs = new Map<string, Blob>();
const buffers = new Map<string, AudioBuffer>();

const STORE = 'clips';
let db: Promise<IDBDatabase | null> | null = null;

function database(): Promise<IDBDatabase | null> {
  db ??= new Promise((resolve) => {
    try {
      const open = indexedDB.open('clipcraft-voices', 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return db;
}

/** Lines made in an earlier visit, so a reload does not pay for them again. */
async function stored(key: string): Promise<Blob | null> {
  const open = await database();
  if (!open) return null;
  return new Promise((resolve) => {
    const get = open.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    get.onsuccess = () => resolve(get.result instanceof Blob ? get.result : null);
    get.onerror = () => resolve(null);
  });
}

function keep(key: string, blob: Blob) {
  blobs.set(key, blob);
  void database().then((open) => {
    if (!open) return;
    try {
      open.transaction(STORE, 'readwrite').objectStore(STORE).put(blob, key);
    } catch {
      /* Full or read-only storage: the line still plays, it just isn't remembered. */
    }
  });
}

/** The MP3 of one line, from this page, from this browser, or from ElevenLabs. */
export async function speechBlob(text: string, voiceId: string, speed: number, signal?: AbortSignal): Promise<Blob> {
  const spoken = text.trim().slice(0, MAX_TEXT);
  const rate = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  const key = keyOf(spoken, voiceId, rate);
  const known = blobs.get(key) ?? (await stored(key));
  if (known) {
    blobs.set(key, known);
    return known;
  }
  const blob = await request(spoken, voiceId, rate, signal);
  keep(key, blob);
  return blob;
}

let decoder: AudioContext | null = null;

/** The line as audio a video can mix, decoded once per page. */
export async function speechBuffer(text: string, voiceId: string, speed: number, signal?: AbortSignal): Promise<AudioBuffer> {
  const spoken = text.trim().slice(0, MAX_TEXT);
  const rate = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  const key = keyOf(spoken, voiceId, rate);
  const known = buffers.get(key);
  if (known) return known;
  const blob = await speechBlob(spoken, voiceId, rate, signal);
  decoder ??= new AudioContext();
  const buffer = await decoder.decodeAudioData(await blob.arrayBuffer());
  buffers.set(key, buffer);
  return buffer;
}

/** A line that has already been made, if it has. */
export function knownBuffer(text: string, voiceId: string, speed: number): AudioBuffer | undefined {
  return buffers.get(keyOf(text.trim(), voiceId, Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed))));
}

/* -------------------------------------------------------------------------- */
/* One MP3 out of several                                                      */
/* -------------------------------------------------------------------------- */

/** Where an MP3's ID3v2 tag ends: a file's frames start after it. */
function tagEnd(bytes: Uint8Array): number {
  if (bytes.length < 10 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return 0;
  const size = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
  return Math.min(bytes.length, 10 + size);
}

/**
 * Joins MP3s made by the same service into one file. Every clip is the same
 * bitrate and sample rate, so their frames follow each other cleanly once the
 * tags in front of them are dropped.
 */
export async function joinMp3(parts: Blob[]): Promise<Blob> {
  const bodies = await Promise.all(
    parts.map(async (part) => {
      const bytes = new Uint8Array(await part.arrayBuffer());
      return bytes.subarray(tagEnd(bytes));
    }),
  );
  return new Blob(bodies, { type: 'audio/mpeg' });
}
