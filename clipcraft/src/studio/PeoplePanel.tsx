import { Download, Loader2, Plus, Trash2, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { newPerson } from '../engine/script';
import { spokenText } from '../engine/speech';
import { MAX_SPEED, MIN_SPEED, SPEED_STEP, type Voice } from '../engine/tts';
import type { Person, Project } from '../engine/types';
import { auditionVoice, downloadVoice, type VoiceProgress } from '../engine/voices';
import type { UpdateProject } from '../useProject';
import { useVoices } from './useVoices';

const MAX_PEOPLE = 6;

const progressNote = (p: VoiceProgress) =>
  p.total === 0
    ? `Voices ready${p.reused ? ` · ${p.reused} already made` : ''}`
    : `Making voices: ${p.done} of ${p.total} lines`;

/** The voices on offer, with a person's own voice kept in the list even if it is not one of them. */
function withOwn(voices: Voice[], id: string): Voice[] {
  return voices.some((v) => v.id === id) ? voices : [{ id, name: 'Saved voice', description: '' }, ...voices];
}

export function PeoplePanel({ project, update }: { project: Project; update: UpdateProject }) {
  const { people, messages, meId } = project;
  const { voices, error: voicesError } = useVoices();
  const [busy, setBusy] = useState<{ id: string; note: string } | null>(null);
  const [error, setError] = useState('');

  const edit = (id: string, change: Partial<Person>) =>
    update((p) => ({ people: p.people.map((x) => (x.id === id ? { ...x, ...change } : x)) }));

  const listen = async (person: Person) => {
    setError('');
    setBusy({ id: person.id, note: 'Making the sample' });
    const own = messages.find((m) => m.personId === person.id && spokenText(m.text));
    try {
      await auditionVoice(person, own?.text ?? 'Hey, did you post the clip?');
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  };

  /** Everything one person says, as one MP3. */
  const save = async (person: Person) => {
    setError('');
    setBusy({ id: person.id, note: 'Getting the voice ready' });
    try {
      const blob = await downloadVoice(project, person.id, (p) => setBusy({ id: person.id, note: progressNote(p) }));
      if (!blob) {
        setError(`${person.name || 'That person'} has no messages for a voice yet.`);
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `clipcraft-${(person.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'person')}-voice.mp3`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  };

  return (
    <section className="panel people-panel" aria-labelledby="people-heading">
      <header>
        <h2 id="people-heading">People and voices</h2>
        <label className="switch">
          <input type="checkbox" checked={project.voiceOver} onChange={(e) => update({ voiceOver: e.target.checked })} />
          <span>Voice-over</span>
        </label>
      </header>
      <p className="hint">
        Each person is spoken by ElevenLabs in their own voice. The lines are made when you play or export, and kept
        afterwards so nothing is paid for twice.
      </p>
      <ul className="people">
        {people.map((person, i) => {
          const speaks = messages.some((m) => m.personId === person.id && spokenText(m.text));
          const locked = people.length < 3 || messages.some((m) => m.personId === person.id) || person.id === meId;
          return (
            <li key={person.id}>
              <div className="person-top">
                <input
                  type="text"
                  aria-label={`Name of person ${i + 1}`}
                  value={person.name}
                  maxLength={24}
                  onChange={(e) => edit(person.id, { name: e.target.value })}
                />
                <label className="side">
                  <input type="radio" name="me" checked={person.id === meId} onChange={() => update({ meId: person.id })} />
                  <span>Phone owner</span>
                </label>
                {people.length > 2 && (
                  <button
                    type="button"
                    className="icon-button"
                    disabled={locked}
                    title={locked ? 'Only people with no messages can be removed' : undefined}
                    aria-label={`Remove ${person.name}`}
                    onClick={() => update({ people: people.filter((p) => p.id !== person.id) })}
                  >
                    <Trash2 aria-hidden />
                  </button>
                )}
              </div>
              <div className="person-voice">
                <select
                  aria-label={`Voice for ${person.name}`}
                  value={person.voice}
                  disabled={!project.voiceOver}
                  onChange={(e) => edit(person.id, { voice: e.target.value })}
                >
                  {withOwn(voices, person.voice).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.description ? `${v.name} — ${v.description}` : v.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-button"
                  title="Hear this voice"
                  aria-label={`Listen to ${person.name}`}
                  disabled={!project.voiceOver || busy !== null}
                  onClick={() => listen(person)}
                >
                  <Volume2 aria-hidden />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  title="Save everything this person says as an MP3"
                  aria-label={`Download the voice of ${person.name}`}
                  disabled={!project.voiceOver || busy !== null || !speaks}
                  onClick={() => save(person)}
                >
                  <Download aria-hidden />
                </button>
              </div>
              <div className="person-speed">
                <label>
                  <span>Speed</span>
                  <input
                    type="range"
                    min={MIN_SPEED}
                    max={MAX_SPEED}
                    step={SPEED_STEP}
                    value={person.voiceSpeed}
                    aria-label={`Speed for ${person.name}`}
                    disabled={!project.voiceOver}
                    onChange={(e) => edit(person.id, { voiceSpeed: Number(e.target.value) })}
                  />
                </label>
                <output>{person.voiceSpeed.toFixed(2)}×</output>
              </div>
              {busy?.id === person.id && (
                <p className="hint" role="status">
                  <Loader2 className="spin" aria-hidden /> {busy.note}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {(error || voicesError) && (
        <p className="error" role="alert">
          {error || voicesError}
        </p>
      )}
      {people.length < MAX_PEOPLE && (
        <button
          type="button"
          className="button quiet wide"
          onClick={() => update({ people: [...people, newPerson(people, `Person ${people.length + 1}`)] })}
        >
          <Plus aria-hidden /> Add person
        </button>
      )}
    </section>
  );
}
