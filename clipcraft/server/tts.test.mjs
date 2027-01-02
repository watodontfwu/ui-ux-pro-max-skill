/**
 * Tests for the ElevenLabs speech routes (server/elevenlabs.mjs, wired up in
 * server/index.mjs).
 *
 * Canonical run: `node --test server/` (or `node --test server/tts.test.mjs`).
 * A mock ElevenLabs runs in this process and the real API server is started as
 * a child process pointed at it, so the tests never need a real API key and
 * never spend a credit. They check what the server sends upstream — including
 * the key header, which the browser must never see.
 *
 * Under Vitest this file registers one test that runs the node:test suite in a
 * child process, so both test commands stay green.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEST_PATH = fileURLToPath(import.meta.url);
const SERVER_PATH = join(dirname(TEST_PATH), 'index.mjs');
const UNDER_VITEST = Boolean(process.env.VITEST);
const nodeTest = UNDER_VITEST ? null : (await import('node:test')).default;

const KEY = 'test-elevenlabs-key';
const AUDIO = Buffer.from('ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000fake-mp3-audio');
const STARTUP_PATTERN = /listening on http:\/\/[^\s]+:(\d+)/;

/* -------------------------------------------------------------------------- */
/* A stand-in for api.elevenlabs.io                                            */
/* -------------------------------------------------------------------------- */

function startMock() {
  const calls = [];
  const state = { reject: 0, voicesScoped: false };

  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      calls.push({
        method: req.method,
        path: url.pathname,
        search: url.search,
        key: req.headers['xi-api-key'],
        body: raw ? JSON.parse(raw) : null,
      });

      if (state.reject) {
        res.writeHead(state.reject, { 'content-type': 'application/json' });
        res.end('{"detail":{"status":"invalid_api_key"}}');
        return;
      }

      if (state.voicesScoped && req.method === 'GET' && url.pathname === '/v1/voices') {
        // A key created with only the text-to-speech permission.
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            detail: { type: 'authentication_error', code: 'missing_permissions', message: 'voices_read' },
          }),
        );
        return;
      }

      if (req.method === 'GET' && url.pathname === '/v1/voices') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            voices: [
              {
                voice_id: 'voice-ava',
                name: 'Ava',
                labels: { gender: 'female', accent: 'american', age: 'young', use_case: 'narration' },
              },
              { voice_id: 'voice_raj', name: 'Raj', labels: { gender: 'male', accent: 'indian' } },
              { name: 'No id at all' },
            ],
          }),
        );
        return;
      }

      if (req.method === 'POST' && url.pathname.startsWith('/v1/text-to-speech/')) {
        res.writeHead(200, { 'content-type': 'audio/mpeg' });
        res.end(AUDIO);
        return;
      }

      res.writeHead(404, { 'content-type': 'application/json' });
      res.end('{"detail":"not found"}');
    });
  });

  return new Promise((ready) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      ready({ server, calls, state, url: `http://127.0.0.1:${port}` });
    });
  });
}

/* -------------------------------------------------------------------------- */
/* The API server under test                                                   */
/* -------------------------------------------------------------------------- */

function startServer(env) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [SERVER_PATH], {
      env: { ...process.env, PORT: '0', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) {
        child.kill('SIGKILL');
        rejectPromise(error);
        return;
      }
      resolvePromise(value);
    };

    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const match = stdout.match(STARTUP_PATTERN);
      if (match) finish(null, { child, baseUrl: `http://127.0.0.1:${match[1]}` });
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('exit', (code, signal) => {
      finish(new Error(`server exited before it was ready (code ${code}, signal ${signal})\n${stderr}`));
    });
    child.on('error', (error) => finish(new Error(`could not start server: ${error.message}`)));

    const timer = setTimeout(() => finish(new Error(`server did not start within 15s\n${stderr}`)), 15_000);
  });
}

async function stopServer(server) {
  if (!server || !server.child || server.child.exitCode !== null) return;
  const exited = new Promise((done) => server.child.once('exit', () => done(true)));
  server.child.kill('SIGTERM');
  const timer = setTimeout(() => server.child.kill('SIGKILL'), 5000);
  await exited;
  clearTimeout(timer);
}

