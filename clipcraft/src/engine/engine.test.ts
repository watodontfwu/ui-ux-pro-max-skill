import { describe, expect, it, vi } from 'vitest';
import { PLANS, VIDEO_COST } from '../payments/plans';
import { SAMPLE_PROJECT, SAMPLE_SCRIPT } from './sample';
import { parseScript, toScript } from './script';
import { PACE, VOICES, delivery, spokenText, voiceFor } from './speech';
import { buildTimeline } from './timeline';
import { joinParts, pauseAfter, phrases, wavBlob } from './voiceAssembly';
import { hasBrowserVoices, systemVoice } from './webVoice';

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
    expect(parsed.people[0].voice).toBe('af_bella');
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

  it('offers three voices: a woman, a man and an Indian man', () => {
    expect(VOICES.map((v) => v.id)).toEqual(['af_bella', 'am_fenrir', 'hm_omega']);
    expect(VOICES[0].label).toMatch(/woman/i);
    expect(VOICES[1].label).toMatch(/man/i);
    expect(VOICES[2].label).toMatch(/indian/i);
  });

  it('moves a voice saved before there were three onto one of them', () => {
    expect(voiceFor('af_heart')).toBe('af_bella');
    expect(voiceFor('bf_emma')).toBe('af_bella');
    expect(voiceFor('am_michael')).toBe('am_fenrir');
    expect(voiceFor('bm_george')).toBe('am_fenrir');
    expect(voiceFor('hm_psi')).toBe('hm_omega');
    expect(voiceFor('hm_omega')).toBe('hm_omega');
  });

  it('pushes an exclamation or a question instead of reading it flat', () => {
    const flat = delivery('that was close');
    const shout = delivery('that was close!');
    const question = delivery('was that close?');
    expect(shout.gain).toBeGreaterThan(flat.gain);
    expect(shout.pitch).toBeGreaterThan(flat.pitch);
    expect(shout.speed).toBeGreaterThan(flat.speed);
    expect(question.gain).toBeGreaterThan(flat.gain);
    expect(question.pitch).toBeGreaterThan(flat.pitch);
  });

  it('reads every line at a conversational pace', () => {
    expect(PACE).toBeLessThan(1);
    expect(delivery('hey did you see this').speed).toBeCloseTo(PACE);
    // A question lifts at the end, so it is asked a touch slower than a statement.
    expect(delivery('you coming?').speed).toBeLessThan(PACE);
    expect(delivery('you coming?').speed).toBeGreaterThan(delivery('fine...').speed);
  });
});

describe('device voices', () => {
  const voice = (name: string, lang: string) => ({ name, lang, default: false, localService: true, voiceURI: name });

  it('finds a woman, a man and an Indian man among the device voices', () => {
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [voice('Google US English', 'en-US'), voice('Daniel', 'en-GB'), voice('Rishi', 'en-IN')],
    });
    expect(hasBrowserVoices()).toBe(true);
    expect(systemVoice('af_bella')?.name).toBe('Google US English');
    expect(systemVoice('am_fenrir')?.name).toBe('Daniel');
    expect(systemVoice('hm_omega')?.name).toBe('Rishi');
    vi.unstubAllGlobals();
  });

  it('has nothing to offer on a browser with no voices installed', () => {
    vi.stubGlobal('speechSynthesis', { getVoices: () => [] });
    expect(hasBrowserVoices()).toBe(false);
    expect(systemVoice('af_bella')).toBeUndefined();
    vi.unstubAllGlobals();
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
    expect(pauseAfter('done,')).toBeGreaterThan(pauseAfter('and then'));
    expect(pauseAfter('you coming?')).toBeGreaterThan(pauseAfter('done.'));
  });

  it('hands a whole message to the model so it is read as a sentence', () => {
    expect(phrases('so i was on the roof, and the guy just jumped, i could not believe it')).toEqual([
      'so i was on the roof, and the guy just jumped, i could not believe it',
    ]);
    expect(phrases('hey there. what is up?')).toEqual(['hey there. what is up?']);
    expect(phrases('   ')).toEqual([]);
  });

  it('cuts a phrase the model cannot read in one go at a word boundary', () => {
    const long = Array.from({ length: 90 }, () => 'roof').join(' ');
    const cut = phrases(long);
    expect(cut.length).toBeGreaterThan(1);
    cut.forEach((part) => expect(part.length).toBeLessThanOrEqual(220));
    expect(cut.join(' ')).toBe(long);
  });

  it('fades each phrase in so the joins do not click', () => {
    const joined = joinParts(
      [
        { samples: tone(0.5), text: 'hi' },
        { samples: tone(0.5), text: 'there' },
      ],
      rate,
    );
    const second = Math.round((0.08 + 0.5 + pauseAfter('hi')) * rate);
    expect(joined[second]).toBe(0);
    expect(joined[second + Math.round(0.02 * rate)]).toBeCloseTo(0.92, 4);
  });

  it('makes an emphasised phrase stand out from the one before it', () => {
    const joined = joinParts(
      [
        { samples: tone(0.5), text: 'and then' },
        { samples: tone(0.5), text: 'he jumped!', gain: 1.3, pitch: 1.05 },
      ],
      rate,
    );
    const plain = joined[Math.round(0.3 * rate)];
    const excited = joined[Math.round((0.08 + 0.5 + pauseAfter('and then') + 0.2) * rate)];
    expect(plain).toBeGreaterThan(0);
    expect(excited).toBeGreaterThan(plain + 0.1);
  });

  it('trims the silence the model leaves around a phrase so phrases do not drag apart', () => {
    const quiet = new Float32Array(rate);
    quiet.set(tone(0.5), Math.round(0.25 * rate));
    const joined = joinParts([{ samples: quiet, text: 'hi' }], rate);
    // 0.08 head + 0.5 of sound + 0.03 kept at each end + 0.3 tail
    expect(joined.length).toBeCloseTo(0.94 * rate, -1);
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
