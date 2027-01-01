import { Clapperboard } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CouponCard } from '../account/CouponCard';
import type { AccountState } from '../account/useAccount';
import { buildTimeline } from '../engine/timeline';
import { FORMATS, type FormatId, type Project } from '../engine/types';
import { audioOutput, recordVoices, voiceClip } from '../engine/voices';
import { hasBrowserVoices } from '../engine/webVoice';
import { Segmented } from '../Segmented';
import type { UpdateProject } from '../useProject';
import { ChatPanel } from './ChatPanel';
import { useCredits } from '../payments/credits';
import { CreditDialog } from '../payments/Plans';
import { VIDEO_COST } from '../payments/plans';
import { ExportDialog, voiceNote } from './ExportDialog';
import { LookPanel } from './LookPanel';
import { PeoplePanel } from './PeoplePanel';
import { Stage, type StageHandle } from './Stage';

type Tab = 'chat' | 'people' | 'look';

interface Props {
  project: Project;
  update: UpdateProject;
  account: AccountState;
  onSignIn: () => void;
}

export function Studio({ project, update, account, onSignIn }: Props) {
  const stage = useRef<StageHandle>(null);
  const [tab, setTab] = useState<Tab>('chat');
  const [exporting, setExporting] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [buying, setBuying] = useState(false);
  const { credits, videos, spend } = useCredits();
  const recording = useRef<AbortController | null>(null);
  // Recorded voices live outside React; bumping this re-times the video around them.
  const [voicesRecorded, setVoicesRecorded] = useState(0);
  const timeline = useMemo(
    () => buildTimeline(project, (m) => voiceClip(project, m)?.duration),
    [project, voicesRecorded],
  );

  const play = async () => {
    audioOutput();
    editing.current = '';
    setError('');
    // The device's own voices are spoken live, so there is nothing to record first.
    if (hasBrowserVoices()) {
      stage.current?.play();
      return;
    }
    const abort = new AbortController();
    recording.current = abort;
    try {
      await recordVoices(project, (p) => setNote(voiceNote(p)), abort.signal);
      setVoicesRecorded((n) => n + 1);
      // Wait for the re-timed video before starting it.
      requestAnimationFrame(() => stage.current?.play());
    } catch (e) {
      if (!abort.signal.aborted) setError((e as Error).message);
    }
    setNote('');
  };

  const playSilently = () => {
    recording.current?.abort();
    setNote('');
    stage.current?.play();
  };

  // While someone edits a message, the preview stays on it.
  const editing = useRef('');
  const showMessage = (id: string) => {
    editing.current = id;
    const beat = timeline.beats.find((b) => b.message.id === id);
    if (beat) stage.current?.seek(beat.showAt + 0.5);
  };
  useEffect(() => {
    if (editing.current) showMessage(editing.current);
  }, [project.messages]);

  return (
    <div className="studio" data-tab={tab}>
      <header className="studio-bar">
        <a href="#home" className="logo-link">
          <img src="/brand/logo.webp" alt="ClipCraft home" width={948} height={238} />
        </a>
        <label className="format">
          <span>Made for</span>
          <select value={project.format} onChange={(e) => update({ format: e.target.value as FormatId })}>
            {Object.entries(FORMATS).map(([id, f]) => (
              <option key={id} value={id}>
                {f.label} ({f.width > f.height ? '16:9' : '9:16'})
              </option>
            ))}
          </select>
        </label>
        <a className="text-button" href="#speak">
          Voice studio
        </a>
        <span className="credits" title={`A video costs ${VIDEO_COST} credits`}>
          <strong>{videos}</strong> {videos === 1 ? 'video' : 'videos'} left · {credits} credits
        </span>
        <button
          type="button"
          className="button"
          disabled={!timeline.beats.length || note !== ''}
          onClick={() => {
            if (credits < VIDEO_COST) {
              setBuying(true);
              return;
            }
            stage.current?.pause();
            setExporting(true);
          }}
        >
          <Clapperboard aria-hidden /> Export video
        </button>
      </header>

      <main className="studio-main">
        <h1 className="visually-hidden">ClipCraft studio</h1>
        <div className="studio-stage">
          <Stage ref={stage} project={project} timeline={timeline} onPlay={play} busy={note !== ''} />
          {note && (
            <div className="stage-note" role="status">
              <span>{note}</span>
              <button type="button" className="text-button" onClick={playSilently}>
                Play without voices
              </button>
            </div>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="studio-tabs">
          <Segmented
            label="Edit"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'chat', label: 'Chat' },
              { value: 'people', label: 'Voices' },
              { value: 'look', label: 'Look' },
            ]}
          />
        </div>
        <ChatPanel project={project} update={update} onFocusMessage={showMessage} />
        <div className="side-panels">
          <LookPanel project={project} update={update} />
          <PeoplePanel project={project} update={update} />
          <CouponCard user={account.user} onSignIn={onSignIn} onSignOut={() => void account.signOut()} />
        </div>
      </main>

      {exporting && (
        <ExportDialog
          project={project}
          onVoicesRecorded={() => setVoicesRecorded((n) => n + 1)}
          onMade={() => spend(VIDEO_COST)}
          onClose={() => setExporting(false)}
        />
      )}
      <CreditDialog open={buying} onClose={() => setBuying(false)} />
    </div>
  );
}
