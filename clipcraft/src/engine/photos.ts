import type { Project } from './types';

const loaded = new Map<string, HTMLImageElement>();
const loading = new Map<string, Promise<HTMLImageElement>>();

function load(src: string): Promise<HTMLImageElement> {
  const started = loading.get(src);
  if (started) return started;
  const image = new Image();
  const job = new Promise<HTMLImageElement>((resolve, reject) => {
    image.onload = () => {
      loaded.set(src, image);
      resolve(image);
    };
    image.onerror = () => reject(new Error('That picture could not be read.'));
  });
  image.src = src;
  loading.set(src, job);
  return job;
}

/** A picture for a message, once it has loaded. Frames skip it until then. */
export function photoImage(src: string | undefined): HTMLImageElement | null {
  if (!src) return null;
  const known = loaded.get(src);
  if (known) return known.naturalWidth ? known : null;
  void load(src).catch(() => {});
  return null;
}

/** Waits for every picture in the video, so the preview and the export draw them all. */
export async function loadPhotos(project: Project): Promise<void> {
  const sources = project.messages.map((m) => m.photo).filter((src): src is string => Boolean(src));
  await Promise.allSettled(sources.map(load));
}

const MAX_SIDE = 720;

/** Shrinks a chosen picture so it fits in the saved project and draws quickly. */
export async function shrinkPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d')!;
  // A PNG or WebP with see-through parts keeps them white rather than black.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}
