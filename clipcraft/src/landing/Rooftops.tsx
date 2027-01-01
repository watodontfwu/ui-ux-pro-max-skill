import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CLIPS, clipPoster, clipVideo } from '../engine/clips';
import { prefersStill } from '../engine/reel';
import type { UpdateProject } from '../useProject';

/** Every backdrop on a turning 3D ring; the one in front plays. */
export function Rooftops({ update }: { update: UpdateProject }) {
  const [turn, setTurn] = useState(0);
  const [visible, setVisible] = useState(false);
  const ring = useRef<HTMLDivElement>(null);
  const count = CLIPS.length;
  const front = ((turn % count) + count) % count;
  const clip = CLIPS[front];

  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.3 });
    seen.observe(ring.current!);
    return () => seen.disconnect();
  }, []);

  const face = (index: number) => {
    let by = index - front;
    if (by > count / 2) by -= count;
    if (by < -count / 2) by += count;
    setTurn(turn + by);
  };

  return (
    <section className="rooftops" aria-labelledby="rooftops-heading">
      <div className="rooftops-copy">
        <h2 id="rooftops-heading">{count} backdrops, ready to clip</h2>
        <p>Real footage, cut for upright and wide screens. Spin the ring, pick one and start cutting.</p>
      </div>
      <div className="ring-view" ref={ring}>
        <div className="ring" style={{ '--turn': turn, '--count': count } as React.CSSProperties}>
          {CLIPS.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className="ring-card"
              data-front={i === front}
              style={{ '--i': i } as React.CSSProperties}
              onClick={() => face(i)}
              tabIndex={-1}
              aria-hidden="true"
            >
              <img src={clipPoster(c.id)} alt="" width={360} height={640} loading="lazy" />
              {i === front && visible && !prefersStill() && <video src={clipVideo(c.id)} muted loop autoPlay playsInline />}
            </button>
          ))}
        </div>
      </div>
      <div className="ring-controls">
        <button type="button" className="round-button" aria-label="Previous backdrop" onClick={() => setTurn(turn - 1)}>
          <ChevronLeft aria-hidden />
        </button>
        <p aria-live="polite">{clip.title}</p>
        <button type="button" className="round-button" aria-label="Next backdrop" onClick={() => setTurn(turn + 1)}>
          <ChevronRight aria-hidden />
        </button>
        <a className="button" href="#studio" onClick={() => update({ clipId: clip.id })}>
          Clip with this one
        </a>
      </div>
    </section>
  );
}
