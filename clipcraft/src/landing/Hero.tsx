import { useEffect, useRef } from 'react';
import { SAMPLE_PROJECT } from '../engine/sample';

export function Hero() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let stop = () => {};
    let gone = false;
    // Three.js is only fetched here, so the studio stays light.
    import('./heroScene')
      .then(({ startHero }) => {
        if (!gone && canvas.current) stop = startHero(canvas.current, SAMPLE_PROJECT);
      })
      .catch((e) => console.error('The 3D scene could not start', e)); // The headline and button still work.
    return () => {
      gone = true;
      stop();
    };
  }, []);

  return (
    <section className="hero">
      <canvas ref={canvas} aria-hidden="true" />
      <div className="hero-copy">
        <h1>Cut a clip worth stopping for.</h1>
        <p>
          Pick your footage, drop a text conversation over it and give every person a voice. Export it ready to post on
          TikTok, Instagram or YouTube.
        </p>
        <a className="button big" href="#studio">
          Start clipping
        </a>
        <ul className="hero-points">
          <li>iMessage and Snapchat chats</li>
          <li>A voice for every person</li>
          <li>9:16 or 16:9, ready to post</li>
        </ul>
      </div>
    </section>
  );
}
