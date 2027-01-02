/**
 * ClipCraft accounts API.
 *
 * A dependency-free Node HTTP server that stores email + password accounts in a
 * JSON file so they survive restarts. Passwords are hashed with scrypt and a
 * per-user salt; sessions are random 32-byte tokens kept server-side and handed
 * to the browser as the HttpOnly `cc_session` cookie.
 *
 * Environment:
 *   PORT               port to bind (default 4000; 0 picks an ephemeral port)
 *   DATA_DIR           directory for users.json / sessions.json (default ./data)
 *   ELEVENLABS_API_KEY key for text-to-speech; speech answers 503 without it
 *
 * Routes:
 *   POST /api/signup  {email, password} -> 201 {user:{email, coupon}}
 *   POST /api/login   {email, password} -> 200 {user:{email, coupon}}
 *   POST /api/logout                    -> 204
 *   GET  /api/me                        -> 200 {user:{email, coupon}} | 401 {user:null}
 *   GET  /api/tts/voices                -> 200 {voices:[{id, name, description}]}
 *   POST /api/tts/speech {text, voiceId, speed} -> 200 audio/mpeg
 */
import {
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SpeechError, listVoices, speak } from './elevenlabs.mjs';

const DEFAULT_PORT = 4000;
const DEFAULT_DATA_DIR = './data';
const DEFAULT_HOST = '0.0.0.0';

const SESSION_COOKIE = 'cc_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_MAX_AGE_SECONDS = SESSION_TTL_MS / 1000; // 2592000
const SESSION_TOKEN_BYTES = 32;
const SESSION_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

const BODY_LIMIT_BYTES = 10 * 1024; // 10 kB

const SCRYPT_SALT_BYTES = 16;
const SCRYPT_KEY_BYTES = 64;
const MIN_PASSWORD_LENGTH = 8;

const COUPON_PREFIX = 'CLIP10-';
const COUPON_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const COUPON_CODE_LENGTH = 6;

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

const INVALID_CREDENTIALS = 'invalid email or password';

// Lowercase, no whitespace, a sane local part and at least one dot in the
// domain. Emails are normalised before this runs.
const EMAIL_PATTERN =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

// A fixed dummy hash so an unknown email costs the same scrypt work as a wrong
// password, which keeps response timing from revealing whether an account exists.
const DUMMY_SALT = randomBytes(SCRYPT_SALT_BYTES);
const DUMMY_HASH = scryptSync('clipcraft-dummy-password', DUMMY_SALT, SCRYPT_KEY_BYTES);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

function httpError(status, message) {
  return new HttpError(status, message);
}

/* -------------------------------------------------------------------------- */
/* Validation and crypto                                                       */
/* -------------------------------------------------------------------------- */

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 254) return null;
  if (!EMAIL_PATTERN.test(email)) return null;
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  if (!local || local.length > 64) return null;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  return email;
}

