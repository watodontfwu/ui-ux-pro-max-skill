import { useEffect, useRef } from 'react';
import { CLIPS, clipPoster, type Clip } from '../engine/clips';
import { MUSIC_TRACKS } from '../engine/music';
import { drawParkour } from '../engine/parkour';
import { QUALITIES, TEXT_SIZE, type Project, type QualityId } from '../engine/types';
import { Segmented } from '../Segmented';
import type { UpdateProject } from '../useProject';

/** The still in the backdrop picker: filmed footage's poster, or the painted scene itself. */
function ClipStill({ clip }: { clip: Clip }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (element && ctx && clip.variant) drawParkour(ctx, clip.variant, 1.4, element.width, element.height);
  }, [clip.variant]);
  return clip.kind === 'video' ? (
    <img src={clipPoster(clip.id)} alt="" width={360} height={640} loading="lazy" />
  ) : (
    <canvas ref={canvas} width={180} height={320} aria-hidden />
  );
}

export function LookPanel({ project, update }: { project: Project; update: UpdateProject }) {
  return (
    <section className="panel look-panel" aria-labelledby="look-heading">
      <header>
        <h2 id="look-heading">Look</h2>
      </header>
      <div className="field">
        <span className="field-label">Chat style</span>
        <Segmented
          label="Chat style"
          value={project.app}
          onChange={(app) => update({ app })}
          options={[
            { value: 'imessage', label: 'iMessage' },
            { value: 'snapchat', label: 'Snapchat' },
          ]}
        />
        <Segmented
          label="Chat colours"
          value={project.theme}
          onChange={(theme) => update({ theme })}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </div>
      <label className="field">
        <span className="field-label">
          Text size <output>{Math.round((project.textSize / TEXT_SIZE.default) * 100)}%</output>
        </span>
        <input
          type="range"
          min={TEXT_SIZE.min}
          max={TEXT_SIZE.max}
          value={project.textSize}
          onChange={(e) => update({ textSize: Number(e.target.value) })}
        />
      </label>
      <div className="field">
        <span className="field-label">Export quality</span>
        <Segmented
          label="Export quality"
          value={project.quality}
          onChange={(quality) => update({ quality })}
          options={(Object.keys(QUALITIES) as QualityId[]).map((id) => ({ value: id, label: QUALITIES[id].label }))}
        />
        <p className="hint">4K takes a while to make and makes a big file. Both are the same video.</p>
      </div>
      <label className="field">
        <span className="field-label">
          Background music <output>{Math.round(project.musicVolume * 100)}%</output>
        </span>
        <select value={project.music} onChange={(e) => update({ music: e.target.value })}>
          <option value="none">No music</option>
          {MUSIC_TRACKS.map((track) => (
            <option key={track.id} value={track.id}>
              {track.label}
            </option>
          ))}
        </select>
        <input
          type="range"
          aria-label="Background music level"
          min={0}
          max={2}
          step={0.05}
          value={project.musicVolume}
          disabled={project.music === 'none'}
          onChange={(e) => update({ musicVolume: Number(e.target.value) })}
        />
        <p className="hint">Written for ClipCraft, so nothing here is copyright claimed. 100% sits under the voices.</p>
      </label>
      <fieldset className="field">
        <legend className="field-label">Background footage</legend>
        <p className="hint">Every backdrop is a one-minute cut of several shots, or a blocky parkour world we paint ourselves.</p>
        <div className="clips">
          {CLIPS.map((clip) => (
            <label key={clip.id} className="clip">
              <input type="radio" name="clip" checked={clip.id === project.clipId} onChange={() => update({ clipId: clip.id })} />
              <ClipStill clip={clip} />
              <span>{clip.title}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