async function post(baseUrl, path, body, headers = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const type = response.headers.get('content-type') || '';
  if (type.startsWith('audio/')) {
    return { status: response.status, type, audio: Buffer.from(await response.arrayBuffer()) };
  }
  const text = await response.text();
  return { status: response.status, type, text, json: text ? JSON.parse(text) : undefined };
}

async function get(baseUrl, path) {
  const response = await fetch(new URL(path, baseUrl));
  const text = await response.text();
  return { status: response.status, text, json: text ? JSON.parse(text) : undefined };
}

/* -------------------------------------------------------------------------- */
/* Tests                                                                       */
/* -------------------------------------------------------------------------- */

function runNodeTestSuite() {
  return new Promise((resolveRun) => {
    const child = spawn(process.execPath, ['--test', TEST_PATH], {
      env: { ...process.env, VITEST: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', (error) => resolveRun({ code: -1, output: `${output}\n${error.message}` }));
    child.on('exit', (code, signal) => resolveRun({ code: signal ? -1 : code, output }));
  });
}

function defineNodeTests() {
  nodeTest('ElevenLabs speech API', async (t) => {
    const dataDir = await mkdtemp(join(tmpdir(), 'clipcraft-tts-test-'));
    const mock = await startMock();
    let server = null;

    t.after(async () => {
      await stopServer(server);
      await new Promise((done) => mock.server.close(done));
      await rm(dataDir, { recursive: true, force: true });
    });

    await t.test('voices come from the server, never the browser', async () => {
      server = await startServer({
        DATA_DIR: dataDir,
        ELEVENLABS_API_KEY: KEY,
        ELEVENLABS_API_URL: mock.url,
      });

      const voices = await get(server.baseUrl, '/api/tts/voices');
      assert.equal(voices.status, 200);
      assert.deepEqual(voices.json.voices, [
        { id: 'voice-ava', name: 'Ava', description: 'female · american · young · narration' },
        { id: 'voice_raj', name: 'Raj', description: 'male · indian' },
      ]);

      // The upstream call carried the key; the reply to the browser did not.
      assert.equal(mock.calls.at(-1).key, KEY);
      assert.equal(voices.text.includes(KEY), false);
      assert.equal(voices.text.includes('xi-api-key'), false);

      // The list is remembered, so the page does not re-fetch it every time.
      const before = mock.calls.length;
      await get(server.baseUrl, '/api/tts/voices');
      assert.equal(mock.calls.length, before);
    });

    await t.test('speech comes back as MP3 audio', async () => {
      const spoken = await post(server.baseUrl, '/api/tts/speech', {
        text: '  Okay so I posted the clip.  ',
        voiceId: 'voice-ava',
        speed: 0.85,
      });

      assert.equal(spoken.status, 200);
      assert.equal(spoken.type, 'audio/mpeg');
      assert.deepEqual(spoken.audio, AUDIO);

      const upstream = mock.calls.at(-1);
      assert.equal(upstream.key, KEY);
      assert.equal(upstream.path, '/v1/text-to-speech/voice-ava');
      assert.equal(upstream.search, '?output_format=mp3_44100_128');
      assert.equal(upstream.body.text, 'Okay so I posted the clip.');
      assert.equal(upstream.body.model_id, 'eleven_multilingual_v2');
      assert.equal(upstream.body.voice_settings.speed, 0.85);
    });

    await t.test('bad requests are refused before ElevenLabs is called', async () => {
      const before = mock.calls.length;

      const empty = await post(server.baseUrl, '/api/tts/speech', { text: '   ', voiceId: 'voice-ava' });
      assert.equal(empty.status, 400);
      assert.equal(empty.json.error, 'Type something for the voice to say.');

      const long = await post(server.baseUrl, '/api/tts/speech', {
        text: 'a'.repeat(2001),
        voiceId: 'voice-ava',
      });
      assert.equal(long.status, 400);
      assert.match(long.json.error, /under 2000 characters/);

      const noVoice = await post(server.baseUrl, '/api/tts/speech', { text: 'Hello', voiceId: '' });
      assert.equal(noVoice.status, 400);
      assert.equal(noVoice.json.error, 'Pick a voice first.');

      const sneaky = await post(server.baseUrl, '/api/tts/speech', {
        text: 'Hello',
        voiceId: '../../v1/voices',
      });
      assert.equal(sneaky.status, 400);

      for (const speed of [1.5, 0.5, 'fast', null]) {
        const slow = await post(server.baseUrl, '/api/tts/speech', { text: 'Hello', voiceId: 'voice-ava', speed });
        if (speed === null) {
          // An explicit null is the same as leaving it out.
          assert.equal(slow.status, 200);
          continue;
        }
        assert.equal(slow.status, 400);
        assert.match(slow.json.error, /between 0.7 and 1.2/);
      }

      // Only the valid request reached ElevenLabs.
      assert.equal(mock.calls.length, before + 1);
    });

    await t.test('a rejected key is reported without leaking it', async () => {
      mock.state.reject = 401;
      const rejected = await post(server.baseUrl, '/api/tts/speech', { text: 'Hello', voiceId: 'voice-ava' });
      assert.equal(rejected.status, 502);
      assert.match(rejected.json.error, /rejected the API key/);
      assert.equal(rejected.text.includes(KEY), false);
      mock.state.reject = 0;
    });

    await t.test('speech is rate limited per client', async () => {
      const spoofed = { 'x-forwarded-for': '203.0.113.77' };
      // A video asks for one line per message, so a whole chat fits in one minute.
      for (let attempt = 0; attempt < 120; attempt += 1) {
        const allowed = await post(server.baseUrl, '/api/tts/speech', { text: 'Hello', voiceId: 'voice-ava' }, spoofed);
        assert.equal(allowed.status, 200);
      }
      const limited = await post(server.baseUrl, '/api/tts/speech', { text: 'Hello', voiceId: 'voice-ava' }, spoofed);
      assert.equal(limited.status, 429);
      assert.match(limited.json.error, /Wait a moment/);
    });

    await t.test('without a key the API says so instead of failing', async () => {
      await stopServer(server);
      server = await startServer({ DATA_DIR: dataDir, ELEVENLABS_API_KEY: '' });

      const before = mock.calls.length;
      const voices = await get(server.baseUrl, '/api/tts/voices');
      assert.equal(voices.status, 503);
      assert.match(voices.json.error, /not connected yet/);

      const spoken = await post(server.baseUrl, '/api/tts/speech', { text: 'Hello', voiceId: 'voice-ava' });
      assert.equal(spoken.status, 503);
      assert.match(spoken.json.error, /not connected yet/);

      // Nothing was sent to ElevenLabs.
      assert.equal(mock.calls.length, before);
    });

    await t.test('a key without voices_read falls back to the default voices', async () => {
      mock.state.voicesScoped = true;
      await stopServer(server);
      server = await startServer({ DATA_DIR: dataDir, ELEVENLABS_API_KEY: KEY, ELEVENLABS_API_URL: mock.url });

      const voices = await get(server.baseUrl, '/api/tts/voices');
      assert.equal(voices.status, 200);
      assert.equal(voices.json.voices[0].id, 'EXAVITQu4vr4xnSDxMaL');
      assert.ok(voices.json.voices.length >= 3);

      // Those voices still speak, and the page is never told the key itself.
      const spoken = await post(server.baseUrl, '/api/tts/speech', {
        text: 'Hello',
        voiceId: 'EXAVITQu4vr4xnSDxMaL',
      });
      assert.equal(spoken.status, 200);
      assert.deepEqual(spoken.audio, AUDIO);
      mock.state.voicesScoped = false;
    });
  });
}

if (UNDER_VITEST) {
  const { test: vitestTest } = await import('vitest');
  vitestTest(
    'speech API suite passes with node --test',
    async () => {
      const result = await runNodeTestSuite();
      assert.equal(result.code, 0, result.output);
    },
    60_000,
  );
} else {
  defineNodeTests();
}