function hashPassword(password) {
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const hash = scryptSync(password, salt, SCRYPT_KEY_BYTES);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

function verifyPassword(password, saltHex, hashHex) {
  if (typeof saltHex !== 'string' || typeof hashHex !== 'string') return false;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (!salt.length || !expected.length) return false;
  let actual;
  try {
    actual = scryptSync(password, salt, expected.length);
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function burnPasswordCheck(password) {
  const actual = scryptSync(password, DUMMY_SALT, DUMMY_HASH.length);
  timingSafeEqual(actual, DUMMY_HASH);
}

function publicUser(user) {
  return { email: user.email, coupon: user.coupon };
}

/* -------------------------------------------------------------------------- */
/* JSON file store                                                             */
/* -------------------------------------------------------------------------- */

function readJsonFile(file, fallback) {
  let raw;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return fallback;
    throw error;
  }
  if (!raw.trim()) return fallback;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`data file is not valid JSON: ${file}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`data file has an unexpected shape: ${file}`);
  }
  return parsed;
}

function writeJsonAtomic(file, value) {
  const temp = join(
    dirname(file),
    `.${basename(file)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`,
  );
  const data = `${JSON.stringify(value, null, 2)}\n`;
  let fd;
  try {
    fd = openSync(temp, 'w', 0o600);
    writeFileSync(fd, data, 'utf8');
    fsyncSync(fd);
    closeSync(fd);
    fd = undefined;
    renameSync(temp, file);
  } catch (error) {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {
        /* ignore */
      }
    }
    try {
      unlinkSync(temp);
    } catch {
      /* ignore */
    }
    throw error;
  }
}

class Store {
  constructor(dataDir) {
    this.dir = resolve(dataDir);
    mkdirSync(this.dir, { recursive: true });
    this.usersFile = join(this.dir, 'users.json');
    this.sessionsFile = join(this.dir, 'sessions.json');
    this.users = readJsonFile(this.usersFile, {});
    this.sessions = readJsonFile(this.sessionsFile, {});
    this.pruneSessions();
  }

  saveUsers() {
    writeJsonAtomic(this.usersFile, this.users);
  }

  saveSessions() {
    writeJsonAtomic(this.sessionsFile, this.sessions);
  }

  getUser(email) {
    if (!Object.prototype.hasOwnProperty.call(this.users, email)) return null;
    const user = this.users[email];
    return user && typeof user === 'object' ? user : null;
  }

  addUser(user) {
    this.users[user.email] = user;
    this.saveUsers();
  }

  newCoupon() {
    const taken = new Set(
      Object.values(this.users).map((user) => (user && typeof user.coupon === 'string' ? user.coupon : '')),
    );
    for (let attempt = 0; attempt < 10_000; attempt += 1) {
      let code = COUPON_PREFIX;
      for (let i = 0; i < COUPON_CODE_LENGTH; i += 1) {
        code += COUPON_ALPHABET[randomInt(COUPON_ALPHABET.length)];
      }
      if (!taken.has(code)) return code;
    }
    throw new Error('could not generate a unique coupon code');
  }

  createSession(email) {
    this.pruneSessions();
    const now = Date.now();
    for (;;) {
      const token = randomBytes(SESSION_TOKEN_BYTES).toString('hex');
      if (this.sessions[token]) continue;
      this.sessions[token] = {
        email,
        createdAt: new Date(now).toISOString(),
        expiresAt: now + SESSION_TTL_MS,
      };
      this.saveSessions();
      return token;
    }
  }

  getSession(token) {
    if (typeof token !== 'string' || !SESSION_TOKEN_PATTERN.test(token)) return null;
    const session = this.sessions[token];
    if (!session) return null;
    if (typeof session.expiresAt !== 'number' || session.expiresAt <= Date.now()) {
      delete this.sessions[token];
      this.saveSessions();
      return null;
    }
    return session;
  }

  deleteSession(token) {
    if (typeof token !== 'string' || !Object.prototype.hasOwnProperty.call(this.sessions, token)) {
      return false;
    }
    delete this.sessions[token];
    this.saveSessions();
    return true;
  }

  pruneSessions(now = Date.now()) {
    let changed = false;
    for (const [token, session] of Object.entries(this.sessions)) {
      if (
        !session ||
        typeof session !== 'object' ||
        typeof session.expiresAt !== 'number' ||
        session.expiresAt <= now
      ) {
        delete this.sessions[token];
        changed = true;
      }
    }
    if (changed) this.saveSessions();
    return changed;
  }
}

/* -------------------------------------------------------------------------- */
/* HTTP helpers                                                                */
/* -------------------------------------------------------------------------- */

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

function sendNoContent(res, headers = {}) {
  res.writeHead(204, {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end();
}

function sendAudio(res, audio) {
  res.writeHead(200, {
    'Content-Type': 'audio/mpeg',
    'Content-Length': audio.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(audio);
}

function readBody(req, limit) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    const fail = (error) => {
      if (settled) return;
      settled = true;
      req.resume();
      rejectBody(error);
    };

    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        fail(httpError(413, 'payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolveBody(Buffer.concat(chunks));
    });
    req.on('error', () => fail(httpError(400, 'could not read request body')));
    req.on('aborted', () => fail(httpError(400, 'request aborted')));
  });
}

async function parseJsonBody(req) {
  const raw = await readBody(req, BODY_LIMIT_BYTES);
  if (!raw.length) throw httpError(400, 'invalid JSON body');
  let value;
  try {
    value = JSON.parse(raw.toString('utf8'));
  } catch {
    throw httpError(400, 'invalid JSON body');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw httpError(400, 'invalid JSON body');
  }
  return value;
}

function parseCookies(header) {
  const cookies = {};
  if (typeof header !== 'string') return cookies;
  for (const part of header.split(';')) {
    const equals = part.indexOf('=');
    if (equals < 0) continue;
    const name = part.slice(0, equals).trim();
    if (!name || Object.prototype.hasOwnProperty.call(cookies, name)) continue;
    let value = part.slice(equals + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }
    try {
      value = decodeURIComponent(value);
    } catch {
      /* keep the raw value */
    }
    cookies[name] = value;
  }
  return cookies;
}

function requestIsHttps(req) {
  const header = req.headers['x-forwarded-proto'];
  const raw = Array.isArray(header) ? header[0] : header;
  return typeof raw === 'string' && raw.split(',')[0].trim().toLowerCase() === 'https';
}

function sessionCookie(token, req, maxAgeSeconds = SESSION_MAX_AGE_SECONDS) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (requestIsHttps(req)) parts.push('Secure');
  return parts.join('; ');
}

function clientIp(req) {
  const header = req.headers['x-forwarded-for'];
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw === 'string') {
    const first = raw.split(',')[0].trim();
    if (first) return first;
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function createRateLimiter({ max = RATE_LIMIT_MAX, windowMs = RATE_LIMIT_WINDOW_MS } = {}) {
  const attempts = new Map();

  return function allow(ip, now = Date.now()) {
    let times = attempts.get(ip);
    if (!times) {
      times = [];
      attempts.set(ip, times);
    }
    while (times.length && now - times[0] >= windowMs) times.shift();
    if (times.length >= max) return false;
    times.push(now);
    if (attempts.size > 5000) {
      for (const [key, list] of attempts) {
        if (!list.length || now - list[list.length - 1] >= windowMs) attempts.delete(key);
      }
    }
    return true;
  };
}

/* -------------------------------------------------------------------------- */
/* Route handlers                                                              */
/* -------------------------------------------------------------------------- */

async function handleSignup(req, res, store) {
  const body = await parseJsonBody(req);

  const email = normalizeEmail(body.email);
  if (!email) throw httpError(400, 'invalid email');

  const password = body.password;
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw httpError(400, `password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }

  if (store.getUser(email)) throw httpError(409, 'email already registered');

  const { salt, hash } = hashPassword(password);
  const coupon = store.newCoupon();
  store.addUser({ email, salt, hash, coupon, createdAt: new Date().toISOString() });

  const token = store.createSession(email);
  sendJson(res, 201, { user: { email, coupon } }, { 'Set-Cookie': sessionCookie(token, req) });
}

async function handleLogin(req, res, store) {
  const body = await parseJsonBody(req);

  if (typeof body.email !== 'string' || typeof body.password !== 'string') {
    throw httpError(400, 'email and password are required');
  }

  const email = normalizeEmail(body.email);
  const user = email ? store.getUser(email) : null;

  if (!user) {
    // Spend the same scrypt time as a real check before answering.
    burnPasswordCheck(body.password);
    throw httpError(401, INVALID_CREDENTIALS);
  }
  if (!verifyPassword(body.password, user.salt, user.hash)) {
    throw httpError(401, INVALID_CREDENTIALS);
  }

  const token = store.createSession(user.email);
  sendJson(res, 200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(token, req) });
}

async function handleLogout(req, res, store) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) store.deleteSession(token);
  sendNoContent(res, { 'Set-Cookie': sessionCookie('', req, 0) });
}

