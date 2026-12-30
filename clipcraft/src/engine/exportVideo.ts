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
import { clipVideo, sceneFor } from './clips';
import { drawFrame } from './drawChat';
import { loadPhotos } from './photos';
import { scheduleMusic, scheduleVoices } from './soundtrack';
import { buildTimeline } from './timeline';
import { FORMATS, QUALITIES, type Project } from './types';
import { voiceClip } from './voices';

const SAMPLE_RATE = 48_000;

/** Renders the finished video as an MP4. Voices must be recorded first. */
export async function exportVideo(project: Project, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<Blob> {
  if (!('VideoEncoder' in window)) {
    throw new Error("This browser can't make videos. Open ClipCraft in an up-to-date Chrome, Edge or Safari.");
  }
  await chatFontsReady;
  await loadPhotos(project);
  const base = FORMATS[project.format];
  const quality = QUALITIES[project.quality];
  // 4K is the same picture at twice the size and twice the frame rate.
  const width = base.width * quality.scale;
  const height = base.height * quality.scale;
  const fps = quality.fps;
  const timeline = buildTimeline(project, (m) => voiceClip(project, m)?.duration);
  const frames = Math.ceil(timeline.duration * fps);
  const scene = sceneFor(project.clipId);

  const response = scene ? null : await fetch(clipVideo(project.clipId), { signal });
  if (response && !response.ok) throw new Error("The background video couldn't be loaded. Check your connection and try again.");
  const input = response ? new Input({ source: new BlobSource(await response.blob()), formats: ALL_FORMATS }) : null;

  try {
    const footage = input ? await input.getPrimaryVideoTrack() : null;
    if (input && (!footage || !(await footage.canDecode()))) {
      throw new Error("This browser can't read the background video. Open ClipCraft in Chrome, Edge or Safari.");
    }
    const loop = footage ? await footage.computeDuration() : 0;

    // H.264 is what TikTok, Instagram and YouTube all accept.
    const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9', 'av1'], { width, height, bitrate: quality.bitrate });
    if (!codec) throw new Error("This browser can't make videos at this size. Try Chrome, Edge or Safari on a computer.");
    if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SAMPLE_RATE }))) registerAacEncoder();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false })!;

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const video = new CanvasSource(canvas, { codec, bitrate: quality.bitrate, keyFrameInterval: 2 });
    const audio = new AudioBufferSource({ codec: 'aac', bitrate: 160_000 });
    output.addVideoTrack(video, { frameRate: fps });
    output.addAudioTrack(audio);

    const mixer = new OfflineAudioContext(2, Math.ceil(timeline.duration * SAMPLE_RATE), SAMPLE_RATE);
    scheduleVoices(mixer, project, timeline);
    scheduleMusic(mixer, project);
    const soundtrack = await mixer.startRendering();

    const addFrames = async () => {
      let last: Parameters<typeof drawFrame>[1] = null;
      const draw = async (t: number) => {
        drawFrame(ctx, last, project, timeline, t, width, height, scene);
        await video.add(t, 1 / fps);
        onProgress((t * fps + 1) / frames);
      };
      if (!footage) {
        for (let i = 0; i < frames; i++) {
          signal.throwIfAborted();
          await draw(i / fps);
        }
        video.close();
        return;
      }
      function* times() {
        for (let i = 0; i < frames; i++) yield (i / fps) % loop;
      }
      let i = 0;
      for await (const shot of new CanvasSink(footage, { poolSize: 2 }).canvasesAtTimestamps(times())) {
        signal.throwIfAborted();
        if (shot) last = { image: shot.canvas, width: shot.canvas.width, height: shot.canvas.height };
        await draw(i++ / fps);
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
    input?.dispose();
  }
}
