# ClipCraft

Turns a text conversation into a video: you pick the footage, stack an animated iMessage or Snapchat chat over it and add
a voice-over for each person. The video is made in the browser; the only server is a small one for accounts and coupons.

```bash
npm install
npm run dev        # http://localhost:5173 (proxies /api to the accounts server)
npm run accounts   # the accounts API on http://localhost:4000, in its own terminal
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
- `src/engine/exportVideo.ts` encodes the MP4 (H.264 and AAC) with WebCodecs, at the quality chosen in the Look panel.

## Voices

There are three voices (`VOICES` in `src/engine/speech.ts`): a bright young woman, a confident man, and Raj, an Indian
man. They are Kokoro's `af_bella`, `am_fenrir` and `hm_omega`. A project saved before there were three keeps its people
but moves each onto the nearest of them (`voiceFor`).

Lines are read at a conversational pace (`PACE`, 0.97) and every phrase is shaped by its own punctuation: an exclamation
is read faster, louder and a touch brighter, a question lifts a little, a shouted word or `!!` lifts more, and a
trailing-off line drops back (`delivery`). The emphasis is baked into the phrase before the line is levelled, so a shout
stands out from the sentence before it without clipping.

A message is cut into the phrases the model reads one by one (`phrases` in `src/engine/voiceAssembly.ts`), at its own
commas and full stops, so each phrase gets an intonation contour of its own instead of a long run-on line being read flat.
Each phrase's own lead and trail silence is trimmed back and faded, and a pause that follows its punctuation (a question
lands longer than a comma) is inserted between phrases, so the line flows without dragging or clicking. The whole line
keeps a breath at both ends, and the timeline then waits for the whole line plus a gap before the next message, so a line
is never talked over. The Voices tab can play a person's voice back and download everything they say as one WAV file
(`joinLines` writes it).

## Background music

`src/engine/music.ts` writes four original tracks (Lo-fi chill, Trap bounce, Soft ambient, Upbeat pop) sample by sample in
plain JavaScript: drums, bass and chords, bar-aligned so an eight-second loop joins without a seam. Nothing is licensed
from anywhere, so no upload gets copyright claimed. The Look panel picks a track and sets its level from 0% to 200%;
`src/engine/soundtrack.ts` loops it under the voices in the preview and in the exported file.

## Export quality

`QUALITIES` in `src/engine/types.ts` has 1080p at 30 fps and 4K at 60 fps. The 4K export is the same picture at twice the
size and twice the frame rate (2160×3840 for 9:16, 3840×2160 for 16:9) at a higher bitrate; it takes longer and makes a
much bigger file.

## Pictures in messages

The picture button on a message takes a photo from the device, shrinks it to at most 720 px and stores it in the project as
a data URL (`src/engine/photos.ts`). `drawChat.ts` draws it as a rounded bubble, and the export waits for every picture
before it starts.

## Accounts

`server/index.mjs` is a dependency-free Node server: email and password (scrypt hashes, server-side sessions in an
`cc_session` cookie), `users.json` and `sessions.json` in `DATA_DIR`. Signing up returns a personal 10% coupon
(`CLIP10-XXXXXX`), which the studio shows and `src/payments/shopify.ts` adds to the checkout as `discount=`.

The app calls `/api/*`; Vite proxies that to `API_URL` (default `http://127.0.0.1:4000`). Run the server with
`npm run accounts`, or let Docker start it as the `api` service. Accounts live on the server, so they survive a reload and
come back when the same email and password sign in again.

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

The filmed clips in `public/clips` come from Pexels under the [Pexels License](https://www.pexels.com/license/): free to
use and edit, no attribution required. Source pages are listed in `src/engine/clips.ts`.

Each filmed file in `public/clips` is a one-minute compilation: six shots of roughly ten seconds, hard cut together at
864×1536 and 30 fps with no audio. The WebP still is that first frame, so the poster and the opening shot match. The ten
rooftop backdrops are built from the same ten Pexels videos, so a backdrop lists the source page of its opening shot while
the footer credits all of them.

The five blocky parkour backdrops are not footage at all: `src/engine/parkour.ts` paints them frame by frame from the
video's own time, so they are ours, they never run out, and they fill a 4K frame as crisply as a 1080p one. Each variant
has its own palette, skyline and scroll speed, and every layer moves a whole number of slots per eight-second loop, so the
loop is seamless. To add one, add an entry to `PARKOUR_VARIANTS`; it appears in the Look panel and the export picks it up
with no other change.
