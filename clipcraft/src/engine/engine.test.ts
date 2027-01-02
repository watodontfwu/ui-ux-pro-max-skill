import { describe, expect, it, vi } from 'vitest';
import { PLANS, VIDEO_COST } from '../payments/plans';
import { SAMPLE_PROJECT, SAMPLE_SCRIPT } from './sample';
import { parseScript, toScript } from './script';
import { freeVoice } from './script';
import { spokenText, voiceFor } from './speech';
import { buildTimeline } from './timeline';
import { PHOTO_SECONDS } from './types';
import { DEFAULT_SPEED, DEFAULT_VOICES, joinMp3 } from './tts';

const nobody = { people: [], meId: '' };

describe('parseScript', () => {
  it('creates people and messages in order', () => {
    const parsed = parseScript('Zoe: hey\nSam: hi\n\nzoe: come up', nobody)!;
    expect(parsed.people.map((p) => p.name)).toEqual(['Zoe', 'Sam']);
    expect(parsed.messages.map((m) => m.text)).toEqual(['hey', 'hi', 'come up']);
    expect(parsed.messages[2].personId).toBe(parsed.people[0].id);
    expect(parsed.people[0].voice).not.toBe(parsed.people[1].voice);
  });

  it('puts "Me" on my side and keeps the voice of people already there', () => {
    const parsed = parseScript('Mia: hi\nMe: hello', { people: SAMPLE_PROJECT.people, meId: 'mia' })!;
    expect(parsed.meId).toBe('me');
    expect(parsed.people[0].voice).toBe(SAMPLE_PROJECT.people[1].voice);
    // Everyone starts at ElevenLabs' own pace.
    expect(parsed.people.every((p) => p.voiceSpeed === DEFAULT_SPEED)).toBe(true);
  });

  it('gives every new person a voice nobody else is using', () => {
    const people = SAMPLE_PROJECT.people;
    const next = freeVoice(people);
    expect(people.some((p) => p.voice === next)).toBe(false);
    expect(DEFAULT_VOICES.some((v) => v.id === next)).toBe(true);
  });

  it('does not mistake times and links for names', () => {
    const parsed = parseScript('Sam: plan\nmeet at 5:30\nhttps://example.com', nobody)!;
    expect(parsed.messages).toHaveLength(1);
    expect(parsed.messages[0].text).toBe('plan meet at 5:30 https://example.com');
  });

  it('returns null when nobody speaks', () => {
    expect(parseScript('just some words', nobody)).toBeNull();
    expect(parseScript('Sam:', nobody)).toBeNull();
  });

  it('round-trips the sample', () => {
    expect(toScript(SAMPLE_PROJECT)).toBe(SAMPLE_SCRIPT);
  });
});

describe('speech', () => {
  it('reads slang and shouting as words and skips emoji', () => {
    expect(spokenText('idk u tell me 😭')).toBe("I don't know you tell me");
    expect(spokenText('WHICH roof')).toBe('which roof');
    expect(spokenText('😂😂')).toBe('');
    expect(spokenText('constructor')).toBe('constructor');
  });

  it('offers ElevenLabs voices to choose from', () => {
    expect(DEFAULT_VOICES.length).toBeGreaterThanOrEqual(5);
    DEFAULT_VOICES.forEach((v) => expect(v.id).toMatch(/^[A-Za-z0-9_-]{1,64}$/));
    expect(new Set(DEFAULT_VOICES.map((v) => v.id)).size).toBe(DEFAULT_VOICES.length);
  });

  it('moves a voice saved with the old engine onto an ElevenLabs voice', () => {
    expect(voiceFor('af_bella')).toBe(DEFAULT_VOICES[0].id);
    expect(voiceFor('bf_emma')).toBe(DEFAULT_VOICES[0].id);
    expect(voiceFor('am_fenrir')).toBe(DEFAULT_VOICES[2].id);
    expect(voiceFor('bm_george')).toBe(DEFAULT_VOICES[2].id);
    // The Indian man of the old three becomes the other male voice.
    expect(voiceFor('hm_omega')).toBe(DEFAULT_VOICES[1].id);
    expect(voiceFor('hm_psi')).toBe(DEFAULT_VOICES[1].id);
  });

  it('keeps an ElevenLabs voice that was already chosen', () => {
    expect(voiceFor(DEFAULT_VOICES[3].id)).toBe(DEFAULT_VOICES[3].id);
    expect(voiceFor('aVoiceFromMyLibrary01')).toBe('aVoiceFromMyLibrary01');
    expect(voiceFor('')).toBe(DEFAULT_VOICES[0].id);
  });
});

