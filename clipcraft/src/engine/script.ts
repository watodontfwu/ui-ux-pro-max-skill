import { DEFAULT_SPEED, DEFAULT_VOICES } from './tts';
import type { Message, Person, Project } from './types';

export const newId = () => Math.random().toString(36).slice(2, 10);

/** The first ElevenLabs voice nobody is using yet. */
export function freeVoice(people: Person[]): string {
  return (DEFAULT_VOICES.find((v) => !people.some((p) => p.voice === v.id)) ?? DEFAULT_VOICES[people.length % DEFAULT_VOICES.length]).id;
}

/** A new person, on a voice of their own. */
export function newPerson(people: Person[], name: string): Person {
  return { id: newId(), name, voice: freeVoice(people), voiceSpeed: DEFAULT_SPEED };
}

// "Name: message", but not "meet at 5:30" or "https://...".
const LINE = /^\s*([^:]{1,24}?)\s*:(?!\d|\/\/)\s*(.*)$/;

export interface ParsedScript {
  people: Person[];
  messages: Message[];
  meId: string;
}

/**
 * Reads "Name: message" lines. A line without a name continues the message
 * above it. People already in the project keep their voice.
 */
export function parseScript(script: string, current: Pick<Project, 'people' | 'meId'>): ParsedScript | null {
  const people: Person[] = [];
  const messages: Message[] = [];

  for (const raw of script.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const match = LINE.exec(raw);
    if (!match) {
      const last = messages.at(-1);
      if (last) last.text = `${last.text} ${raw.trim()}`.trim();
      continue;
    }
    const name = match[1];
    const same = (p: Person) => p.name.toLowerCase() === name.toLowerCase();
    let person = people.find(same);
    if (!person) {
      const known = current.people.find(same);
      person = known ?? newPerson([...current.people, ...people], name);
      people.push(person);
    }
    messages.push({ id: newId(), personId: person.id, text: match[2].trim() });
  }

  const spoken = messages.filter((m) => m.text);
  if (!spoken.length) return null;

  const speaking = people.filter((p) => spoken.some((m) => m.personId === p.id));
  const me =
    speaking.find((p) => /^(me|i|you)$/i.test(p.name)) ??
    speaking.find((p) => p.id === current.meId) ??
    speaking[0];
  return { people: speaking, messages: spoken, meId: me.id };
}

export function toScript({ people, messages }: Pick<Project, 'people' | 'messages'>): string {
  return messages
    .map((m) => `${people.find((p) => p.id === m.personId)?.name ?? 'Someone'}: ${m.text.replace(/\s*\n\s*/g, ' ')}`)
    .join('\n');
}
