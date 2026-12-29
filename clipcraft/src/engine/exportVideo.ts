import { registerAacEncoder } from '@mediabunny/aac-encoder';
import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  canEncodeAudio,
  getFirstEncodableVideoCodec,
} from 'mediabunny';
import { chatFontsReady } from './backdrop';
import { clipVideo } from './clips';
import { drawFrame } from './drawChat';
import { loadPhotos } from './photos';
import { scheduleVoices } from './soundtrack';
import { buildTimeline } from './timeline';
import { FORMATS, type Project } from './types';
import { voiceClip } from './voices';

const FPS = 30;
const VIDEO_BITRATE = 9_000_000;
const SAMPLE_RATE = 48_000;

/** Renders the finished video as an MP4. Voices must be recorded first. */
export async function exportVideo(project: Project, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<Blob> {
  if (!('VideoEncoder' in window)) {
    throw new Error("This browser can't make videos. Open ClipCraft in an up-to-date Chrome, Edge or Safari.");
  }
  await chatFontsReady;
  await loadPhotos(project);
  const { width, height } = FORMATS[project.format];
  const timeline = buildTimeline(project, (m) => voiceClip(project, m)?.duration);
  const frames = Math.ceil(timeline.duration * FPS);

  const response = await fetch(clipVideo(project.clipId), { signal });
  if (!response.ok) throw new Error("The rooftop video couldn't be loaded. Check your connection and try again.");
  const input = new Input({ source: new BlobSource(await response.blob()), formats: ALL_FORMATS });

  try {
    const footage = await input.getPrimaryVideoTrack();
    if (!footage || !(await footage.canDecode())) {
      throw new Error("This browser can't read the rooftop video. Open ClipCraft in Chrome, Edge or Safari.");
    }
    const loop = await footage.computeDuration();

    // H.264 is what TikTok, Instagram and YouTube all accept.
    const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width, height, bitrate: VIDEO_BITRATE });
    if (!codec) throw new Error("This browser can't make videos at this size. Try Chrome, Edge or Safari on a computer.");
    if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SAMPLE_RATE }))) registerAacEncoder();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false })!;

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const video = new CanvasSource(canvas, { codec, bitrate: VIDEO_BITRATE, keyFrameInterval: 2 });
    const audio = new AudioBufferSource({ codec: 'aac', bitrate: 160_000 });
    output.addVideoTrack(video, { frameRate: FPS });
    output.addAudioTrack(audio);

    const mixer = new OfflineAudioContext(2, Math.ceil(timeline.duration * SAMPLE_RATE), SAMPLE_RATE);
    scheduleVoices(mixer, project, timeline);
    const soundtrack = await mixer.startRendering();

    const addFrames = async () => {
      function* times() {
        for (let i = 0; i < frames; i++) yield (i / FPS) % loop;
      }
      let i = 0;
      let last: Parameters<typeof drawFrame>[1] = null;
      for await (const shot of new CanvasSink(footage, { poolSize: 2 }).canvasesAtTimestamps(times())) {
        signal.throwIfAborted();
        if (shot) last = { image: shot.canvas, width: shot.canvas.width, height: shot.canvas.height };
        const t = i / FPS;
        drawFrame(ctx, last, project, timeline, t, width, height);
        await video.add(t, 1 / FPS);
        onProgress(++i / frames);
      }
      video.close();
    };

    try {
      await output.start();
      await Promise.all([addFrames(), audio.add(soundtrack).then(() => audio.close())]);
      await output.finalize();
    } catch (error) {
      if (output.state !== 'finalized') await output.cancel();
      throw error;
    }
    return new Blob([target.buffer!], { type: 'video/mp4' });
  } finally {
    input.dispose();
  }
}
