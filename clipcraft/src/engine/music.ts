/**
 * Offline backing-track synthesizer.
 *
 * Everything here is plain arithmetic on a Float32Array: no Web Audio, no audio
 * files, no network. A track is a bar grid of drum hits and notes drawn from a
 * handful of small helpers, then normalised so it sits quietly under a
 * voice-over and faded at both ends so the buffer can loop without a click.
 */

export interface MusicTrack {
  id: string;
  label: string;
  bpm: number;
  mood: string;
}

export const MUSIC_TRACKS: MusicTrack[] = [
  { id: 'lofi-chill', label: 'Lo-fi chill', bpm: 78, mood: 'warm, mellow, tape-soft' },
  { id: 'trap-bounce', label: 'Trap bounce', bpm: 140, mood: 'dark, bouncy, half-time' },
  { id: 'soft-ambient', label: 'Soft ambient', bpm: 62, mood: 'calm, spacious, floating' },
  { id: 'upbeat-pop', label: 'Upbeat pop', bpm: 122, mood: 'bright, driving, happy' },
];

/** Mono samples are normalised to this RMS: loud enough to hear, quiet under a voice. */
const TARGET_RMS = 0.09;
/** …but never louder than this, so the fade and any later mix cannot clip. */
const TARGET_PEAK = 0.8;
/** Short ramp at both ends of the buffer, so the loop seam is silent. */
const FADE_SECONDS = 0.015;

const TAU = Math.PI * 2;

// A sine table keeps the oscillators cheap: rendering a minute of audio only
// does table lookups instead of millions of trig calls.
const TABLE_SIZE = 4096;
const SINE_TABLE = (() => {
  const table = new Float32Array(TABLE_SIZE + 1);
  for (let i = 0; i <= TABLE_SIZE; i++) table[i] = Math.sin((TAU * i) / TABLE_SIZE);
  return table;
})();

