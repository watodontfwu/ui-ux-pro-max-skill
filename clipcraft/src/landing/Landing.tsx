import { CLIPS } from '../engine/clips';
import { Plans } from '../payments/Plans';
import type { UpdateProject } from '../useProject';
import { Hero } from './Hero';
import { Questions } from './Questions';
import { Rooftops } from './Rooftops';
import { ScriptDemo } from './ScriptDemo';

export function Landing({ update, onSignIn }: { update: UpdateProject; onSignIn: () => void }) {
  return (
    <div className="landing">
      <header className="landing-bar">
        <img src="/brand/logo.webp" alt="ClipCraft: create, edit, share" width={948} height={238} />
        <a className="text-button" href="#speak">
          Voice studio
        </a>
        <button type="button" className="text-button" onClick={onSignIn}>
          Sign in
        </button>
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
          {CLIPS.filter((clip) => clip.source).map((clip, i) => (
            <span key={clip.id}>
              {i > 0 && ', '}
              <a href={clip.source}>{clip.title}</a>
            </span>
          ))}
          . The blocky parkour run was sent in for ClipCraft, and the music is made by ClipCraft.
        </p>
        <p>ClipCraft is not affiliated with Apple, Snap or Mojang.</p>
      </footer>
    </div>
  );
}
