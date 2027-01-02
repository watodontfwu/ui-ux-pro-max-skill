import { useEffect, useState } from 'react';
import { DEFAULT_VOICES, loadVoices, type Voice } from '../engine/tts';

/** The voices this ClipCraft server can use, starting from the default five. */
export function useVoices(): { voices: Voice[]; error: string } {
  const [voices, setVoices] = useState<Voice[]>(DEFAULT_VOICES);
  const [error, setError] = useState('');

  useEffect(() => {
    let gone = false;
    loadVoices()
      .then((list) => !gone && setVoices(list))
      .catch((e) => !gone && setError((e as Error).message));
    return () => {
      gone = true;
    };
  }, []);

  return { voices, error };
}
