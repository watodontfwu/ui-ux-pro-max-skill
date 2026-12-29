# ClipCraft

Turns a text conversation into a video: you pick the footage, stack an animated iMessage or Snapchat chat over it and add
a voice-over for each person. Everything runs in the browser; there is no server and nothing is uploaded.

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run typecheck
npm run build      # static site in dist/
```

## How a video is made

- `src/engine/script.ts` reads `Name: message` scripts.
- `src/engine/voices.ts` records each line with the [Kokoro](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX)
  speech model in a web worker. The model (about 90 MB) downloads from Hugging Face on first use and is then cached.
- `src/engine/timeline.ts` schedules typing, messages and voices.
- `src/engine/drawChat.ts` draws one frame. The preview, the home page and the export all use it, so they match.
- `src/engine/exportVideo.ts` encodes the MP4 (H.264 and AAC) with WebCodecs.

## Footage

The clips in `public/clips` come from Pexels under the [Pexels License](https://www.pexels.com/license/): free to use and
edit, no attribution required. Source pages are listed in `src/engine/clips.ts`. To add a clip, put an MP4 and a WebP still
with the same name in `public/clips` and add an entry there.
