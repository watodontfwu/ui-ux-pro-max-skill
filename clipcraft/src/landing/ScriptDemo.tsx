import { useEffect, useMemo, useRef, useState } from 'react';
import { Reel, prefersStill } from '../engine/reel';
import { SAMPLE_PROJECT } from '../engine/sample';
import { parseScript } from '../engine/script';
import type { ChatApp, Project } from '../engine/types';
import { Segmented } from '../Segmented';
import type { UpdateProject } from '../useProject';
import { useTilt } from '../useTilt';

const DEMO = `Jay: did you take my hoodie
Me: define take
Jay: is it on your body
Me: it's on A body
Jay: where are you
Me: moving. quickly.
Jay: I CAN SEE YOU`;

/** Try it on the home page: the script on the left is the video on the right. */
export function ScriptDemo({ update }: { update: UpdateProject }) {
  const [script, setScript] = useState(DEMO);
  const [app, setApp] = useState<ChatApp>('snapchat');
  const holder = useRef<HTMLDivElement>(null);
  const reel = useRef<Reel | null>(null);
  const tilt = useTilt<HTMLDivElement>(16);

  const parsed = useMemo(() => parseScript(script, SAMPLE_PROJECT), [script]);
  const project = useMemo<Project>(
    () => ({ ...SAMPLE_PROJECT, clipId: 'terracotta-vault', theme: 'dark', app, ...(parsed ?? { messages: [] }) }),
    [parsed, app],
  );
  const latest = useRef(project);
  latest.current = project;
  const restart = useRef(true);

  useEffect(() => {
    restart.current = true;
    reel.current?.set(project);
    if (prefersStill()) reel.current?.draw(reel.current.stillAt);
  }, [project]);

  useEffect(() => {
    const r: Reel = new Reel(latest.current, 540, () => prefersStill() && r.draw(r.stillAt));
    reel.current = r;
    const box = holder.current!;
    box.append(r.canvas);
    let raf = 0;
    let start = 0;
    const loop = (now: number) => {
      if (restart.current) {
        // Start a moment in, so an edit shows straight away.
        start = now - 600;
        restart.current = false;
      }
      r.draw((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      if (prefersStill()) return;
      if (entry.isIntersecting) {
        r.play();
        raf = requestAnimationFrame(loop);
      } else r.pause();
    });
    seen.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      seen.disconnect();
      r.canvas.remove();
      r.dispose();
      reel.current = null;
    };
  }, []);

  return (
    <section className="script-demo" aria-labelledby="script-heading">
      <div className="script-demo-copy">
        <h2 id="script-heading">Paste the script, get the scene</h2>
        <p>One line per message, starting with who says it. Try changing this one.</p>
        <textarea aria-label="Example script" value={script} onChange={(e) => setScript(e.target.value)} rows={8} spellCheck={false} />
        <div className="script-demo-actions">
          <Segmented
            label="Example chat style"
            value={app}
            onChange={setApp}
            options={[
              { value: 'imessage', label: 'iMessage' },
              { value: 'snapchat', label: 'Snapchat' },
            ]}
          />
          <a
            className="button"
            href="#studio"
            aria-disabled={!parsed}
            onClick={(e) => {
              if (!parsed) return e.preventDefault();
              update({ ...parsed, app, theme: 'dark', clipId: project.clipId });
            }}
          >
            Finish it in the studio
          </a>
        </div>
      </div>
      <div className="script-demo-view" onPointerMove={tilt.onPointerMove} onPointerLeave={tilt.onPointerLeave}>
        <div className="demo-phone tilt" ref={tilt.ref}>
          <div ref={holder} role="img" aria-label="The example script playing as a video" />
        </div>
      </div>
    </section>
  );
}
