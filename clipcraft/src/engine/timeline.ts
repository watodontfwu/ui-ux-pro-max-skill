import type { Message, Person, Project } from './types';

export interface Beat {
  message: Message;
  person: Person;
  mine: boolean;
  /** Typing starts (dots for others, letters in the text box for me). */
  typeAt: number;
  /** The message is sent and its voice-over starts. */
  showAt: number;
  endAt: number;
}

export interface Timeline {
  beats: Beat[];
  duration: number;
}

const readingTime = (text: string) => Math.max(0.9, 0.45 + text.split(/\s+/).length * 0.25);

/** Schedules every message. `voiceLength` returns seconds of recorded speech, if any. */
export function buildTimeline(project: Project, voiceLength: (m: Message) => number | undefined): Timeline {
  const beats: Beat[] = [];
  let at = 0.3;
  for (const message of project.messages) {
    const person = project.people.find((p) => p.id === message.personId);
    // A message can be a picture on its own.
    if (!person || (!message.text.trim() && !message.photo)) continue;
    const mine = person.id === project.meId;
    const typing = mine ? Math.min(1.5, 0.3 + message.text.length * 0.03) : Math.min(1.1, 0.5 + message.text.length * 0.01);
    const showAt = at + typing;
    const spoken = voiceLength(message);
    const reading = message.text.trim() ? readingTime(message.text) : 1.8;
    // A recorded line gets a breath after it, so the next message never talks over its tail.
    const endAt = showAt + (spoken === undefined ? reading : Math.max(reading, spoken + 0.35));
    beats.push({ message, person, mine, typeAt: at, showAt, endAt });
    at = endAt + 0.12;
  }
  return { beats, duration: at + 1.2 };
}
