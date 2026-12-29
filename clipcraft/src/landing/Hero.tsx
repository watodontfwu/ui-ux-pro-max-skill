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
        <h1>Drama in the chat. Someone on the roof.</h1>
        <p>
          Write a text conversation, give everyone a voice and run it over rooftop footage. Download it ready for TikTok,
          Instagram or YouTube.
        </p>
        <a className="button big" href="#studio">
          Make a video
        </a>
      </div>
    </section>
  );
}
