/**
 * The account endpoints. Every call sends the session cookie, so the server can
 * tell who is asking, and every failure becomes an Error carrying the server's
 * own wording so the UI can show it as it came back.
 */

export interface Account {
  email: string;
  /** The 10% coupon, e.g. CLIP10-AB12CD. */
  coupon: string;
}

interface Payload {
  user?: Account | null;
  error?: string;
}

function isAccount(value: unknown): value is Account {
  if (typeof value !== 'object' || value === null) return false;
  const { email, coupon } = value as Partial<Account>;
  return typeof email === 'string' && typeof coupon === 'string';
}

/** The JSON body, or an empty one when the reply was a 204 or not JSON at all. */
async function payloadOf(response: Response): Promise<Payload> {
  try {
    const data: unknown = await response.json();
    return typeof data === 'object' && data !== null ? (data as Payload) : {};
  } catch {
    return {};
  }
}

/** The server's message when there is one, a plain sentence when there is not. */
function failure(response: Response, body: Payload): Error {
  if (typeof body.error === 'string' && body.error.trim() !== '') return new Error(body.error);
  if (response.status === 429) return new Error('Too many attempts. Wait a minute and try again.');
  return new Error(`ClipCraft could not do that (${response.status}). Try again.`);
}

async function send(path: string, method: 'GET' | 'POST', body?: Record<string, string>): Promise<Response> {
  try {
    return await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach ClipCraft. Check your connection and try again.');
  }
}

function accountOf(body: Payload): Account {
  if (!isAccount(body.user)) throw new Error('The server sent an unexpected reply. Try again.');
  return body.user;
}

/** POST /api/signup: creates the account, signs it in and returns its coupon. */
export async function signUp(email: string, password: string): Promise<Account> {
  const response = await send('/signup', 'POST', { email, password });
  const body = await payloadOf(response);
  if (!response.ok) throw failure(response, body);
  return accountOf(body);
}

/** POST /api/login: returns the account behind these details. */
export async function signIn(email: string, password: string): Promise<Account> {
  const response = await send('/login', 'POST', { email, password });
  const body = await payloadOf(response);
  if (!response.ok) throw failure(response, body);
  return accountOf(body);
}

/** POST /api/logout: drops the session cookie. Nothing to return. */
export async function signOut(): Promise<void> {
  const response = await send('/logout', 'POST');
  if (!response.ok) throw failure(response, await payloadOf(response));
}

/** GET /api/me: the signed-in account, or null when nobody is signed in. */
export async function currentUser(): Promise<Account | null> {
  const response = await send('/me', 'GET');
  if (response.status === 401) return null;
  const body = await payloadOf(response);
  if (!response.ok) throw failure(response, body);
  return isAccount(body.user) ? body.user : null;
}
