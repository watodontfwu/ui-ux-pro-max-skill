import { KokoroTTS } from 'kokoro-js';
import { delivery } from './speech';
import { joinParts, phrases, type SpokenPart } from './voiceAssembly';

export interface VoiceRequest {
  id: number;
  text: string;
  voice: string;
}

export type VoiceReply =
  | { type: 'download'; percent: number }
  | { type: 'audio'; id: number; samples: Float32Array<ArrayBuffer>; sampleRate: number }
  | { type: 'error'; id: number };

type GenerateOptions = NonNullable<Parameters<KokoroTTS['generate']>[1]>;

const reply = (message: VoiceReply, transfer: Transferable[] = []) => self.postMessage(message, { transfer });

let model: Promise<KokoroTTS> | null = null;

function loadModel() {
  model ??= KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (event) => {
      if (event.status === 'progress' && event.file.endsWith('.onnx')) reply({ type: 'download', percent: event.progress });
    },
  }).catch((error) => {
    model = null; // Let the next request try the download again.
    throw error;
  });
  return model;
}

async function speak({ id, text, voice }: VoiceRequest) {
  try {
    const tts = await loadModel();
    const parts: SpokenPart[] = [];
    let sampleRate = 24000;
    for (const phrase of phrases(text)) {
      // Each phrase is read at the pace and emphasis its own punctuation asks for, so a
      // shouted line lifts instead of being read flat.
      const { speed, gain, pitch } = delivery(phrase);
      const audio = await tts.generate(phrase, { voice: voice as GenerateOptions['voice'], speed });
      parts.push({ samples: audio.audio, text: phrase, gain, pitch });
      sampleRate = audio.sampling_rate;
    }
    // Phrase by phrase, each with its own intonation and a pause after it, so the line flows
    // with the shape of speech instead of being read flat.
    const samples = joinParts(parts, sampleRate);
    reply({ type: 'audio', id, samples, sampleRate }, [samples.buffer]);
  } catch (error) {
    console.error('Voice-over failed', error);
    reply({ type: 'error', id });
  }
}

let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<VoiceRequest>) => {
  queue = queue.then(() => speak(event.data));
};
