import { Backdrop, chatFontsReady } from './backdrop';
import { drawFrame } from './drawChat';
import { buildTimeline } from './timeline';
import { FORMATS, type Project } from './types';

/** A silent, looping video drawn into a canvas, for the home page. */
export class Reel {
  readonly canvas = document.createElement('canvas');
  private backdrop: Backdrop;
  private project: Project;
  private timeline;

  constructor(project: Project, width: number, private onReady: () => void = () => {}) {
    const size = FORMATS[project.format];
    this.canvas.width = width;
    this.canvas.height = Math.round((width * size.height) / size.width);
    this.project = project;
    this.timeline = buildTimeline(project, () => undefined);
    this.backdrop = new Backdrop(() => this.onReady());
    this.backdrop.load(project.clipId);
    void chatFontsReady.then(() => this.onReady());
  }

  set(project: Project) {
    this.project = project;
    this.timeline = buildTimeline(project, () => undefined);
    this.backdrop.load(project.clipId);
  }

  play() {
    this.backdrop.play();
  }

  pause() {
    this.backdrop.pause();
  }

  draw(seconds: number) {
    const ctx = this.canvas.getContext('2d', { alpha: false })!;
    const { width, height } = FORMATS[this.project.format];
    const scale = this.canvas.width / width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawFrame(ctx, this.backdrop.frame, this.project, this.timeline, seconds % this.timeline.duration, width, height);
  }

  /** A moment with several messages on screen, for people who prefer no motion. */
  get stillAt() {
    return this.timeline.beats.at(-1)?.endAt ?? 0;
  }

  dispose() {
    this.onReady = () => {};
    this.backdrop.dispose();
  }
}

export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
