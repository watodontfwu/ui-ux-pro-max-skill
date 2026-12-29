import { CLIPS, clipPoster } from '../engine/clips';
import { TEXT_SIZE, type Project } from '../engine/types';
import { Segmented } from '../Segmented';
import type { UpdateProject } from '../useProject';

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
      <fieldset className="field">
        <legend className="field-label">Background footage</legend>
        <p className="hint">Every backdrop is a one-minute cut of several shots: rooftop runs and ASMR loops.</p>
        <div className="clips">
          {CLIPS.map((clip) => (
            <label key={clip.id} className="clip">
              <input type="radio" name="clip" checked={clip.id === project.clipId} onChange={() => update({ clipId: clip.id })} />
              <img src={clipPoster(clip.id)} alt="" width={360} height={640} loading="lazy" />
              <span>{clip.title}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
