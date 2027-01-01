/**
 * ElevenLabs speech, through ClipCraft's own API. The browser never sees the
 * key: it asks the server, and the server talks to ElevenLabs.
 *
 * The limits here mirror server/elevenlabs.mjs, which enforces them again.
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

/** What every voice says when it is previewed. */
export const PREVIEW_LINE = 'Hey, it’s me. This is how I sound in your clip.';

/** The text the page starts with, so the button is never a dead end. */
export const SAMPLE_TEXT = 'Okay so I posted the clip and it already has forty thousand views.';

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
  return new Error(`ClipCraft could not do that (${response.status}). Try again.`);
}

/** GET /api/tts/voices: the voices this ClipCraft server can use. */
export async function loadVoices(): Promise<Voice[]> {
  let response: Response;
  try {
    response = await fetch('/api/tts/voices', { credentials: 'include' });
  } catch {
    throw new Error('Cannot reach ClipCraft. Check your connection and try again.');
  }
  if (!response.ok) throw await failure(response);
  const body: unknown = await response.json().catch(() => null);
  const voices = (body as { voices?: unknown })?.voices;
  return Array.isArray(voices) ? voices.filter(isVoice) : [];
}

/** POST /api/tts/speech: MP3 audio of `text` in `voiceId` at `speed`. */
export async function generateSpeech(text: string, voiceId: string, speed: number): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch('/api/tts/speech', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voiceId, speed }),
    });
  } catch {
    throw new Error('Cannot reach ClipCraft. Check your connection and try again.');
  }
  if (!response.ok) throw await failure(response);

  const blob = await response.blob();
  if (!blob.size) throw new Error('The voice came back empty. Try again.');
  return blob;
}
