import { useCallback, useEffect, useState } from 'react';
import { CLIPS } from './engine/clips';
import { SAMPLE_PROJECT } from './engine/sample';
import { voiceFor } from './engine/speech';
import type { Project } from './engine/types';

const KEY = 'clipcraft-project';

function load(): Project {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Project | null;
    if (saved?.people?.length && Array.isArray(saved.messages)) {
      const project = { ...SAMPLE_PROJECT, ...saved };
      return {
        ...project,
        // A project saved when there were ten voices keeps one of the three.
        people: project.people.map((person) => ({ ...person, voice: voiceFor(person.voice) })),
        clipId: CLIPS.some((c) => c.id === project.clipId) ? project.clipId : CLIPS[0].id,
      };
    }
  } catch {
    // Unreadable save: start from the sample.
  }
  return SAMPLE_PROJECT;
}

export type UpdateProject = (change: Partial<Project> | ((p: Project) => Partial<Project>)) => void;

/** The video being made. Saved in this browser so a refresh keeps the work. */
export function useProject(): [Project, UpdateProject] {
  const [project, setProject] = useState(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(project));
    } catch {
      // Storage is off or full: the video still works, it just isn't remembered.
    }
  }, [project]);
  const update = useCallback<UpdateProject>(
    (change) => setProject((p) => ({ ...p, ...(typeof change === 'function' ? change(p) : change) })),
    [],
  );
  return [project, update];
}
