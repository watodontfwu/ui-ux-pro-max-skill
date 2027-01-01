import { Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Backdrop, chatFontsReady } from '../engine/backdrop';
import { drawFrame } from '../engine/drawChat';
import { loadPhotos } from '../engine/photos';
import { scheduleMusic, scheduleVoices } from '../engine/soundtrack';
import type { Timeline } from '../engine/timeline';
import { FORMATS, type Project } from '../engine/types';
import { audioOutput } from '../engine/voices';
import { hasBrowserVoices, scheduleBrowserVoices } from '../engine/webVoice';
import { useTilt } from '../useTilt';

export interface StageHandle {
  play: () => void;
  pause: () => void;
  seek: (t: number) => void;
}

interface Props {
  ref: Ref<StageHandle>;
  project: Project;
  timeline: Timeline;
  /** Asked for by the play button; the studio records voices, then calls play(). */
  onPlay: () => void;
  busy: boolean;
}

const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** The live preview: the same drawing code as the exported video. */
export function Stage({ ref, project, timeline, onPlay, busy }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backdrop = useRef<Backdrop | null>(null);
  const [time, setTime] = useState(() => timeline.beats[1]?.endAt ?? 0);
  const [playing, setPlaying] = useState(false);
  const tilt = useTilt<HTMLDivElement>(10);
  const { width, height } = FORMATS[project.format];

  const latest = useRef({ project, timeline, time });
  latest.current = { project, timeline, time };

  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d', { alpha: false });
    if (!ctx) return;
    const { project: p, timeline: tl, time: t } = latest.current;
    const size = FORMATS[p.format];
    const scale = ctx.canvas.width / size.width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawFrame(ctx, backdrop.current?.frame ?? null, p, tl, t, size.width, size.height);
  }, []);

  useEffect(() => {
    const b = new Backdrop(draw);
    backdrop.current = b;
    void chatFontsReady.then(draw);
    return () => {
      b.dispose();
      backdrop.current = null;
    };
  }, [draw]);

  useEffect(() => backdrop.current?.load(project.clipId), [project.clipId]);
  // Pictures arrive after the first frame, so redraw once they are in.
  useEffect(() => {
    void loadPhotos(project).then(draw);
  }, [draw, project]);
  useEffect(draw, [draw, project, timeline, time]);

  // An edit changes when things are said, so playback stops rather than drift.
  useEffect(() => setPlaying(false), [project]);
  useEffect(() => setTime((t) => Math.min(t, timeline.duration)), [timeline]);

  useEffect(() => {
    if (!playing) return;
    const context = audioOutput();
    const { project: p, timeline: tl } = latest.current;
    const from = latest.current.time >= tl.duration - 0.05 ? 0 : latest.current.time;
    const startAt = context.currentTime + 0.06;
    // The device's own voices are spoken live; the built-in engine's lines are recorded ahead.
    const stopVoices = hasBrowserVoices()
      ? scheduleBrowserVoices(p, tl, from, startAt, context)
      : scheduleVoices(context, p, tl, from, startAt);
    const stopMusic = scheduleMusic(context, p, from, startAt);
    backdrop.current?.seek(from);
    backdrop.current?.play();
    let raf = 0;
    const began = performance.now();
    const tick = () => {
      // The sound card keeps time. If the browser won't start sound, play on without it.
      const waited = (performance.now() - began) / 1000;
      const silent = context.state !== 'running' && waited > 0.5;
      const t = from + (silent ? waited - 0.5 : Math.max(0, context.currentTime - startAt));
      setTime(Math.min(t, tl.duration));
      if (t >= tl.duration) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      stopVoices();
      stopMusic();
      backdrop.current?.pause();
    };
  }, [playing]);

  const seek = useCallback((t: number) => {
    setPlaying(false);
    setTime(t);
    backdrop.current?.seek(t);
  }, []);

  useImperativeHandle(ref, () => ({ play: () => setPlaying(true), pause: () => setPlaying(false), seek }), [seek]);

  return (
    <div className="stage">
      <div className="stage-view" onPointerMove={tilt.onPointerMove} onPointerLeave={tilt.onPointerLeave}>
        <div
          ref={tilt.ref}
          className="stage-frame tilt"
          data-playing={playing}
          style={{ aspectRatio: `${width} / ${height}`, '--ratio': width / height } as React.CSSProperties}
        >
          <canvas ref={canvasRef} width={width / 1.5} height={height / 1.5} role="img" aria-label="Video preview" />
        </div>
      </div>
      <div className="transport">
        <button
          type="button"
          className="round-button"
          onClick={() => (playing ? setPlaying(false) : onPlay())}
          disabled={busy || !timeline.beats.length}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        </button>
        <input
          type="range"
          aria-label="Position in the video"
          min={0}
          max={timeline.duration}
          step={0.01}
          value={time}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <output>
          {clock(time)} / {clock(timeline.duration)}
        </output>
      </div>
    </div>
  );
}
