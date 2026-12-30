import { clipById, clipPoster, clipVideo } from './clips';

/** Rooftop footage for on-screen previews: shows the still until the video can play. */
export class Backdrop {
  readonly video = document.createElement('video');
  private poster = new Image();
  private clipId = '';

  constructor(private onReady: () => void = () => {}) {
    this.video.muted = true;
    this.video.loop = true;
    this.video.playsInline = true;
    this.video.preload = 'auto';
    this.video.addEventListener('seeked', () => this.onReady());
    this.video.addEventListener('loadeddata', () => this.onReady());
    this.poster.addEventListener('load', () => this.onReady());
  }

  load(clipId: string) {
    if (clipId === this.clipId) return;
    this.clipId = clipId;
    if (clipById(clipId)?.kind !== 'video') {
      // Painted backdrops are drawn by the stage, so there is no file to fetch.
      this.poster.removeAttribute('src');
      this.video.removeAttribute('src');
      return;
    }
    this.poster.src = clipPoster(clipId);
    this.video.src = clipVideo(clipId);
  }

  seek(t: number) {
    if (this.video.duration) this.video.currentTime = t % this.video.duration;
  }

  play() {
    this.video.play().catch(() => {}); // The still stays up if the browser refuses.
  }

  pause() {
    this.video.pause();
  }

  get frame() {
    const { video, poster } = this;
    if (video.readyState >= 2) return { image: video, width: video.videoWidth, height: video.videoHeight };
    if (poster.complete && poster.naturalWidth) return { image: poster, width: poster.naturalWidth, height: poster.naturalHeight };
    return null;
  }

  dispose() {
    this.onReady = () => {};
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
  }
}

/** Canvas text silently falls back to a system font unless the fonts are loaded first. */
export const chatFontsReady = Promise.all(
  ['400 40px "Inter Variable"', '500 40px "Inter Variable"', '500 40px "Figtree Variable"', '800 40px "Figtree Variable"'].map(
    (font) => document.fonts.load(font),
  ),
);
