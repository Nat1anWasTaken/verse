// Spotify login with Authorization Code + PKCE: no client secret, no server.
// https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
const AUTH_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SCOPES = ['user-read-playback-state', 'user-modify-playback-state', 'user-read-currently-playing', 'user-read-private'];
const KEY = 'verse.spotify.auth';
const VERIFIER = 'verse.spotify.verifier';
const RETURN_QUERY = 'verse.spotify.returnQuery';
const CLIENT_ID = 'verse.spotify.clientId';

interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export const redirectUri = () => location.origin + location.pathname;

export function getClientId(): string {
  return localStorage.getItem(CLIENT_ID) || import.meta.env.VITE_SPOTIFY_CLIENT_ID || '';
}
export function setClientId(id: string) {
  if (id.trim()) localStorage.setItem(CLIENT_ID, id.trim());
  else localStorage.removeItem(CLIENT_ID);
}

const read = (): Tokens | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};
const write = (t: Tokens | null) => (t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY));

export const isLoggedIn = () => !!read()?.refreshToken;
export const logout = () => write(null);

function randomString(n: number) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => chars[b % chars.length]).join('');
}

async function challenge(verifier: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function login() {
  const clientId = getClientId();
  if (!clientId) throw new Error('Set a Spotify client ID first');
  const verifier = randomString(64);
  sessionStorage.setItem(VERIFIER, verifier);
  sessionStorage.setItem(RETURN_QUERY, location.search);
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: await challenge(verifier),
    scope: SCOPES.join(' '),
  });
  location.assign(`${AUTH_URL}?${params}`);
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: getClientId(), ...body }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error_description ?? json.error ?? `Spotify login failed (${res.status})`);
  const tokens: Tokens = {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? read()?.refreshToken ?? '',
    expiresAt: Date.now() + (json.expires_in - 60) * 1000,
  };
  write(tokens);
  return tokens;
}

/** Finish the redirect back from Spotify, if this page load is one. */
export async function handleRedirect(): Promise<string | null> {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  const error = params.get('error');
  if (!code && !error) return null;
  // Spotify only returns to the bare redirect URI: put back the options (?lock) login started with.
  history.replaceState(null, '', redirectUri() + (sessionStorage.getItem(RETURN_QUERY) ?? ''));
  sessionStorage.removeItem(RETURN_QUERY);
  if (error) return error === 'access_denied' ? 'Spotify login was cancelled.' : error;
  const verifier = sessionStorage.getItem(VERIFIER);
  sessionStorage.removeItem(VERIFIER);
  if (!verifier) return 'Login expired, try again.';
  try {
    await tokenRequest({ grant_type: 'authorization_code', code: code!, redirect_uri: redirectUri(), code_verifier: verifier });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

let refreshing: Promise<Tokens> | null = null;

/** A valid access token, refreshed when needed. */
export async function accessToken(force = false): Promise<string> {
  const t = read();
  if (!t) throw new Error('Not logged in');
  if (!force && Date.now() < t.expiresAt) return t.accessToken;
  refreshing ??= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refreshToken }).finally(() => (refreshing = null));
  try {
    return (await refreshing).accessToken;
  } catch (e) {
    write(null);
    throw e;
  }
}