function sine(phase: number): number {
  const position = phase * TABLE_SIZE;
  const index = position | 0;
  const fraction = position - index;
  return SINE_TABLE[index] + (SINE_TABLE[index + 1] - SINE_TABLE[index]) * fraction;
}

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** `'A4'`, `'C#5'`, `'Eb3'` … → frequency in Hz (A4 = 440). */
function noteToFrequency(name: string): number {
  const match = /^([A-G])([#b]?)(-?\d+)$/.exec(name);
  if (!match) return 440;
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  const midi = (Number(match[3]) + 1) * 12 + SEMITONES[match[1]] + accidental;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type Wave = 'sine' | 'triangle' | 'square' | 'saw';

function waveValue(wave: Wave, phase: number): number {
  switch (wave) {
    case 'triangle':
      return 1 - 4 * Math.abs(phase - 0.5);
    case 'square':
      return phase < 0.5 ? 1 : -1;
    case 'saw':
      return 2 * phase - 1;
    default:
      return sine(phase);
  }
}

interface Envelope {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

/** Attack / decay / sustain / release curve, read at `time` within `length` seconds. */
function adsr(time: number, length: number, env: Envelope): number {
  const { attack, decay, sustain, release } = env;
  if (time < 0 || time > length) return 0;
  if (attack > 0 && time < attack) return time / attack;
  if (decay > 0 && time < attack + decay) return 1 - (1 - sustain) * ((time - attack) / decay);
  const held = Math.max(attack + decay, length - release);
  if (time < held) return sustain;
  if (release <= 0) return 0;
  return sustain * Math.max(0, 1 - (time - held) / release);
}

/** Percussive curve: a couple of milliseconds of rise, then a squared fall to zero. */
function hitEnvelope(time: number, length: number, attack = 0.002): number {
  if (time < 0 || time > length) return 0;
  const rise = attack > 0 ? Math.min(1, time / attack) : 1;
  const fall = 1 - time / length;
  return rise * fall * fall;
}

interface ToneOptions {
  wave?: Wave;
  gain?: number;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  /** Frequency to glide to by the end of the note (808 slides, pitch drops). */
  glide?: number;
}

/** Adds one enveloped note to the buffer, mixed on top of whatever is there. */
function addTone(
  out: Float32Array,
  atSample: number,
  frequency: number,
  seconds: number,
  rate: number,
  options: ToneOptions = {},
) {
  const { wave = 'sine', gain = 0.2, attack = 0.01, decay = 0.1, sustain = 0.6, release = 0.08, glide } = options;
  if (seconds <= 0 || gain === 0) return;
  const env: Envelope = { attack, decay, sustain, release };
  const count = Math.max(1, Math.round(seconds * rate));
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const index = atSample + i;
    if (index >= out.length) break;
    const frequencyNow = glide === undefined ? frequency : frequency + (glide - frequency) * (i / count);
    phase += frequencyNow / rate;
    phase -= Math.floor(phase);
    if (index < 0) continue;
    out[index] += waveValue(wave, phase) * gain * adsr(i / rate, seconds, env);
  }
}

/** Small, fast, deterministic noise source (xorshift32). */
function noiseSource(seed: number): () => number {
  let state = seed >>> 0 || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return (state / 0xffffffff) * 2 - 1;
  };
}

interface NoiseOptions {
  gain?: number;
  attack?: number;
  /** 0 = dark, rumbling, 1 = bright, hissy. */
  color?: number;
  seed?: number;
}

/** Adds an enveloped noise burst, filtered by a one-pole so it can be dark or bright. */
function addNoise(
  out: Float32Array,
  atSample: number,
  seconds: number,
  rate: number,
  options: NoiseOptions = {},
) {
  const { gain = 0.2, attack = 0.001, color = 0.5, seed = 1 } = options;
  if (seconds <= 0 || gain === 0) return;
  const count = Math.max(1, Math.round(seconds * rate));
  const random = noiseSource(seed);
  const smoothing = 0.08 + (1 - color) * 0.7;
  let low = 0;
  for (let i = 0; i < count; i++) {
    const index = atSample + i;
    if (index >= out.length) break;
    const white = random();
    low += (white - low) * smoothing;
    const bright = white - low;
    const value = bright * color + low * (1 - color);
    if (index < 0) continue;
    out[index] += value * gain * hitEnvelope(i / rate, seconds, attack);
  }
}

interface DrumOptions {
  gain?: number;
  length?: number;
  seed?: number;
}

/** Kick: a sine whose pitch drops fast, which is what makes the thump read as a kick. */
function addKick(
  out: Float32Array,
  atSample: number,
  rate: number,
  options: DrumOptions & { from?: number; to?: number } = {},
) {
  const { gain = 0.6, length = 0.26, from = 130, to = 46 } = options;
  const count = Math.max(1, Math.round(length * rate));
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const index = atSample + i;
    if (index >= out.length) break;
    const time = i / rate;
    phase += (to + (from - to) * Math.exp(-time * 26)) / rate;
    phase -= Math.floor(phase);
    if (index < 0) continue;
    out[index] += sine(phase) * gain * hitEnvelope(time, length, 0.001);
  }
}

/** Snare: bright noise over a short body tone. */
function addSnare(out: Float32Array, atSample: number, rate: number, options: DrumOptions = {}) {
  const { gain = 0.22, length = 0.18, seed = 7 } = options;
  addNoise(out, atSample, length, rate, { gain, color: 0.6, seed });
  addTone(out, atSample, 190, length * 0.6, rate, {
    wave: 'triangle',
    gain: gain * 0.35,
    attack: 0.001,
    decay: 0.06,
    sustain: 0.04,
    release: 0.05,
  });
}

/** Clap: three tight noise bursts and a short tail, like hands not quite together. */
function addClap(out: Float32Array, atSample: number, rate: number, options: DrumOptions = {}) {
  const { gain = 0.24, seed = 11 } = options;
  for (let burst = 0; burst < 3; burst++) {
    addNoise(out, atSample + Math.round(burst * 0.011 * rate), 0.02, rate, {
      gain: gain * 0.75,
      color: 0.85,
      seed: seed + burst,
    });
  }
  addNoise(out, atSample + Math.round(0.033 * rate), 0.09, rate, { gain: gain * 0.5, color: 0.8, seed: seed + 5 });
}

/** Hat: a very short, very bright noise tick. */
function addHat(out: Float32Array, atSample: number, rate: number, options: DrumOptions = {}) {
  const { gain = 0.07, length = 0.04, seed = 3 } = options;
  addNoise(out, atSample, length, rate, { gain, color: 1, seed });
}

type Pattern = (out: Float32Array, rate: number, bpm: number) => void;

interface Grid {
  /** Sample index of `beats` after the start of `barIndex`. */
  at: (barIndex: number, beats?: number) => number;
  /** How many bars to walk to cover a buffer of `length` samples (plus one of tail). */
  bars: (length: number) => number;
  /** Length of one beat in seconds. */
  beat: number;
}

/** A four-beat bar grid in samples, so every pattern lands exactly on the bar. */
function grid(bpm: number, rate: number): Grid {
  const bar = (240 / bpm) * rate;
  const beat = 60 / bpm;
  return {
    at: (barIndex, beats = 0) => Math.round(barIndex * bar + (beats * bar) / 4),
    bars: (length) => Math.ceil(length / bar) + 1,
    beat,
  };
}

const LOFI_BARS: { bass: string; chord: string[] }[] = [
  { bass: 'F2', chord: ['F3', 'A3', 'C4', 'E4'] },
  { bass: 'A2', chord: ['A3', 'C4', 'E4', 'G4'] },
  { bass: 'D2', chord: ['D3', 'F3', 'A3', 'C4'] },
  { bass: 'G2', chord: ['G3', 'B3', 'D4', 'F4'] },
];

const lofiChill: Pattern = (out, rate, bpm) => {
  const { at, bars, beat } = grid(bpm, rate);
  for (let bar = 0, count = bars(out.length); bar < count; bar++) {
    const { bass, chord } = LOFI_BARS[bar % LOFI_BARS.length];
    // Held seventh-chord pad, soft attack so it never pokes through a voice.
    for (const name of chord) {
      addTone(out, at(bar), noteToFrequency(name), beat * 3.9, rate, {
        gain: 0.05,
        attack: 0.12,
        decay: 0.4,
        sustain: 0.8,
        release: 0.45,
      });
    }
    // Lazy electric-piano answers on the top of the chord, a little behind the beat.
    for (let i = 0; i < 3; i++) {
      const offset = [0.6, 1.85, 2.85][i];
      addTone(out, at(bar, offset), noteToFrequency(chord[3 - (i % 2)]), beat * 0.8, rate, {
        wave: 'triangle',
        gain: 0.045,
        attack: 0.005,
        decay: 0.25,
        sustain: 0.15,
        release: 0.2,
      });
    }
    // Round sine bass on the root.
    addTone(out, at(bar), noteToFrequency(bass), beat * 1.4, rate, {
      gain: 0.24,
      attack: 0.012,
      decay: 0.3,
      sustain: 0.7,
      release: 0.09,
    });
    addTone(out, at(bar, 2.5), noteToFrequency(bass), beat * 1.2, rate, {
      gain: 0.2,
      attack: 0.012,
      decay: 0.3,
      sustain: 0.7,
      release: 0.12,
    });
    // Boom-bap kit: kick on one and the and-of-three, snare on two and four.
    addKick(out, at(bar), rate, { gain: 0.55, from: 110, to: 44 });
    addKick(out, at(bar, 2.5), rate, { gain: 0.42, length: 0.22, from: 100, to: 44 });
    addSnare(out, at(bar, 1), rate, { gain: 0.17, seed: 21 });
    addSnare(out, at(bar, 3), rate, { gain: 0.19, seed: 22 });
    // Swung eighths on the hats, the swing is what makes it lazy.
    for (let eighth = 0; eighth < 8; eighth++) {
      const swing = eighth % 2 ? 0.09 : 0;
      addHat(out, at(bar, eighth * 0.5 + swing), rate, {
        gain: eighth % 2 ? 0.05 : 0.07,
        length: 0.045,
        seed: 30 + eighth,
      });
    }
  }
};

const TRAP_BARS: { bass: string; chord: string[] }[] = [
  { bass: 'C1', chord: ['C4', 'Eb4', 'G4'] },
  { bass: 'C1', chord: ['C4', 'Eb4', 'G4'] },
  { bass: 'Ab0', chord: ['Ab3', 'C4', 'Eb4'] },
  { bass: 'G0', chord: ['G3', 'Bb3', 'D4'] },
];

const trapBounce: Pattern = (out, rate, bpm) => {
  const { at, bars, beat } = grid(bpm, rate);
  for (let bar = 0, count = bars(out.length); bar < count; bar++) {
    const { bass, chord } = TRAP_BARS[bar % TRAP_BARS.length];
    const root = noteToFrequency(bass);
    // 808: long sub notes, the first one slides down into the next hit.
    addTone(out, at(bar), root, beat * 1.6, rate, {
      gain: 0.34,
      attack: 0.006,
      decay: 0.25,
      sustain: 0.85,
      release: 0.2,
      glide: root * 0.94,
    });
    addTone(out, at(bar, 2.5), root, beat * 1.2, rate, {
      gain: 0.28,
      attack: 0.006,
      decay: 0.2,
      sustain: 0.8,
      release: 0.25,
    });
    // Punchy kick on a trap grid: one, the and-of-two, the and-of-three.
    addKick(out, at(bar), rate, { gain: 0.7, length: 0.2, from: 160, to: 50 });
    addKick(out, at(bar, 1.5), rate, { gain: 0.55, length: 0.17, from: 150, to: 50 });
    addKick(out, at(bar, 2.5), rate, { gain: 0.62, length: 0.19, from: 155, to: 50 });
    // Half-time clap on the third beat.
    addClap(out, at(bar, 2), rate, { gain: 0.24, seed: 41 });
    // Straight 16th hats with a 32nd roll closing the bar.
    for (let step = 0; step < 16; step++) {
      const accent = step % 4 === 0;
      addHat(out, at(bar, step * 0.25), rate, {
        gain: accent ? 0.075 : 0.045,
        length: accent ? 0.05 : 0.03,
        seed: 50 + step,
      });
      if (step >= 14) {
        addHat(out, at(bar, step * 0.25 + 0.125), rate, { gain: 0.035, length: 0.028, seed: 90 + step });
      }
    }
    // Dark bell answer, an octave up, on the clap.
    chord.forEach((name, i) => {
      addTone(out, at(bar, 2), noteToFrequency(name) * 2, beat * 0.9, rate, {
        wave: 'triangle',
        gain: 0.035 - i * 0.007,
        attack: 0.003,
        decay: 0.22,
        sustain: 0.05,
        release: 0.25,
      });
    });
  }
};

const AMBIENT_BARS: { bass: string; chord: string[] }[] = [
  { bass: 'C2', chord: ['C3', 'G3', 'B3', 'D4', 'E4'] },
  { bass: 'A1', chord: ['A2', 'E3', 'G3', 'B3', 'C4'] },
  { bass: 'F1', chord: ['F2', 'C3', 'E3', 'A3'] },
  { bass: 'G1', chord: ['G2', 'D3', 'G3', 'B3'] },
];

const AMBIENT_BELLS = ['C6', 'E6', 'G6', 'B6', 'D6'];

const softAmbient: Pattern = (out, rate, bpm) => {
  const { at, bars, beat } = grid(bpm, rate);
  for (let bar = 0, count = bars(out.length); bar < count; bar++) {
    const { bass, chord } = AMBIENT_BARS[bar % AMBIENT_BARS.length];
    // Long, slow pads that overlap into the next bar.
    for (const name of chord) {
      addTone(out, at(bar), noteToFrequency(name), beat * 4.1, rate, {
        gain: 0.05,
        attack: 0.9,
        decay: 0.8,
        sustain: 0.85,
        release: 1.1,
      });
    }
    // One drifting bell per bar, high above the pad.
    addTone(out, at(bar, 1.5), noteToFrequency(AMBIENT_BELLS[(bar * 2 + 1) % AMBIENT_BELLS.length]), 1.6, rate, {
      gain: 0.045,
      attack: 0.01,
      decay: 1.2,
      sustain: 0,
      release: 0.4,
    });
    // Sub bass, barely moving.
    addTone(out, at(bar), noteToFrequency(bass), beat * 3.9, rate, {
      gain: 0.14,
      attack: 0.3,
      decay: 0.6,
      sustain: 0.8,
      release: 0.8,
    });
    // A heartbeat of a kit: soft thump on one, brushed snare on three, airy hats.
    addKick(out, at(bar), rate, { gain: 0.2, length: 0.45, from: 70, to: 38 });
    addNoise(out, at(bar, 2), 0.3, rate, { gain: 0.06, color: 0.25, seed: 61 });
    for (const offset of [0.5, 1.5, 2.5, 3.5]) {
      addHat(out, at(bar, offset), rate, { gain: 0.03, length: 0.12, seed: 70 + offset * 4 });
    }
  }
};

const POP_BARS: { bass: string; chord: string[] }[] = [
  { bass: 'C2', chord: ['C4', 'E4', 'G4'] },
  { bass: 'G2', chord: ['B3', 'D4', 'G4'] },
  { bass: 'A2', chord: ['A3', 'C4', 'E4'] },
  { bass: 'F2', chord: ['A3', 'C4', 'F4'] },
];

const upbeatPop: Pattern = (out, rate, bpm) => {
  const { at, bars, beat } = grid(bpm, rate);
  for (let bar = 0, count = bars(out.length); bar < count; bar++) {
    const { bass, chord } = POP_BARS[bar % POP_BARS.length];
    const root = noteToFrequency(bass);
    // Four on the floor.
    for (let quarter = 0; quarter < 4; quarter++) {
      addKick(out, at(bar, quarter), rate, { gain: 0.58, length: 0.2, from: 140, to: 48 });
    }
    addClap(out, at(bar, 1), rate, { gain: 0.22, seed: 81 });
    addClap(out, at(bar, 3), rate, { gain: 0.22, seed: 82 });
    for (let eighth = 0; eighth < 8; eighth++) {
      addHat(out, at(bar, eighth * 0.5), rate, {
        gain: eighth % 2 ? 0.045 : 0.075,
        length: eighth % 2 ? 0.03 : 0.05,
        seed: 100 + eighth,
      });
    }
    addHat(out, at(bar, 2.75), rate, { gain: 0.04, length: 0.03, seed: 120 });
    // Eighth-note bass that jumps an octave on the last one of each group.
    for (let eighth = 0; eighth < 8; eighth++) {
      addTone(out, at(bar, eighth * 0.5), eighth % 4 === 3 ? root * 2 : root, beat * 0.42, rate, {
        wave: 'triangle',
        gain: 0.2,
        attack: 0.004,
        decay: 0.12,
        sustain: 0.5,
        release: 0.06,
      });
    }
    // Chord stabs on the off-beats.
    for (const offset of [0.5, 1.5, 2.5, 3.5]) {
      for (const name of chord) {
        addTone(out, at(bar, offset), noteToFrequency(name), beat * 0.35, rate, {
          wave: 'triangle',
          gain: 0.05,
          attack: 0.004,
          decay: 0.1,
          sustain: 0.2,
          release: 0.08,
        });
      }
    }
    // Sparkly arpeggio an octave above the stabs.
    chord.forEach((name, i) => {
      addTone(out, at(bar, 0.25 + i), noteToFrequency(name) * 2, beat * 0.3, rate, {
        gain: 0.03,
        attack: 0.003,
        decay: 0.1,
        sustain: 0.1,
        release: 0.1,
      });
    });
  }
};

const PATTERNS: Record<string, Pattern> = {
  'lofi-chill': lofiChill,
  'trap-bounce': trapBounce,
  'soft-ambient': softAmbient,
  'upbeat-pop': upbeatPop,
};

function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const value = Math.abs(samples[i]);
    if (value > peak) peak = value;
  }
  return peak;
}

