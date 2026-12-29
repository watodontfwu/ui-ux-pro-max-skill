import { describe, expect, it } from 'vitest';
import { SAMPLE_PROJECT, SAMPLE_SCRIPT } from './sample';
import { parseScript, toScript } from './script';
import { delivery, spokenText } from './speech';
import { buildTimeline } from './timeline';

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
      expect(beat.endAt - beat.showAt).toBeCloseTo(2);
      if (i) expect(beat.typeAt).toBeGreaterThan(beats[i - 1].endAt);
    });
    expect(duration).toBeGreaterThan(beats.at(-1)!.endAt);
  });
});
