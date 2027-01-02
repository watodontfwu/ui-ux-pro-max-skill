import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { shrinkPhoto } from '../engine/photos';
import { newId, parseScript, toScript } from '../engine/script';
import { photoTime } from '../engine/timeline';
import { PHOTO_SECONDS, PHOTO_TYPES, type Message, type Project } from '../engine/types';
import { Segmented } from '../Segmented';
import type { UpdateProject } from '../useProject';

interface Props {
  project: Project;
  update: UpdateProject;
  onFocusMessage: (id: string) => void;
}

export function ChatPanel({ project, update, onFocusMessage }: Props) {
  const [mode, setMode] = useState<'messages' | 'script'>('messages');
  return (
    <section className="panel chat-panel" aria-labelledby="chat-heading">
      <header>
        <h2 id="chat-heading">Conversation</h2>
        <Segmented
          label="How to write it"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'messages', label: 'Messages' },
            { value: 'script', label: 'Script' },
          ]}
        />
      </header>
      {mode === 'messages' ? (
        <MessageList project={project} update={update} onFocusMessage={onFocusMessage} />
      ) : (
        <ScriptBox project={project} update={update} onDone={() => setMode('messages')} />
      )}
    </section>
  );
}

function MessageList({ project, update, onFocusMessage }: Props) {
  const { messages, people, meId } = project;
  const list = useRef<HTMLOListElement>(null);

  const edit = (id: string, change: Partial<Message>) =>
    update((p) => ({ messages: p.messages.map((m) => (m.id === id ? { ...m, ...change } : m)) }));

  const [photoError, setPhotoError] = useState('');
  const addPhoto = async (id: string, file: File) => {
    setPhotoError('');
    if (!PHOTO_TYPES.includes(file.type)) {
      setPhotoError('Use a JPG, PNG or WebP picture.');
      return;
    }
    try {
      edit(id, { photo: await shrinkPhoto(file), photoSeconds: project.messages.find((m) => m.id === id)?.photoSeconds ?? PHOTO_SECONDS.default });
    } catch {
      setPhotoError("That picture couldn't be read. Try another JPG, PNG or WebP picture.");
    }
  };

  const move = (index: number, by: number) =>
    update((p) => {
      const next = [...p.messages];
      const [moved] = next.splice(index, 1);
      next.splice(index + by, 0, moved);
      return { messages: next };
    });

  /** Adds a reply after a message, from the next person along, and puts the cursor in it. */
  const addAfter = (index: number) => {
    const speaker = people.findIndex((p) => p.id === messages[index]?.personId);
    const id = newId();
    const next = [...messages];
    next.splice(index + 1, 0, { id, personId: people[(speaker + 1) % people.length].id, text: '' });
    update({ messages: next });
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-id="${id}"] textarea`)?.focus());
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    addAfter(index);
  };

  return (
    <>
      <ol className="messages" ref={list}>
        {messages.map((message, i) => (
          <li key={message.id} data-id={message.id} data-mine={message.personId === meId} onFocus={() => onFocusMessage(message.id)}>
            <div className="message-tools">
              <select
                aria-label={`Who says message ${i + 1}`}
                value={message.personId}
                onChange={(e) => edit(message.id, { personId: e.target.value })}
              >
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || 'No name'}
                  </option>
                ))}
              </select>
              <button type="button" className="icon-button" aria-label={`Move message ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp aria-hidden />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Move message ${i + 1} down`}
                disabled={i === messages.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown aria-hidden />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Delete message ${i + 1}`}
                onClick={() => update({ messages: messages.filter((m) => m.id !== message.id) })}
              >
                <Trash2 aria-hidden />
              </button>
            </div>
            <div className="message-row">
              <textarea
                aria-label={`Message ${i + 1}`}
                rows={1}
                placeholder={message.photo ? 'Add a caption (optional)' : 'Type what they say'}
                value={message.text}
                onChange={(e) => edit(message.id, { text: e.target.value })}
                onKeyDown={(e) => onKeyDown(e, i)}
              />
              <label
                className="icon-button"
                title={`${message.photo ? 'Replace' : 'Add'} the picture in message ${i + 1}`}
              >
                <ImagePlus aria-hidden />
                <span className="visually-hidden">
                  {message.photo ? 'Replace' : 'Add'} the picture in message {i + 1}
                </span>
                <input
                  type="file"
                  accept={PHOTO_TYPES.join(',')}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.currentTarget.value = '';
                    if (file) void addPhoto(message.id, file);
                  }}
                />
              </label>
            </div>
            {message.photo && (
              <div className="message-photo">
                <img src={message.photo} alt={`Picture in message ${i + 1}`} />
                <label className="photo-length">
                  <span>Shows for</span>
                  <input
                    type="range"
                    min={PHOTO_SECONDS.min}
                    max={PHOTO_SECONDS.max}
                    step={0.2}
                    value={photoTime(message)}
                    aria-label={`How long the picture in message ${i + 1} shows`}
                    onChange={(e) => edit(message.id, { photoSeconds: Number(e.target.value) })}
                  />
                  <output>{photoTime(message).toFixed(1)}s</output>
                </label>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove the picture from message ${i + 1}`}
                  onClick={() => edit(message.id, { photo: undefined, photoSeconds: undefined })}
                >
                  <Trash2 aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
      {photoError && (
        <p className="error" role="alert">
          {photoError}
        </p>
      )}
      {!messages.length && <p className="hint">No messages yet. Add the first one, or paste a script.</p>}
      <button type="button" className="button quiet wide" onClick={() => addAfter(messages.length - 1)}>
        <Plus aria-hidden /> Add message
      </button>
    </>
  );
}

function ScriptBox({ project, update, onDone }: { project: Project; update: UpdateProject; onDone: () => void }) {
  const [script, setScript] = useState(() => toScript(project));
  const parsed = parseScript(script, project);
  return (
    <form
      className="script-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (!parsed) return;
        update(parsed);
        onDone();
      }}
    >
      <label htmlFor="script">Paste your script, one message per line</label>
      <textarea
        id="script"
        value={script}
        onChange={(e) => setScript(e.target.value)}
        placeholder={'Mia: did you post the clip\nMe: editing'}
        aria-describedby="script-status"
      />
      <p className="hint" id="script-status" role="status">
        {parsed
          ? `${parsed.messages.length} ${parsed.messages.length === 1 ? 'message' : 'messages'} from ${parsed.people.map((p) => p.name).join(', ')}.`
          : 'Start each line with a name and a colon, like “Mia: where are you??”.'}
      </p>
      <button type="submit" className="button wide" disabled={!parsed}>
        Use this script
      </button>
    </form>
  );
}
