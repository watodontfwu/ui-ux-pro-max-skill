/**
 * ElevenLabs text-to-speech, kept behind ClipCraft's own API so the key never
 * reaches the browser. Every request carries the key in a server-only header.
 *
 * Environment:
 *   ELEVENLABS_API_KEY  key from elevenlabs.io (speech answers 503 without it)
 *   ELEVENLABS_MODEL    model id (default eleven_multilingual_v2)
 *   ELEVENLABS_API_URL  API host, for pointing tests at a mock
 */

const DEFAULT_API_URL = 'https://api.elevenlabs.io';
const DEFAULT_MODEL = 'eleven_multilingual_v2';
const VOICES_TTL_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 30_000;

/** Longest text one request may carry; the page counts characters against it. */
export const MAX_TEXT = 2000;
/** ElevenLabs reads `speed` between 0.7 and 1.2. */
export const MIN_SPEED = 0.7;
export const MAX_SPEED = 1.2;
export const DEFAULT_SPEED = 1;

const VOICE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A failure the API can hand back to the page as it is. */
export class SpeechError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'SpeechError';
    this.status = status;
  }
}

const baseUrl = () => (process.env.ELEVENLABS_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');
const modelId = () => process.env.ELEVENLABS_MODEL || DEFAULT_MODEL;

function apiKey() {
  const key = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (!key) {
    throw new SpeechError(503, 'ElevenLabs is not connected yet. Add an API key on the server to turn speech on.');
  }
  return key;
}

async function call(path, init = {}) {
  const key = apiKey();
  let response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      ...init,
      headers: { 'xi-api-key': key, ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new SpeechError(504, 'ElevenLabs took too long to answer. Try again.');
    }
    throw new SpeechError(502, 'Could not reach ElevenLabs. Check the server’s connection and try again.');
  }

  if (response.ok) return response;

  // The body is small JSON and says why the call failed. A scoped key is
  // reported as `unauthorized` with `status: missing_permissions`.
  const failure = (await response.json().catch(() => null))?.detail || {};
  const scoped = failure.code === 'missing_permissions' || failure.status === 'missing_permissions';
  if (response.status === 401 || response.status === 403) {
    const error = new SpeechError(
      502,
      scoped
        ? 'The ElevenLabs key is missing a permission it needs. Check the key’s scope in ElevenLabs.'
        : 'ElevenLabs rejected the API key. Check the key on the server.',
    );
    error.code = scoped ? 'missing_permissions' : failure.code || '';
    throw error;
  }
  if (response.status === 402) {
    throw new SpeechError(402, 'That voice needs a paid ElevenLabs plan. Pick another voice.');
  }
  if (response.status === 422) {
    throw new SpeechError(400, 'ElevenLabs could not read that text. Try different words.');
  }
  if (response.status === 429) {
    throw new SpeechError(429, 'ElevenLabs is busy with this key. Wait a moment and try again.');
  }
  throw new SpeechError(502, `ElevenLabs could not make that voice (${response.status}). Try again.`);
}

function describe(labels) {
  if (!labels || typeof labels !== 'object') return '';
  return ['gender', 'accent', 'age', 'use_case']
    .map((field) => labels[field])
    .filter((value) => typeof value === 'string' && value.trim())
    .join(' · ')
    .replace(/_/g, ' ');
}

/**
 * ElevenLabs' own default voices. A key scoped without `voices_read` cannot
 * list the account's voices, but it can still speak with these.
 */
export const DEFAULT_VOICES = [
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', description: 'female · american · soft' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', description: 'male · american · well-rounded' },
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', description: 'male · american · deep' },
  { id: 'XrExE9yKIg1WjnnlVkGX', name: 'Matilda', description: 'female · american · warm' },
  { id: 'N2lVS1w4EtoT3dr4eOWO', name: 'Callum', description: 'male · american · intense' },
];

let cache = null;

/** The voices this key can use, remembered for a few minutes. */
export async function listVoices() {
  if (cache && Date.now() - cache.at < VOICES_TTL_MS) return cache.voices;

  let response;
  try {
    response = await call('/v1/voices', { headers: { accept: 'application/json' } });
  } catch (error) {
    // Without voices_read the key still speaks, so offer the default voices
    // instead of leaving the page with an empty menu.
    if (error instanceof SpeechError && error.code === 'missing_permissions') {
      cache = { at: Date.now(), voices: DEFAULT_VOICES };
      return DEFAULT_VOICES;
    }
    throw error;
  }
  const body = await response.json().catch(() => null);
  const raw = body && Array.isArray(body.voices) ? body.voices : [];
  const voices = raw
    .filter((voice) => voice && typeof voice.voice_id === 'string')
    .map((voice) => ({
      id: voice.voice_id,
      name: typeof voice.name === 'string' && voice.name.trim() ? voice.name : 'Voice',
      description: describe(voice.labels),
    }));

  if (!voices.length) throw new SpeechError(502, 'ElevenLabs returned no voices for this key.');
  cache = { at: Date.now(), voices };
  return voices;
}

/** Checks a request from the page and returns the cleaned values. */
export function readRequest(body) {
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) throw new SpeechError(400, 'Type something for the voice to say.');
  if (text.length > MAX_TEXT) {
    throw new SpeechError(400, `Keep the text under ${MAX_TEXT} characters.`);
  }

  const voiceId = typeof body.voiceId === 'string' ? body.voiceId.trim() : '';
  if (!VOICE_ID.test(voiceId)) throw new SpeechError(400, 'Pick a voice first.');

  const speed = body.speed === undefined || body.speed === null ? DEFAULT_SPEED : Number(body.speed);
  if (!Number.isFinite(speed) || speed < MIN_SPEED || speed > MAX_SPEED) {
    throw new SpeechError(400, `Speed must be between ${MIN_SPEED} and ${MAX_SPEED}.`);
  }

  return { text, voiceId, speed: Math.round(speed * 100) / 100 };
}

/** MP3 audio of `text` in `voiceId` at `speed`. */
export async function speak(body) {
  const { text, voiceId, speed } = readRequest(body);
  const response = await call(
    `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: modelId(),
        voice_settings: {
          stability: 0.4,
          similarity_boost: 0.75,
          style: 0.25,
          use_speaker_boost: true,
          speed,
        },
      }),
    },
  );

  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new SpeechError(502, 'ElevenLabs sent back no audio. Try again.');
  return audio;
}
