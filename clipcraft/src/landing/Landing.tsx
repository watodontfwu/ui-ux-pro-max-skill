import { CLIPS } from '../engine/clips';
import { Plans } from '../payments/Plans';
import type { UpdateProject } from '../useProject';
import { Hero } from './Hero';
import { Questions } from './Questions';
import { Rooftops } from './Rooftops';
import { ScriptDemo } from './ScriptDemo';

export function Landing({ update }: { update: UpdateProject }) {
  return (
    <div className="landing">
      <header className="landing-bar">
        <img src="/brand/logo.webp" alt="ClipCraft: create, edit, share" width={948} height={238} />
        <a className="button quiet" href="#studio">
          Open studio
        </a>
      </header>
      <main>
        <Hero />
        <ScriptDemo update={update} />
        <Rooftops update={update} />
        <Plans />
        <Questions />
      </main>
      <footer>
        <p>
          Footage from Pexels:{' '}
          {CLIPS.map((clip, i) => (
            <span key={clip.id}>
              {i > 0 && ', '}
              <a href={clip.source}>{clip.title}</a>
            </span>
          ))}
          .
        </p>
        <p>ClipCraft is not affiliated with Apple or Snap.</p>
      </footer>
    </div>
  );
}
