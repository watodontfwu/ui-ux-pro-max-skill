import { KokoroTTS } from 'kokoro-js';
import { joinParts } from './voiceAssembly';

export interface VoiceRequest {
  id: number;
  text: string;
  voice: string;
  speed: number;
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

/** The model reads a limited length at once, so long messages are spoken sentence by sentence. */
function chunks(text: string): string[] {
  const out: string[] = [];
  for (const piece of text.match(/[^.!?]+[.!?]*\s*|[.!?]+/g) ?? [text]) {
    for (const part of piece.match(/.{1,240}(?:\s|$)|.{1,240}/g) ?? []) {
      if (out.length && out[out.length - 1].length + part.length < 240) out[out.length - 1] += part;
      else out.push(part);
    }
  }
  return out;
}

async function speak({ id, text, voice, speed }: VoiceRequest) {
  try {
    const tts = await loadModel();
    const parts: { samples: Float32Array; text: string }[] = [];
    let sampleRate = 24000;
    for (const chunk of chunks(text)) {
      const audio = await tts.generate(chunk, { voice: voice as GenerateOptions['voice'], speed });
      parts.push({ samples: audio.audio, text: chunk });
      sampleRate = audio.sampling_rate;
    }
    // Sentence by sentence, with a breath between them, so the line flows instead of clipping.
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
