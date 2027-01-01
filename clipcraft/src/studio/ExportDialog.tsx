import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FORMATS, QUALITIES, type Project } from '../engine/types';
import { recordVoices, type VoiceProgress } from '../engine/voices';

interface Props {
  project: Project;
  onVoicesRecorded: () => void;
  /** Called once, when the video is made: this is where a video's credits are spent. */
  onMade: () => void;
  onClose: () => void;
}

export const voiceNote = (p: VoiceProgress) =>
  p.stage === 'download'
    ? `Downloading voices, first time only: ${Math.round(p.percent)}%`
    : `Recording voices: ${p.done} of ${p.total} lines`;

/** Makes the video as soon as it opens, then offers the file. */
export function ExportDialog({ project, onVoicesRecorded, onMade, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState('Starting');
  const [fraction, setFraction] = useState(0);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const job = useRef({ project, onVoicesRecorded, onMade });
  const charged = useRef(false);
  const fileName = `clipcraft-${project.format}-${project.quality}.mp4`;

  useEffect(() => dialog.current?.showModal(), []);

  useEffect(() => {
    const abort = new AbortController();
    let made = '';
    setError('');
    setFraction(0);
    (async () => {
      await recordVoices(job.current.project, (p) => {
        setNote(voiceNote(p));
        setFraction(p.stage === 'download' ? p.percent / 100 : p.done / p.total);
      }, abort.signal);
      job.current.onVoicesRecorded();
      setNote('Making the video');
      setFraction(0);
      const { exportVideo } = await import('../engine/exportVideo'); // Large, and only needed here.
      const blob = await exportVideo(job.current.project, setFraction, abort.signal);
      made = URL.createObjectURL(blob);
      setUrl(made);
      if (!charged.current) {
        charged.current = true;
        job.current.onMade();
      }
      const link = document.createElement('a');
      link.href = made;
      link.download = `clipcraft-${job.current.project.format}.mp4`;
      link.click();
    })().catch((e: Error) => {
      if (abort.signal.aborted) return;
      console.error(e);
      setError(e.message);
    });
    return () => {
      abort.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [attempt]);

  return (
    <dialog ref={dialog} className="export-dialog" onClose={onClose} aria-labelledby="export-heading">
      <h2 id="export-heading">
        {error
          ? "The video wasn't made"
          : url
            ? 'Your video is ready'
            : `Exporting for ${FORMATS[project.format].label} at ${QUALITIES[project.quality].label}`}
      </h2>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : url ? (
        <>
          <video src={url} controls playsInline style={{ aspectRatio: FORMATS[project.format].width / FORMATS[project.format].height }} />
          <p className="hint">
            It was saved to your downloads as {fileName} ({QUALITIES[project.quality].label}). Upload it from there.
          </p>
        </>
      ) : (
        <>
          <progress max={1} value={fraction} aria-label={note} />
          <p role="status">{note}</p>
          <p className="hint">Keep this tab open until it finishes.</p>
          <p className="hint">A browser can’t record its own voice, so the saved file is spoken by ClipCraft’s built-in voice.</p>
        </>
      )}
      <div className="dialog-actions">
        <button type="button" className="button quiet" onClick={() => dialog.current?.close()}>
          {url || error ? 'Close' : 'Cancel'}
        </button>
        {error && (
          <button type="button" className="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        )}
        {url && (
          <a className="button" href={url} download={fileName}>
            <Download aria-hidden /> Download again
          </a>
        )}
      </div>
    </dialog>
  );
}
