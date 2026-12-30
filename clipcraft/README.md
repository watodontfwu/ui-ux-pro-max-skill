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

## Voices

Each person's lines are spoken by the Kokoro model at a conversational pace (`PACE` in `src/engine/speech.ts`, 0.94): a
little slower than the model's default leaves room for its pitch contour, and shouting, questions and a trailing-off line
only nudge it, because big speed jumps are what make a voice sound synthetic.

A message is cut into the phrases the model reads one by one (`phrases` in `src/engine/voiceAssembly.ts`), at its own
commas and full stops, so each phrase gets an intonation contour of its own instead of a long run-on line being read flat.
Each phrase's own lead and trail silence is trimmed back and faded, and a pause that follows its punctuation (a question
lands longer than a comma) is inserted between phrases, so the line flows without dragging or clicking. The whole line
keeps a breath at both ends, and the timeline then waits for the whole line plus a gap before the next message, so a line
is never talked over. The Voices tab can play a person's voice back and download everything they say as one WAV file
(`joinLines` writes it).

## Pictures in messages

The picture button on a message takes a photo from the device, shrinks it to at most 720 px and stores it in the project as
a data URL (`src/engine/photos.ts`). `drawChat.ts` draws it as a rounded bubble, and the export waits for every picture
before it starts.

## Credits and payments

A finished video costs 50 credits (`src/payments/plans.ts`). The plans are Beginner (AUD $4, 300 credits, 6 videos),
Standard (AUD $10, 550 credits, about 11 videos) and Pro (AUD $15, 1,500 credits, about 30 videos). Every browser starts
with 50 credits, one video.

Payments go through Shopify checkout. Create one product per plan in the Shopify admin, then set these build-time
variables (for example in `.env.local`):

```bash
VITE_SHOPIFY_DOMAIN=your-shop.myshopify.com
VITE_SHOPIFY_BEGINNER_VARIANT=0000000000000
VITE_SHOPIFY_STANDARD_VARIANT=0000000000000
VITE_SHOPIFY_PRO_VARIANT=0000000000000
```

`src/payments/shopify.ts` turns those into a Shopify cart permalink, which needs no API token, and sends the buyer back to
the app with `?credits=<plan>`; `src/payments/credits.ts` then adds the plan's credits once per plan per browser. Until the
variables are set the plan buttons show a labelled test checkout that adds credits without charging anything. Credits are
kept in this browser only, so a real shop that must credit an account reliably needs to verify the Shopify order on a
server and hand the credits to that account.

## Footage

The clips in `public/clips` come from Pexels under the [Pexels License](https://www.pexels.com/license/): free to use and
edit, no attribution required. Source pages are listed in `src/engine/clips.ts`. To add a clip, put an MP4 and a WebP still
with the same name in `public/clips` and add an entry there.

Each file in `public/clips` is a one-minute compilation: six shots of roughly ten seconds, the first one from the clip the
backdrop is named after, hard cut together at 864×1536 and 30 fps with no audio. The WebP still is that first frame, so the
poster and the opening shot match. The ten rooftop backdrops are built from the same ten Pexels videos, so a backdrop lists
the source page of its opening shot while the footer credits all of them. The three ASMR backdrops (`asmr-kinetic-sand`,
`asmr-soap-lather`, `asmr-satisfying-loop`) are their own compilations of satisfying footage: sand, lather and bubbles,
slime, foam and candy.