function rmsOf(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

/** Brings the mix to a known loudness without letting any transient near clipping. */
function normalize(samples: Float32Array) {
  const peak = peakOf(samples);
  const rms = rmsOf(samples);
  if (peak <= 0 || rms <= 0) return;
  const gain = Math.min(TARGET_PEAK / peak, TARGET_RMS / rms);
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
}

/** Raised-cosine ramps at both ends, so the loop seam is silent instead of a click. */
function fadeEdges(samples: Float32Array, rate: number) {
  const fade = Math.min(Math.round(FADE_SECONDS * rate), Math.floor(samples.length / 4));
  for (let i = 0; i < fade; i++) {
    const gain = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    samples[i] *= gain;
    samples[samples.length - 1 - i] *= gain;
  }
}

/**
 * Renders track `id` as mono float samples of exactly `Math.round(seconds * sampleRate)`
 * length. Unknown ids fall back to the first track; a non-positive length renders nothing.
 */
export function renderMusic(id: string, seconds: number, sampleRate: number): Float32Array<ArrayBuffer> {
  const length = Math.round(seconds * sampleRate);
  if (!Number.isFinite(length) || length <= 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return new Float32Array(0);
  }
  const track = MUSIC_TRACKS.find((candidate) => candidate.id === id) ?? MUSIC_TRACKS[0];
  const pattern = PATTERNS[track.id] ?? lofiChill;
  const samples = new Float32Array(length);
  pattern(samples, sampleRate, track.bpm);
  normalize(samples);
  fadeEdges(samples, sampleRate);
  return samples;
}
