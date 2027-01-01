import { Download, Loader2, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  MAX_SPEED,
  MAX_TEXT,
  MIN_SPEED,
  PREVIEW_LINE,
  SAMPLE_TEXT,
  SPEED_STEP,
  type Voice,
  generateSpeech,
  loadVoices,
} from './api';

interface Clip {
  url: string;
  name: string;
  size: number;
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'voice';

const kilobytes = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function SpeechPage() {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voiceId, setVoiceId] = useState('');
  const [text, setText] = useState(SAMPLE_TEXT);
  const [speed, setSpeed] = useState(1);
  const [loadingVoices, setLoadingVoices] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [previewing, setPreviewing] = useState('');
  const [clip, setClip] = useState<Clip | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  const player = useRef<HTMLAudioElement>(null);
  const previewAudio = useRef<HTMLAudioElement | null>(null);
  const previews = useRef(new Map<string, string>());

  useEffect(() => {
    let gone = false;
    loadVoices()
      .then((list) => {
        if (gone) return;
        setVoices(list);
        setVoiceId((current) => current || list[0]?.id || '');
      })
      .catch((e) => !gone && setError((e as Error).message))
      .finally(() => !gone && setLoadingVoices(false));
    return () => {
      gone = true;
    };
  }, []);

  // Hand back every blob URL this page made when it closes.
  useEffect(() => {
    const made = previews.current;
    return () => {
      made.forEach((url) => URL.revokeObjectURL(url));
      made.clear();
      previewAudio.current?.pause();
    };
  }, []);

  const voice = voices.find((v) => v.id === voiceId);
  const over = text.length > MAX_TEXT;
  const ready = text.trim() !== '' && !over && voiceId !== '' && !generating;

  const listen = async (target: Voice) => {
    setError('');
    const cached = previews.current.get(target.id);
    if (cached) {
      playPreview(cached);
      return;
    }
    setPreviewing(target.id);
    try {
      const blob = await generateSpeech(PREVIEW_LINE, target.id, 1);
      const url = URL.createObjectURL(blob);
      previews.current.set(target.id, url);
      playPreview(url);
    } catch (e) {
      setError((e as Error).message);
    }
    setPreviewing('');
  };

  const playPreview = (url: string) => {
    previewAudio.current?.pause();
    const audio = new Audio(url);
    previewAudio.current = audio;
    // A blocked autoplay is not an error: the player below still works.
    void audio.play().catch(() => {});
  };

  const make = async () => {
    setError('');
    setGenerating(true);
    try {
      const blob = await generateSpeech(text.trim(), voiceId, speed);
      const url = URL.createObjectURL(blob);
      setClip((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return {
          url,
          name: `clipcraft-${slug(voice?.name ?? 'voice')}-${speed.toFixed(2)}x.mp3`,
          size: blob.size,
        };
      });
      // The click that asked for it lets the player start on its own.
      requestAnimationFrame(() => void player.current?.play().catch(() => {}));
    } catch (e) {
      setError((e as Error).message);
    }
    setGenerating(false);
  };

  return (
    <div className="speech-page">
      <header className="speech-bar">
        <a href="#home" className="logo-link">
          <img src="/brand/logo.webp" alt="ClipCraft home" width={948} height={238} />
        </a>
        <a className="button quiet" href="#studio">
          Open studio
        </a>
      </header>

      <main className="speech-main">
        <section className="speech-card" aria-labelledby="speech-heading">
          <h1 id="speech-heading">Give your clip a voice</h1>
          <p className="hint">
            Type the line, choose who says it and download an MP3 you can drop straight into your video.
          </p>

          <div className="field">
            <label className="field-label" htmlFor="speech-text">
              <span>What should it say?</span>
              <output id="speech-count" htmlFor="speech-text" data-over={over}>
                {text.length} / {MAX_TEXT}
              </output>
            </label>
            <textarea
              id="speech-text"
              rows={5}
              value={text}
              aria-describedby="speech-count"
              placeholder="Type what you want to hear…"
              onChange={(e) => setText(e.target.value)}
            />
            {over && (
              <p className="hint" role="alert">
                Cut {text.length - MAX_TEXT} characters to make it speak.
              </p>
            )}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="speech-voice">
              <span>Voice</span>
            </label>
            <div className="speech-voice">
              <select
                id="speech-voice"
                value={voiceId}
                disabled={loadingVoices || voices.length === 0}
                onChange={(e) => setVoiceId(e.target.value)}
              >
                {loadingVoices && <option value="">Loading voices…</option>}
                {!loadingVoices && voices.length === 0 && <option value="">No voices available</option>}
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.description ? ` — ${v.description}` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="button quiet"
                disabled={!voice || previewing !== ''}
                onClick={() => voice && listen(voice)}
              >
                {previewing === voice?.id ? <Loader2 className="spin" aria-hidden /> : <Volume2 aria-hidden />}
                Preview
              </button>
            </div>
            {voice?.description && <p className="hint">{voice.description}</p>}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="speech-speed">
              <span>Speed</span>
              <output id="speech-speed-value" htmlFor="speech-speed">
                {speed.toFixed(2)}×
              </output>
            </label>
            <input
              id="speech-speed"
              type="range"
              min={MIN_SPEED}
              max={MAX_SPEED}
              step={SPEED_STEP}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            />
          </div>

          <button type="button" className="button big wide" disabled={!ready} onClick={make}>
            {generating ? <Loader2 className="spin" aria-hidden /> : <Volume2 aria-hidden />}
            {generating ? 'Making the voice…' : 'Generate speech'}
          </button>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </section>

        <aside className="speech-player" aria-label="Your voice clip">
          <div className="speech-equalizer" data-playing={playing} aria-hidden="true">
            {Array.from({ length: 18 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
          {clip ? (
            <>
              <p className="speech-meta">
                {voice?.name ?? 'Voice'} at {speed.toFixed(2)}× · MP3 · {kilobytes(clip.size)}
              </p>
              <audio
                ref={player}
                controls
                src={clip.url}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
              />
              <a className="button wide" href={clip.url} download={clip.name}>
                <Download aria-hidden /> Download MP3
              </a>
            </>
          ) : (
            <p className="hint">Your voice clip will appear here, ready to play and download.</p>
          )}
        </aside>
      </main>
    </div>
  );
}
