import { useState } from 'react';
import { VIDEO_COST } from '../payments/plans';

interface Entry {
  q: string;
  a: string;
  keys: string[];
}

/** Written answers, kept in step with what the app actually does. */
const ANSWERS: Entry[] = [
  {
    q: 'What does each plan cost?',
    a: 'Beginner is $4 AUD for 300 credits, which is 6 videos. Standard is $10 AUD for 550 credits, about 11 videos. Pro is $15 AUD for 1,500 credits, about 30 videos. Every finished video costs 50 credits, whichever plan you bought.',
    keys: ['price', 'cost', 'plan', 'plans', 'much', 'pay', 'beginner', 'standard', 'pro', 'dollar', 'aud', 'buy', 'charge'],
  },
  {
    q: 'How many credits does a video use?',
    a: `A finished video costs ${VIDEO_COST} credits. The first video is on us: every browser starts with ${VIDEO_COST} credits.`,
    keys: ['credits', 'video', 'cost', 'use', 'spend', 'free', 'starter'],
  },
  {
    q: 'How long is a finished video?',
    a: 'As long as the conversation you write. Every message gets its typing time and its voice-over, plus a moment at the end, so most chats land between ten and forty seconds. The footage behind it is a one-minute compilation, so it keeps going as the chat grows.',
    keys: ['long', 'length', 'duration', 'seconds', 'minute', 'short', 'time'],
  },
  {
    q: 'Where does the footage come from?',
    a: 'Every backdrop is a one-minute cut. Ten are rooftop runs from Pexels, free to use and edit under the Pexels License, and the blocky parkour run is a gameplay clip sent in for ClipCraft. Each backdrop starts with the shot its thumbnail shows.',
    keys: ['footage', 'background', 'backdrop', 'clips', 'pexels', 'rooftop', 'parkour', 'licence', 'license', 'video', 'come'],
  },
  {
    q: 'Do you upload or keep my chat?',
    a: "No. The chat, the voices and the video are all made in your browser. Your project is saved in this browser's own storage so a refresh keeps it, and nothing is sent to a server. The voices are the ones already on your device.",
    keys: ['privacy', 'upload', 'store', 'stored', 'data', 'server', 'keep', 'safe', 'private', 'cloud'],
  },
  {
    q: 'Can I download the voices?',
    a: "Yes. Open the Voices tab, pick a person and press the download button next to their name. You get one WAV file of everything that person says, spaced the way it plays in the video.",
    keys: ['download', 'voice', 'voices', 'wav', 'audio', 'save', 'file', 'mp3'],
  },
  {
    q: 'Can I put a picture in a message?',
    a: 'Yes. In the Chat tab, the picture button on a message takes a photo from your device and shows it in the chat, in the preview and in the exported video.',
    keys: ['picture', 'pictures', 'image', 'photo', 'photos', 'add', 'attach'],
  },
  {
    q: 'How do credits arrive after I pay?',
    a: "Payments go through Shopify checkout. When you come back from the shop the credits for that plan are added in this browser, once per plan, so a refresh does not add them twice. Until the shop is connected the plan buttons offer a test checkout that adds credits without charging anything.",
    keys: ['arrive', 'payment', 'payments', 'shopify', 'checkout', 'refund', 'receipt', 'paid', 'invoice'],
  },
  {
    q: 'Which apps can I post the video to?',
    a: 'TikTok, Instagram Reels, YouTube Shorts and wide YouTube. The export is a standard H.264 MP4 that all four accept, and the vertical sizes are 1080 by 1920.',
    keys: ['tiktok', 'instagram', 'reels', 'youtube', 'format', 'export', 'post', 'shorts', 'mp4'],
  },
  {
    q: 'Why does making the video take a while the first time?',
    a: 'Playing the chat back is instant, because the voices are already on your device. A browser cannot record its own speech, so the saved file is spoken by ClipCraft’s built-in voice engine: it is about 90 MB and downloads once, then it is cached and lines are recorded in a second or two.',
    keys: ['slow', 'wait', 'first', 'download', 'model', 'stuck', 'loading'],
  },
];

const FALLBACK = "I don't have a written answer for that one yet. The plans above list exactly what each includes, and the common questions below cover pricing, credits, footage and privacy.";

function best(question: string): Entry | null {
  const words = question.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  let top: { score: number; entry: Entry | null } = { score: 0, entry: null };
  for (const entry of ANSWERS) {
    const hay = `${entry.q} ${entry.keys.join(' ')}`.toLowerCase();
    const score = words.reduce((n, word) => n + (hay.includes(word) ? 1 : 0), 0);
    if (score > top.score) top = { score, entry };
  }
  return top.entry;
}

export function Questions() {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState<{ question: string; answer: string } | null>(null);

  const ask = (question: string) => {
    const clean = question.trim();
    if (!clean) return;
    const entry = best(clean);
    setText(clean);
    setAnswer({ question: clean, answer: entry?.a ?? FALLBACK });
  };

  return (
    <section className="questions" id="questions" aria-labelledby="questions-heading">
      <header>
        <h2 id="questions-heading">Ask before you buy</h2>
        <p>Questions about the plans, the credits or how a video is made. The answers here are the ones we stand behind.</p>
      </header>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <label htmlFor="ask-box" className="visually-hidden">
          Your question
        </label>
        <input
          id="ask-box"
          type="text"
          value={text}
          placeholder="How much is the pro plan?"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="button">
          Ask
        </button>
      </form>
      {answer && (
        <div className="answer" role="status" aria-live="polite">
          <p className="answer-question">{answer.question}</p>
          <p>{answer.answer}</p>
        </div>
      )}
      <ul className="question-list">
        {ANSWERS.map((entry) => (
          <li key={entry.q}>
            <button type="button" onClick={() => ask(entry.q)}>
              {entry.q}
            </button>
            <p>{entry.a}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
