/**
 * Tests for the ClipCraft accounts API (server/index.mjs).
 *
 * Canonical run: `node --test server/` (or `node --test server/index.test.mjs`).
 * Every run starts the real server as a child process on an ephemeral port
 * with a temporary DATA_DIR, exercises it over fetch, restarts it against the
 * same directory, and cleans up.
 *
 * The app also runs Vitest (`npm test`), whose default glob picks up this file.
 * Under Vitest this file registers one Vitest test that runs the node:test
 * suite in a child process, so both test commands stay green.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEST_PATH = fileURLToPath(import.meta.url);
const SERVER_PATH = join(dirname(TEST_PATH), 'index.mjs');
const UNDER_VITEST = Boolean(process.env.VITEST);
const nodeTest = UNDER_VITEST ? null : (await import('node:test')).default;

const PASSWORD = 'correct horse battery staple';
const BOB_PASSWORD = 'bob-password-123';
const COUPON_PATTERN = /^CLIP10-[A-Z0-9]{6}$/;
const STARTUP_PATTERN = /listening on http:\/\/[^\s]+:(\d+)/;

function startServer(dataDir) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [SERVER_PATH], {
      env: { ...process.env, PORT: '0', DATA_DIR: dataDir },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdout.off('data', onStdout);
      child.stderr.off('data', onStderr);
      child.off('exit', onExit);
      child.off('error', onError);
      if (error) {
        child.kill('SIGKILL');
        rejectPromise(error);
        return;
      }
      resolvePromise(value);
    };

    const onStdout = (chunk) => {
      stdout += chunk;
      const match = stdout.match(STARTUP_PATTERN);
      if (match) {
        finish(null, { child, baseUrl: `http://127.0.0.1:${match[1]}` });
      }
    };
    const onStderr = (chunk) => {
      stderr += chunk;
    };
    const onExit = (code, signal) => {
      finish(
        new Error(`server exited before it was ready (code ${code}, signal ${signal})\n${stderr}`),
      );
    };
    const onError = (error) => {
      finish(new Error(`could not start server: ${error.message}`));
    };

    const timer = setTimeout(() => {
      finish(new Error(`server did not start within 15s\n${stderr}`));
    }, 15_000);

    child.stdout.on('data', onStdout);
    child.stderr.on('data', onStderr);
    child.on('exit', onExit);
    child.on('error', onError);
  });
}

function waitForExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);

  return new Promise((resolveExit) => {
    const finish = (exited) => {
      clearTimeout(timer);
      child.off('exit', onExit);
      resolveExit(exited);
    };
    const onExit = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    timer.unref?.();
    child.once('exit', onExit);
  });
}

async function stopServer(server) {
  if (!server || !server.child) return;
  const { child } = server;
  if (child.exitCode !== null || child.signalCode !== null) return;

  child.kill('SIGTERM');
  if (await waitForExit(child, 5000)) return;

  child.kill('SIGKILL');
  await waitForExit(child, 5000);
}

async function request(baseUrl, path, options = {}) {
  const { method = 'GET', body, cookie, headers = {} } = options;
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    redirect: 'manual',
  });

  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }

  const setCookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : response.headers.get('set-cookie')
        ? [response.headers.get('set-cookie')]
        : [];

  return { response, status: response.status, text, json, setCookies };
}

function sessionSetCookie(setCookies) {
  const raw = setCookies.find((value) => value.startsWith('cc_session='));
  assert.ok(raw, 'expected a cc_session Set-Cookie header');
  return raw;
}

function cookiePair(setCookie) {
  return setCookie.split(';')[0];
}

function runNodeTestSuite() {
  return new Promise((resolveRun) => {
    const child = spawn(process.execPath, ['--test', TEST_PATH], {
      env: { ...process.env, VITEST: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let output = '';
    const collect = (chunk) => {
      output += chunk;
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', (error) => resolveRun({ code: -1, output: `${output}\n${error.message}` }));
    child.on('exit', (code, signal) => resolveRun({ code: signal ? -1 : code, output }));
  });
}

function defineNodeTests() {
  nodeTest('email + password accounts API', async (t) => {
    const dataDir = await mkdtemp(join(tmpdir(), 'clipcraft-api-test-'));
    // Best-effort backstop in case the runner ends the process before the
    // asynchronous after hook finishes.
    const removeDataDir = () => {
      try {
        rmSync(dataDir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    };
    process.once('exit', removeDataDir);
    let server = null;

    t.after(async () => {
      await stopServer(server);
      await rm(dataDir, { recursive: true, force: true });
      process.off('exit', removeDataDir);
    });

    await t.test('signup, login, sessions, persistence and restart', async () => {
      server = await startServer(dataDir);

      // Signup normalises the email, sets a cookie and issues a unique coupon.
      const signup = await request(server.baseUrl, '/api/signup', {
        method: 'POST',
        body: { email: '  Alice@Example.COM ', password: PASSWORD },
      });
      assert.equal(signup.status, 201);
      assert.equal(signup.json.user.email, 'alice@example.com');
      assert.match(signup.json.user.coupon, COUPON_PATTERN);
      const aliceCoupon = signup.json.user.coupon;

      const signupSetCookie = sessionSetCookie(signup.setCookies);
      assert.match(signupSetCookie, /HttpOnly/);
      assert.match(signupSetCookie, /SameSite=Lax/);
      assert.match(signupSetCookie, /Path=\//);
      assert.match(signupSetCookie, /Max-Age=2592000/);
      assert.doesNotMatch(signupSetCookie, /;\s*Secure/);
      const signupCookie = cookiePair(signupSetCookie);
      assert.match(signupCookie, /^cc_session=[0-9a-f]{64}$/);
      assert.equal(signup.text.includes(PASSWORD), false);
      assert.equal(signup.text.includes('hash'), false);

      // The same email cannot sign up twice, in any casing.
      const duplicate = await request(server.baseUrl, '/api/signup', {
        method: 'POST',
        body: { email: 'ALICE@example.com', password: 'another password' },
      });
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.json.error, 'email already registered');

      // Passwords shorter than 8 characters and malformed emails are rejected.
      const shortPassword = await request(server.baseUrl, '/api/signup', {
        method: 'POST',
        body: { email: 'short@example.com', password: '1234567' },
      });
      assert.equal(shortPassword.status, 400);
      assert.match(shortPassword.json.error, /at least 8/);

      const badEmail = await request(server.baseUrl, '/api/signup', {
        method: 'POST',
        body: { email: 'not-an-email', password: PASSWORD },
      });
      assert.equal(badEmail.status, 400);
      assert.equal(badEmail.json.error, 'invalid email');

      // Unknown email and wrong password answer identically.
      const wrongPassword = await request(server.baseUrl, '/api/login', {
        method: 'POST',
        body: { email: 'alice@example.com', password: 'wrong password' },
      });
      assert.equal(wrongPassword.status, 401);

      const unknownEmail = await request(server.baseUrl, '/api/login', {
        method: 'POST',
        body: { email: 'nobody@example.com', password: PASSWORD },
      });
      assert.equal(unknownEmail.status, 401);
      assert.equal(unknownEmail.json.error, wrongPassword.json.error);

      // Correct credentials log in and return the same coupon.
      const login = await request(server.baseUrl, '/api/login', {
        method: 'POST',
        body: { email: 'ALICE@example.com', password: PASSWORD },
      });
      assert.equal(login.status, 200);
      assert.equal(login.json.user.email, 'alice@example.com');
      assert.equal(login.json.user.coupon, aliceCoupon);
      const loginCookie = cookiePair(sessionSetCookie(login.setCookies));
      assert.match(loginCookie, /^cc_session=[0-9a-f]{64}$/);

      // /api/me is authenticated by the cookie only.
      const me = await request(server.baseUrl, '/api/me', { cookie: loginCookie });
      assert.equal(me.status, 200);
      assert.deepEqual(me.json, { user: { email: 'alice@example.com', coupon: aliceCoupon } });

      const anonymous = await request(server.baseUrl, '/api/me');
      assert.equal(anonymous.status, 401);
      assert.deepEqual(anonymous.json, { user: null });

      const bogusCookie = await request(server.baseUrl, '/api/me', {
        cookie: 'cc_session=not-a-real-session',
      });
      assert.equal(bogusCookie.status, 401);
      assert.deepEqual(bogusCookie.json, { user: null });

      // Logout clears the cookie and deletes the server-side session.
      const logout = await request(server.baseUrl, '/api/logout', {
        method: 'POST',
        cookie: loginCookie,
      });
      assert.equal(logout.status, 204);
      assert.equal(logout.text, '');
      const clearSetCookie = sessionSetCookie(logout.setCookies);
      assert.match(clearSetCookie, /^cc_session=;/);
      assert.match(clearSetCookie, /Max-Age=0/);

      const afterLogout = await request(server.baseUrl, '/api/me', { cookie: loginCookie });
      assert.equal(afterLogout.status, 401);
      assert.deepEqual(afterLogout.json, { user: null });

      // A second account gets its own coupon.
      const bob = await request(server.baseUrl, '/api/signup', {
        method: 'POST',
        body: { email: 'bob@example.com', password: BOB_PASSWORD },
      });
      assert.equal(bob.status, 201);
      assert.equal(bob.json.user.email, 'bob@example.com');
      assert.match(bob.json.user.coupon, COUPON_PATTERN);
      assert.notEqual(bob.json.user.coupon, aliceCoupon);

      // On disk: the account and coupon are stored, the plain password is not.
      const usersRaw = await readFile(join(dataDir, 'users.json'), 'utf8');
      const users = JSON.parse(usersRaw);
      assert.equal(users['alice@example.com'].email, 'alice@example.com');
      assert.equal(users['alice@example.com'].coupon, aliceCoupon);
      assert.equal(users['bob@example.com'].coupon, bob.json.user.coupon);
      assert.equal(usersRaw.includes(PASSWORD), false);
      assert.equal(usersRaw.includes(BOB_PASSWORD), false);

      // Rate limiting: 10 attempts per IP per minute, then 429.
      const spoofedIp = { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' };
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const limited = await request(server.baseUrl, '/api/login', {
          method: 'POST',
          body: 'this is not json',
          headers: spoofedIp,
        });
        assert.equal(limited.status, 400);
      }
      const rateLimited = await request(server.baseUrl, '/api/login', {
        method: 'POST',
        body: 'this is not json',
        headers: spoofedIp,
      });
      assert.equal(rateLimited.status, 429);
      assert.equal(typeof rateLimited.json.error, 'string');

      // Unknown routes and malformed bodies get JSON errors.
      const notFound = await request(server.baseUrl, '/api/does-not-exist');
      assert.equal(notFound.status, 404);
      assert.equal(typeof notFound.json.error, 'string');

      const malformed = await request(server.baseUrl, '/api/signup', {
        method: 'POST',
        body: '{oops',
        headers: { 'x-forwarded-for': '198.51.100.4' },
      });
      assert.equal(malformed.status, 400);
      assert.equal(malformed.json.error, 'invalid JSON body');

      // Restart the server against the same DATA_DIR: the account still works
      // and the session created before the restart is still valid.
      await stopServer(server);
      server = await startServer(dataDir);

      const restartedMe = await request(server.baseUrl, '/api/me', { cookie: signupCookie });
      assert.equal(restartedMe.status, 200);
      assert.equal(restartedMe.json.user.email, 'alice@example.com');
      assert.equal(restartedMe.json.user.coupon, aliceCoupon);

      const relogin = await request(server.baseUrl, '/api/login', {
        method: 'POST',
        body: { email: 'alice@example.com', password: PASSWORD },
      });
      assert.equal(relogin.status, 200);
      assert.equal(relogin.json.user.email, 'alice@example.com');
      assert.equal(relogin.json.user.coupon, aliceCoupon);

      const reloginCookie = cookiePair(sessionSetCookie(relogin.setCookies));
      const meAfterRestart = await request(server.baseUrl, '/api/me', { cookie: reloginCookie });
      assert.equal(meAfterRestart.status, 200);
      assert.deepEqual(meAfterRestart.json, {
        user: { email: 'alice@example.com', coupon: aliceCoupon },
      });

      // A wrong password is still rejected after the restart.
      const stillWrong = await request(server.baseUrl, '/api/login', {
        method: 'POST',
        body: { email: 'alice@example.com', password: 'still the wrong password' },
      });
      assert.equal(stillWrong.status, 401);
    });
  });
}

if (UNDER_VITEST) {
  const { test: vitestTest } = await import('vitest');
  vitestTest(
    'server API suite passes with node --test',
    async () => {
      const result = await runNodeTestSuite();
      assert.equal(result.code, 0, result.output);
    },
    30_000,
  );
} else {
  defineNodeTests();
}
