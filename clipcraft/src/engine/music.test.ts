import { describe, expect, it } from 'vitest';
import { MUSIC_TRACKS, renderMusic } from './music';

const RATE = 48000;
const SECONDS = 2;

const peakOf = (samples: Float32Array) => {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  return peak;
};

const rmsOf = (samples: Float32Array) => {
  let sum = 0;
  for (const value of samples) sum += value * value;
  return Math.sqrt(sum / samples.length);
};

describe('music', () => {
  it('offers the four tracks the studio shows', () => {
    expect(MUSIC_TRACKS.map((track) => track.label)).toEqual([
      'Lo-fi chill',
      'Trap bounce',
      'Soft ambient',
      'Upbeat pop',
    ]);
    expect(new Set(MUSIC_TRACKS.map((track) => track.id)).size).toBe(4);
    MUSIC_TRACKS.forEach((track) => {
      expect(track.id).not.toBe('');
      expect(track.mood).not.toBe('');
      expect(track.bpm).toBeGreaterThan(0);
    });
    // Each track has its own tempo, so no two of them share a grid.
    expect(new Set(MUSIC_TRACKS.map((track) => track.bpm)).size).toBe(4);
  });

  it('renders exactly the requested length at 48 kHz', () => {
    for (const track of MUSIC_TRACKS) {
      const samples = renderMusic(track.id, SECONDS, RATE);
      expect(samples.length, track.label).toBe(SECONDS * RATE);
      expect(samples, track.label).toBeInstanceOf(Float32Array);
    }
  });

  it('is audible but quiet enough to sit under a voice', () => {
    for (const track of MUSIC_TRACKS) {
      const samples = renderMusic(track.id, SECONDS, RATE);
      const peak = peakOf(samples);
      const rms = rmsOf(samples);
      expect(rms, track.label).toBeGreaterThan(0.01);
      expect(rms, track.label).toBeGreaterThan(0.05);
      expect(rms, track.label).toBeLessThan(0.12);
      expect(peak, track.label).toBeLessThanOrEqual(0.9);
      expect(peak, track.label).toBeGreaterThan(0.1);
    }
  });

  it('renders the same samples every time', () => {
    for (const track of MUSIC_TRACKS) {
      const first = renderMusic(track.id, SECONDS, RATE);
      const second = renderMusic(track.id, SECONDS, RATE);
      expect(Array.from(second), track.label).toEqual(Array.from(first));
    }
  });

  it('loops without a click at the seam', () => {
    for (const track of MUSIC_TRACKS) {
      const samples = renderMusic(track.id, SECONDS, RATE);
      const last = samples.length - 1;
      // Both ends are faded to silence, so the join back to the start is quiet.
      expect(Math.abs(samples[0]), track.label).toBeLessThanOrEqual(0.01);
      expect(Math.abs(samples[last]), track.label).toBeLessThanOrEqual(0.01);
      // The jump between the end of the loop and its start, and the first and
      // last steps inside the 20 ms windows either side of the seam.
      const seam = Math.max(
        Math.abs(samples[0] - samples[last]),
        Math.abs(samples[1] - samples[last]),
        Math.abs(samples[0] - samples[last - 1]),
      );
      expect(seam, track.label).toBeLessThanOrEqual(0.1);
      // Nothing louder than the fade is left in the outermost millisecond.
      const head = Math.round(0.001 * RATE);
      for (let i = 0; i < head; i++) {
        expect(Math.abs(samples[i]), track.label).toBeLessThanOrEqual(0.02);
        expect(Math.abs(samples[last - i]), track.label).toBeLessThanOrEqual(0.02);
      }
    }
  });

  it('falls back to the first track for an unknown id', () => {
    const fallback = renderMusic('not-a-track', SECONDS, RATE);
    const first = renderMusic(MUSIC_TRACKS[0].id, SECONDS, RATE);
    expect(fallback.length).toBe(first.length);
    expect(Array.from(fallback)).toEqual(Array.from(first));
  });

  it('renders nothing for a zero or negative length', () => {
    expect(renderMusic(MUSIC_TRACKS[0].id, 0, RATE).length).toBe(0);
    expect(renderMusic(MUSIC_TRACKS[0].id, -1, RATE).length).toBe(0);
  });

  it('gives every track its own sound', () => {
    const rendered = MUSIC_TRACKS.map((track) => renderMusic(track.id, SECONDS, RATE));
    for (let a = 0; a < rendered.length; a++) {
      for (let b = a + 1; b < rendered.length; b++) {
        const shared = rendered[a].every((value, i) => value === rendered[b][i]);
        expect(shared, `${MUSIC_TRACKS[a].label} vs ${MUSIC_TRACKS[b].label}`).toBe(false);
      }
    }
  });

  it('keeps a full minute of audio under the peak ceiling', () => {
    for (const track of MUSIC_TRACKS) {
      const samples = renderMusic(track.id, 60, RATE);
      expect(samples.length, track.label).toBe(60 * RATE);
      expect(peakOf(samples), track.label).toBeLessThanOrEqual(0.9);
      expect(rmsOf(samples), track.label).toBeGreaterThan(0.01);
    }
  });
});
