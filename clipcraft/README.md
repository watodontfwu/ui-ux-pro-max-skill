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

Each file in `public/clips` is a one-minute compilation: six shots of roughly ten seconds, the first one from the clip the
backdrop is named after, hard cut together at 720×1280 and 30 fps with no audio. The WebP still is that first frame, so the
poster and the opening shot match. Every backdrop is built from the same ten Pexels videos, so a backdrop lists the source
page of its opening shot while the footer credits all of them.
