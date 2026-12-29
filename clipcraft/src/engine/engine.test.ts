import { describe, expect, it, vi } from 'vitest';
import { PLANS, VIDEO_COST } from '../payments/plans';
import { SAMPLE_PROJECT, SAMPLE_SCRIPT } from './sample';
import { parseScript, toScript } from './script';
import { delivery, spokenText } from './speech';
import { buildTimeline } from './timeline';
import { joinParts, pauseAfter, wavBlob } from './voiceAssembly';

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
    expect(parsed.people[0].voice).toBe('af_heart');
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

  it('changes delivery with the message', () => {
    expect(delivery('GET DOWN').speed).toBeGreaterThan(delivery('get down').speed);
    expect(delivery('fine...').speed).toBeLessThan(delivery('fine').speed);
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
    expect(beats[0].endAt - beats[0].showAt).toBeCloseTo(1.8);
  });
});

describe('voices', () => {
  const rate = 24000;
  const tone = (seconds: number, level = 0.5) => {
    const samples = new Float32Array(Math.round(seconds * rate));
    samples.fill(level);
    return samples;
  };

  it('puts a pause between sentences and keeps silence at both ends', () => {
    const joined = joinParts(
      [
        { samples: tone(1), text: 'First bit.' },
        { samples: tone(1), text: 'Second bit' },
      ],
      rate,
    );
    // 0.08 head + 1 + 0.3 pause + 1 + 0.3 tail
    expect(joined.length).toBeCloseTo(2.68 * rate, -1);
    expect(joined[0]).toBe(0);
    expect(joined[joined.length - 1]).toBe(0);
    expect(joined[Math.round(1.5 * rate)]).toBeCloseTo(0.92, 4);
  });

  it('pauses longer after a full stop than after a comma', () => {
    expect(pauseAfter('done.')).toBeGreaterThan(pauseAfter('done,'));
    expect(pauseAfter('and then')).toBeGreaterThan(0);
  });

  it('writes a normal WAV file', async () => {
    const blob = wavBlob(tone(0.5), rate);
    expect(blob.type).toBe('audio/wav');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE');
    expect(bytes.length).toBe(44 + Math.round(0.5 * rate) * 2);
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