describe('buildTimeline', () => {
  it('never lets two messages overlap and waits for the voice-over', () => {
    const { beats, duration } = buildTimeline(SAMPLE_PROJECT, () => 2);
    beats.forEach((beat, i) => {
      // The line's own length plus a breath, so the next message never talks over its tail.
      expect(beat.endAt - beat.showAt).toBeCloseTo(2.35);
      if (i) expect(beat.typeAt).toBeGreaterThan(beats[i - 1].endAt);
    });
    expect(duration).toBeGreaterThan(beats.at(-1)!.endAt);
  });

  it('shows a message that is only a picture', () => {
    const project = {
      ...SAMPLE_PROJECT,
      messages: [{ id: 'photo', personId: SAMPLE_PROJECT.people[0].id, text: '', photo: 'data:image/jpeg;base64,AAAA' }],
    };
    const { beats } = buildTimeline(project, () => undefined);
    expect(beats).toHaveLength(1);
    expect(beats[0].endAt - beats[0].showAt).toBeCloseTo(PHOTO_SECONDS.default);
  });

  it('holds a picture for the length it was given', () => {
    const photo = (photoSeconds?: number) => ({
      ...SAMPLE_PROJECT,
      messages: [{ id: 'photo', personId: SAMPLE_PROJECT.people[0].id, text: '', photo: 'data:image/png;base64,AAAA', photoSeconds }],
    });
    expect(buildTimeline(photo(6), () => undefined).beats[0].endAt - buildTimeline(photo(6), () => undefined).beats[0].showAt).toBeCloseTo(6);
    // Out of the slider's range is pulled back to it.
    const short = buildTimeline(photo(0.2), () => undefined).beats[0];
    expect(short.endAt - short.showAt).toBeCloseTo(PHOTO_SECONDS.min);
  });

  it('keeps a captioned picture up for its voice, and reads nothing but the caption', () => {
    const project = {
      ...SAMPLE_PROJECT,
      messages: [
        { id: 'photo', personId: SAMPLE_PROJECT.people[0].id, text: '', photo: 'data:image/webp;base64,AAAA', photoSeconds: 2 },
        { id: 'caption', personId: SAMPLE_PROJECT.people[1].id, text: 'look at this', photo: 'data:image/webp;base64,BBBB', photoSeconds: 1 },
      ],
    };
    const { beats } = buildTimeline(project, (m) => (m.id === 'caption' ? 2.5 : undefined));
    // A picture on its own is never spoken, so it only gets its own time on screen.
    expect(spokenText(beats[0].message.text)).toBe('');
    expect(beats[0].endAt - beats[0].showAt).toBeCloseTo(2);
    // A caption is read, and the longer of the two wins.
    expect(spokenText(beats[1].message.text)).toBe('look at this');
    expect(beats[1].endAt - beats[1].showAt).toBeCloseTo(2.85);
  });
});

describe('voice clips', () => {
  const clip = (body: string, tag = true) => {
    // An ID3v2 tag of 4 bytes, then the frames a decoder would read.
    const id3 = tag ? Uint8Array.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 4, 1, 2, 3, 4]) : new Uint8Array();
    return new Blob([id3, new TextEncoder().encode(body)], { type: 'audio/mpeg' });
  };

  it('joins a person\'s clips into one MP3 without the tags in between', async () => {
    const joined = await joinMp3([clip('AAA'), clip('BBB'), clip('CCC')]);
    expect(joined.type).toBe('audio/mpeg');
    expect(await joined.text()).toBe('AAABBBCCC');
  });

  it('leaves a clip with no tag alone', async () => {
    expect(await (await joinMp3([clip('AAA', false)])).text()).toBe('AAA');
  });
});

describe('shopify checkout', () => {
  it('builds a Shopify checkout link for a plan once the shop is set up', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://clipcraft.test', pathname: '/' } });
    vi.stubEnv('VITE_SHOPIFY_DOMAIN', 'clipcraft-test.myshopify.com');
    vi.stubEnv('VITE_SHOPIFY_BEGINNER_VARIANT', '111');
    vi.stubEnv('VITE_SHOPIFY_STANDARD_VARIANT', '222');
    vi.stubEnv('VITE_SHOPIFY_PRO_VARIANT', '333');
    vi.resetModules();
    const shop = await import('../payments/shopify');
    expect(shop.shopifyReady).toBe(true);
    expect(shop.checkoutUrl('pro')).toBe(
      'https://clipcraft-test.myshopify.com/cart/333:1?return_url=https%3A%2F%2Fclipcraft.test%2F%3Fcredits%3Dpro',
    );
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
});

describe('plans', () => {
  it('sells the three credit packs at the agreed prices', () => {
    expect(PLANS.map((plan) => [plan.price, plan.credits, plan.videos])).toEqual([
      [4, 300, 6],
      [10, 550, 11],
      [15, 1500, 30],
    ]);
    expect(VIDEO_COST).toBe(50);
    PLANS.forEach((plan) => expect(Math.floor(plan.credits / VIDEO_COST)).toBe(plan.videos));
  });
});