async function handleMe(req, res, store) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  const session = token ? store.getSession(token) : null;
  if (!session) {
    sendJson(res, 401, { user: null });
    return;
  }
  const user = store.getUser(session.email);
  if (!user) {
    store.deleteSession(token);
    sendJson(res, 401, { user: null });
    return;
  }
  sendJson(res, 200, { user: publicUser(user) });
}

async function handleRequest(req, res, store, allowAttempt, allowSpeech) {
  const method = (req.method || 'GET').toUpperCase();

  let pathname;
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    throw httpError(400, 'invalid request URL');
  }

  if (method === 'POST' && (pathname === '/api/signup' || pathname === '/api/login')) {
    if (!allowAttempt(clientIp(req))) {
      req.resume();
      sendJson(res, 429, { error: 'too many requests, try again later' }, { 'Retry-After': '60' });
      return;
    }
    if (pathname === '/api/signup') {
      await handleSignup(req, res, store);
    } else {
      await handleLogin(req, res, store);
    }
    return;
  }

  if (method === 'POST' && pathname === '/api/logout') {
    await handleLogout(req, res, store);
    return;
  }

  if (method === 'GET' && pathname === '/api/me') {
    await handleMe(req, res, store);
    return;
  }

  if (method === 'GET' && pathname === '/api/tts/voices') {
    sendJson(res, 200, { voices: await listVoices() });
    return;
  }

  if (method === 'POST' && pathname === '/api/tts/speech') {
    if (!allowSpeech(clientIp(req))) {
      req.resume();
      sendJson(res, 429, { error: 'Too many voices at once. Wait a moment and try again.' }, { 'Retry-After': '60' });
      return;
    }
    sendAudio(res, await speak(await parseJsonBody(req)));
    return;
  }

  req.resume();
  sendJson(res, 404, { error: 'not found' });
}

