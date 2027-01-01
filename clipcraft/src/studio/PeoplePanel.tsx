import { Download, Plus, Trash2, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { freeVoice, newId } from '../engine/script';
import { VOICES, spokenText } from '../engine/speech';
import type { Person, Project } from '../engine/types';
import { auditionVoice, downloadVoice } from '../engine/voices';
import { hasBrowserVoices } from '../engine/webVoice';
import type { UpdateProject } from '../useProject';

const MAX_PEOPLE = 6;

export function PeoplePanel({ project, update }: { project: Project; update: UpdateProject }) {
  const { people, messages, meId } = project;
  const [loading, setLoading] = useState<{ id: string; note: string } | null>(null);
  const [error, setError] = useState('');

  const edit = (id: string, change: Partial<Person>) =>
    update((p) => ({ people: p.people.map((x) => (x.id === id ? { ...x, ...change } : x)) }));

  const listen = async (person: Person) => {
    setError('');
    setLoading({ id: person.id, note: 'Getting the voice ready' });
    const own = messages.find((m) => m.personId === person.id && spokenText(m.text));
    try {
      await auditionVoice(person.voice, own?.text ?? 'Hey, did you post the clip?', (p) => {
        if (p.stage === 'download') setLoading({ id: person.id, note: `Downloading voices, first time only: ${Math.round(p.percent)}%` });
      });
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(null);
  };

  /** Saves everything one person says as a single audio file. */
  const save = async (person: Person) => {
    setError('');
    setLoading({ id: person.id, note: 'Getting the voice ready' });
    try {
      const blob = await downloadVoice(project, person.id, (p) =>
        setLoading({
          id: person.id,
          note: p.stage === 'download' ? `Downloading voices, first time only: ${Math.round(p.percent)}%` : `Recording ${p.done} of ${p.total} lines`,
        }),
      );
      if (!blob) {
        setError(`${person.name || 'That person'} has no messages for a voice yet.`);
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `clipcraft-${(person.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'person')}-voice.wav`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(null);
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
        {hasBrowserVoices()
          ? 'Each person is read by your device’s own voice, so the chat sounds like someone talking.'
          : 'This browser has no voices installed, so ClipCraft uses its built-in voice.'}
      </p>
      <ul className="people">
        {people.map((person, i) => {
          const speaks = messages.some((m) => m.personId === person.id);
          const locked = people.length < 3 || speaks || person.id === meId;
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
                  {VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Listen to ${person.name}`}
                  disabled={!project.voiceOver || loading !== null}
                  onClick={() => listen(person)}
                >
                  <Volume2 aria-hidden />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  title="Save this person's voice as an audio file"
                  aria-label={`Download the voice of ${person.name}`}
                  disabled={loading !== null || !speaks}
                  onClick={() => save(person)}
                >
                  <Download aria-hidden />
                </button>
              </div>
              {loading?.id === person.id && (
                <p className="hint" role="status">
                  {loading.note}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {people.length < MAX_PEOPLE && (
        <button
          type="button"
          className="button quiet wide"
          onClick={() => update({ people: [...people, { id: newId(), name: `Person ${people.length + 1}`, voice: freeVoice(people) }] })}
        >
          <Plus aria-hidden /> Add person
        </button>
      )}
    </section>
  );
}
