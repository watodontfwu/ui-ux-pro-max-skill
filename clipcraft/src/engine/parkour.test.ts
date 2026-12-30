import { describe, expect, it, vi } from 'vitest';
import { PARKOUR_VARIANTS, drawParkour } from './parkour';

type Call = [name: string, ...args: unknown[]];

interface Recorder {
  ctx: CanvasRenderingContext2D;
  /** Every context method call, in the order it was issued. */
  calls: Call[];
  /** Every value written to fillStyle or strokeStyle. */
  styles: string[];
}

/**
 * A fake 2D context: plain style fields and vi.fn() methods. The proxy only records style writes,
 * so a test can prove the scene never paints with an empty or NaN colour.
 */
function recorder(): Recorder {
  const calls: Call[] = [];
  const styles: string[] = [];
  const track =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
    };
  const canvas = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    fillRect: vi.fn(track('fillRect')),
    beginPath: vi.fn(track('beginPath')),
    arc: vi.fn(track('arc')),
    fill: vi.fn(track('fill')),
    save: vi.fn(track('save')),
    restore: vi.fn(track('restore')),
    translate: vi.fn(track('translate')),
  };
  const ctx = new Proxy(canvas, {
    set(target, key, value) {
      if (key === 'fillStyle' || key === 'strokeStyle') styles.push(String(value));
      return Reflect.set(target, key, value);
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, styles };
}

const drawn = (calls: Call[]) => calls.filter(([name]) => name === 'fillRect' || name === 'fill' || name === 'arc');

describe('PARKOUR_VARIANTS', () => {
  it('offers five looks with unique ids and the agreed labels', () => {
    expect(PARKOUR_VARIANTS).toHaveLength(5);
    expect(new Set(PARKOUR_VARIANTS.map((variant) => variant.id)).size).toBe(5);
    expect(PARKOUR_VARIANTS.map((variant) => variant.label)).toEqual([
      'Sunset plains',
      'Frozen peaks',
      'Jungle ruins',
      'Neon city',
      'Night desert',
    ]);
    for (const variant of PARKOUR_VARIANTS) {
      expect(variant.id).toMatch(/^[a-z-]+$/);
      expect(variant.speed).toBeGreaterThan(0);
      for (const color of [...variant.sky, variant.block, variant.blockTop, variant.accent]) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});

describe('drawParkour', () => {
  it('draws a busy frame for every variant', () => {
    for (const variant of PARKOUR_VARIANTS) {
      const { ctx, calls } = recorder();
      drawParkour(ctx, variant.id, 1.3, 1080, 1920);
      expect(drawn(calls).length).toBeGreaterThanOrEqual(60);
    }
  });

  it('issues the identical sequence for the same time', () => {
    for (const variant of PARKOUR_VARIANTS) {
      const first = recorder();
      const second = recorder();
      drawParkour(first.ctx, variant.id, 2.7, 1080, 1920);
      drawParkour(second.ctx, variant.id, 2.7, 1080, 1920);
      expect(second.calls).toEqual(first.calls);
      expect(first.calls.length).toBeGreaterThan(60);
    }
  });

  it('loops without a seam: t = 0 and t = 8 match', () => {
    for (const variant of PARKOUR_VARIANTS) {
      const start = recorder();
      const end = recorder();
      drawParkour(start.ctx, variant.id, 0, 1080, 1920);
      drawParkour(end.ctx, variant.id, 8, 1080, 1920);
      expect(end.calls).toEqual(start.calls);
    }
  });

  it('paints with real colours only', () => {
    for (const variant of PARKOUR_VARIANTS) {
      const { ctx, styles } = recorder();
      drawParkour(ctx, variant.id, 3.4, 1080, 1920);
      expect(styles.length).toBeGreaterThan(0);
      for (const style of styles) {
        expect(typeof style).toBe('string');
        expect(style.length).toBeGreaterThan(0);
        expect(['', 'NaN', 'undefined']).not.toContain(style);
      }
    }
  });

  it('never hands the context a NaN, an undefined or an empty string', () => {
    for (const variant of PARKOUR_VARIANTS) {
      const { ctx, calls } = recorder();
      drawParkour(ctx, variant.id, 0.45, 1080, 1920);
      for (const [name, ...args] of calls) {
        expect(name.length).toBeGreaterThan(0);
        for (const arg of args) {
          if (typeof arg === 'number') expect(Number.isFinite(arg)).toBe(true);
          else {
            expect(typeof arg).toBe('string');
            expect(['', 'NaN', 'undefined']).not.toContain(arg);
          }
        }
      }
    }
  });

  it('scales to a 4K portrait export and to a landscape frame', () => {
    for (const variant of PARKOUR_VARIANTS) {
      const large = recorder();
      const wide = recorder();
      expect(() => drawParkour(large.ctx, variant.id, 5.5, 2160, 3840)).not.toThrow();
      expect(() => drawParkour(wide.ctx, variant.id, 5.5, 1920, 1080)).not.toThrow();
      expect(drawn(large.calls).length).toBeGreaterThanOrEqual(60);
      expect(drawn(wide.calls).length).toBeGreaterThanOrEqual(60);
    }
  });

  it('keeps drawing for an id it does not know', () => {
    const { ctx, calls } = recorder();
    expect(() => drawParkour(ctx, 'not-a-variant', 1, 1080, 1920)).not.toThrow();
    expect(drawn(calls).length).toBeGreaterThanOrEqual(60);
  });
});