/* -------------------------------------------------------------------------- */
/* Server bootstrap                                                            */
/* -------------------------------------------------------------------------- */

function parsePort(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_PORT;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`invalid PORT: ${value}`);
  }
  return port;
}

export function createApiServer(options = {}) {
  const store = new Store(options.dataDir || process.env.DATA_DIR || DEFAULT_DATA_DIR);
  const allowAttempt = createRateLimiter(options.rateLimit);
  // Speech costs money per character, so it gets its own limit. A video makes
  // one call per message, and a long chat is made in a single burst.
  const allowSpeech = createRateLimiter({ max: 120, windowMs: 60 * 1000 });

  const server = createServer((req, res) => {
    handleRequest(req, res, store, allowAttempt, allowSpeech).catch((error) => {
      const known = error instanceof HttpError || error instanceof SpeechError;
      const status = known ? error.status : 500;
      if (!known) {
        console.error(
          '[clipcraft-api] request failed:',
          error && error.message ? error.message : error,
        );
      }
      if (res.headersSent) {
        res.destroy();
        return;
      }
      sendJson(res, status, { error: known ? error.message : 'internal server error' });
    });
  });

  server.on('clientError', (error, socket) => {
    if (socket.writable) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    }
  });

  return server;
}

export function startApiServer(options = {}) {
  const server = createApiServer(options);
  const port = options.port !== undefined ? options.port : parsePort(process.env.PORT);
  const host = options.host || DEFAULT_HOST;

  server.listen(port, host, () => {
    const address = server.address();
    const boundPort = address && typeof address === 'object' ? address.port : port;
    console.log(`[clipcraft-api] listening on http://${host}:${boundPort}`);
  });

  return server;
}

const entryUrl = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (entryUrl && import.meta.url === entryUrl) {
  startApiServer();
}
