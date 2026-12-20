// Official Spotify Authorization Code Flow with PKCE (Frontend-safe, no Client Secret)

const STORAGE_KEYS = {
  clientId: 'aurasync_spotify_client_id',
  verifier: 'aurasync_spotify_pkce_verifier',
  state: 'aurasync_spotify_oauth_state',
  accessToken: 'aurasync_spotify_access_token',
  refreshToken: 'aurasync_spotify_refresh_token',
  expiresAt: 'aurasync_spotify_expires_at',
  scope: 'aurasync_spotify_scope',
  profile: 'aurasync_spotify_profile',
};

export const REQUIRED_SPOTIFY_SCOPES = [
  'user-read-currently-playing',
  'user-read-playback-state',
];

const SPOTIFY_SCOPES = [
  ...REQUIRED_SPOTIFY_SCOPES,
  'user-modify-playback-state',
  'user-read-private',
].join(' ');

const DEFAULT_SPOTIFY_CLIENT_ID = 'a91e3e083c4c499ba5474251f09db68e';

export interface SpotifyProfile {
  id: string;
  display_name: string;
  product?: string; // 'premium' | 'free' | 'open'
  images?: { url: string }[];
}

export interface SpotifyPlaybackState {
  isPlaying: boolean;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  durationMs: number;
  progressMs: number;
  deviceName?: string;
  deviceType?: string;
  trackId?: string;
}

export type SpotifyPlaybackResultStatus =
  | 'ok'
  | 'idle'
  | 'unauthorized'
  | 'restricted'
  | 'rate_limited'
  | 'error';

export interface SpotifyPlaybackResult {
  status: SpotifyPlaybackResultStatus;
  playback?: SpotifyPlaybackState;
  message?: string;
  retryAfterSec?: number;
}

export function getSpotifyRedirectUri(): string {
  if (typeof window === 'undefined') return 'https://sixseven-dyd0.onrender.com/callback';
  return `${window.location.origin}/callback`;
}

export function getSpotifyClientId(): string {
  const envId = (import.meta as any).env?.VITE_SPOTIFY_CLIENT_ID;
  if (envId && String(envId).trim()) return String(envId).trim();
  try {
    return localStorage.getItem(STORAGE_KEYS.clientId)?.trim() || DEFAULT_SPOTIFY_CLIENT_ID;
  } catch {
    return DEFAULT_SPOTIFY_CLIENT_ID;
  }
}

export function setSpotifyClientId(clientId: string) {
  try {
    const clean = clientId.trim();
    if (clean) localStorage.setItem(STORAGE_KEYS.clientId, clean);
    else localStorage.removeItem(STORAGE_KEYS.clientId);
  } catch {}
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateCodeVerifier(length = 64): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function isSpotifyConnected(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEYS.accessToken) || localStorage.getItem(STORAGE_KEYS.refreshToken));
  } catch {
    return false;
  }
}

export function hasRequiredSpotifyScopes(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.scope);
    if (!raw) return true; // Older tokens without stored scope string will be verified by API response
    const granted = new Set(raw.split(/\s+/).filter(Boolean));
    return REQUIRED_SPOTIFY_SCOPES.every((s) => granted.has(s));
  } catch {
    return true;
  }
}

export function getStoredSpotifyProfile(): SpotifyProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.profile);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function disconnectSpotify() {
  try {
    localStorage.removeItem(STORAGE_KEYS.accessToken);
    localStorage.removeItem(STORAGE_KEYS.refreshToken);
    localStorage.removeItem(STORAGE_KEYS.expiresAt);
    localStorage.removeItem(STORAGE_KEYS.scope);
    localStorage.removeItem(STORAGE_KEYS.profile);
    localStorage.removeItem(STORAGE_KEYS.verifier);
    localStorage.removeItem(STORAGE_KEYS.state);
  } catch {}
}

export async function startSpotifyLogin(customClientId?: string): Promise<void> {
  if (customClientId !== undefined) {
    setSpotifyClientId(customClientId);
  }
  const clientId = getSpotifyClientId();
  if (!clientId) {
    throw new Error('Spotify Client ID is required. Enter your Spotify App Client ID first.');
  }

  const verifier = generateCodeVerifier();
  const challenge = await generateCodeChallenge(verifier);
  const state = generateCodeVerifier(16);

  localStorage.setItem(STORAGE_KEYS.verifier, verifier);
  localStorage.setItem(STORAGE_KEYS.state, state);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SPOTIFY_SCOPES,
    redirect_uri: getSpotifyRedirectUri(),
    state,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    show_dialog: 'true',
  });

  window.location.assign(`https://accounts.spotify.com/authorize?${params.toString()}`);
}

export async function handleSpotifyCallbackIfPresent(): Promise<{
  handled: boolean;
  success?: boolean;
  error?: string;
  profile?: SpotifyProfile | null;
}> {
  if (typeof window === 'undefined') return { handled: false };
  const url = new URL(window.location.href);
  if (url.pathname !== '/callback' && !url.searchParams.has('code') && !url.searchParams.has('error')) {
    return { handled: false };
  }

  const error = url.searchParams.get('error');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');

  window.history.replaceState({}, document.title, '/');

  if (error) {
    return { handled: true, success: false, error: `Spotify authorization denied: ${error}` };
  }
  if (!code) {
    return { handled: false };
  }

  const expectedState = localStorage.getItem(STORAGE_KEYS.state);
  const verifier = localStorage.getItem(STORAGE_KEYS.verifier);
  const clientId = getSpotifyClientId();

  if (expectedState && state !== expectedState) {
    return { handled: true, success: false, error: 'OAuth state mismatch. Please reconnect Spotify.' };
  }
  if (!verifier || !clientId) {
    return { handled: true, success: false, error: 'Missing PKCE verifier or Client ID. Please reconnect Spotify.' };
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getSpotifyRedirectUri(),
    code_verifier: verifier,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    return {
      handled: true,
      success: false,
      error: data.error_description || data.error || 'Failed to exchange Spotify authorization code.',
    };
  }

  storeTokens(data);
  localStorage.removeItem(STORAGE_KEYS.verifier);
  localStorage.removeItem(STORAGE_KEYS.state);

  const profile = await fetchSpotifyProfile();
  return { handled: true, success: true, profile };
}

function storeTokens(data: { access_token: string; refresh_token?: string; expires_in?: number; scope?: string }) {
  const expiresInMs = (data.expires_in || 3600) * 1000;
  localStorage.setItem(STORAGE_KEYS.accessToken, data.access_token);
  if (data.refresh_token) {
    localStorage.setItem(STORAGE_KEYS.refreshToken, data.refresh_token);
  }
  if (data.scope) {
    localStorage.setItem(STORAGE_KEYS.scope, data.scope);
  }
  localStorage.setItem(STORAGE_KEYS.expiresAt, String(Date.now() + expiresInMs - 30000));
}

export async function getValidSpotifyToken(): Promise<string | null> {
  const token = localStorage.getItem(STORAGE_KEYS.accessToken);
  const expiresAt = Number(localStorage.getItem(STORAGE_KEYS.expiresAt) || 0);
  if (token && Date.now() < expiresAt) {
    return token;
  }
  return await refreshSpotifyToken();
}

export async function refreshSpotifyToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(STORAGE_KEYS.refreshToken);
  const clientId = getSpotifyClientId();
  if (!refreshToken || !clientId) return null;

  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
    });
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      if (res.status === 400 || res.status === 401) {
        disconnectSpotify();
      }
      return null;
    }
    const data = await res.json();
    if (!data.access_token) return null;
    storeTokens(data);
    return data.access_token;
  } catch {
    return null;
  }
}

export async function fetchSpotifyProfile(): Promise<SpotifyProfile | null> {
  const token = await getValidSpotifyToken();
  if (!token) return null;
  try {
    const res = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const profile: SpotifyProfile = await res.json();
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    return profile;
  } catch {
    return null;
  }
}

export function parseSpotifyPlaybackPayload(data: any): SpotifyPlaybackState | null {
  const item = data?.item;
  if (!item || typeof item !== 'object') return null;

  const artists = Array.isArray(item.artists)
    ? item.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
    : item.show?.publisher || 'Unknown Artist';

  const coverUrl =
    item.album?.images?.[0]?.url ||
    item.images?.[0]?.url ||
    '';

  return {
    isPlaying: Boolean(data.is_playing),
    title: item.name || 'Unknown Track',
    artist: artists || 'Unknown Artist',
    album: item.album?.name || item.show?.name || 'Spotify',
    coverUrl,
    durationMs: Number(item.duration_ms) || 180000,
    progressMs: Number(data.progress_ms) || 0,
    deviceName: data.device?.name,
    deviceType: data.device?.type,
    trackId: item.id,
  };
}

export async function fetchSpotifyPlayback(
  fetcher: typeof fetch = fetch,
  retriedAfter401 = false
): Promise<SpotifyPlaybackResult> {
  const token = await getValidSpotifyToken();
  if (!token) {
    return { status: 'unauthorized', message: 'Spotify Session Expired — please reconnect Spotify.' };
  }

  if (!hasRequiredSpotifyScopes()) {
    return {
      status: 'restricted',
      message: 'Spotify permissions missing (user-read-playback-state). Please disconnect and reconnect Spotify.',
    };
  }

  const headers = { Authorization: `Bearer ${token}` };

  try {
    // 1. Primary endpoint: GET /v1/me/player (includes device + playback state)
    let res = await fetcher('https://api.spotify.com/v1/me/player', { headers });

    if (res.status === 401 && !retriedAfter401) {
      const refreshed = await refreshSpotifyToken();
      if (!refreshed) {
        return { status: 'unauthorized', message: 'Spotify Session Expired — please reconnect Spotify.' };
      }
      return fetchSpotifyPlayback(fetcher, true);
    }

    if (res.status === 429) {
      const retryAfter = Number(res.headers?.get?.('Retry-After')) || 10;
      return {
        status: 'rate_limited',
        retryAfterSec: retryAfter,
        message: `Spotify API Rate Limited — retrying in ${retryAfter}s.`,
      };
    }

    if (res.status === 403) {
      return {
        status: 'restricted',
        message: 'Spotify Access Restricted — check Development Mode user allowlist or reauthorize permissions.',
      };
    }

    if (res.status === 200) {
      const data = await res.json();
      const parsed = parseSpotifyPlaybackPayload(data);
      if (parsed) {
        return { status: 'ok', playback: parsed };
      }
    }

    // 2. Fallback endpoint: GET /v1/me/player/currently-playing (handles cases where /v1/me/player returns 204 or omits item)
    if (res.status === 204 || res.status === 200) {
      res = await fetcher('https://api.spotify.com/v1/me/player/currently-playing', { headers });
      if (res.status === 429) {
        const retryAfter = Number(res.headers?.get?.('Retry-After')) || 10;
        return {
          status: 'rate_limited',
          retryAfterSec: retryAfter,
          message: `Spotify API Rate Limited — retrying in ${retryAfter}s.`,
        };
      }
      if (res.status === 200) {
        const data = await res.json();
        const parsed = parseSpotifyPlaybackPayload(data);
        if (parsed) {
          return { status: 'ok', playback: parsed };
        }
      }
      if (res.status === 204 || res.status === 200) {
        return {
          status: 'idle',
          message: 'No Active Spotify Playback — start playing a track in Spotify Desktop or Mobile.',
        };
      }
    }

    return { status: 'error', message: `Spotify API returned HTTP ${res.status}.` };
  } catch (err: any) {
    return { status: 'error', message: err?.message || 'Network error reaching Spotify API.' };
  }
}

export async function sendSpotifyPlaybackCommand(
  command: 'play' | 'pause' | 'next' | 'previous' | 'seek' | 'volume',
  value?: number
): Promise<{ ok: boolean; error?: string }> {
  const token = await getValidSpotifyToken();
  if (!token) return { ok: false, error: 'Spotify Session Expired — please reconnect Spotify.' };

  let method = 'POST';
  let endpoint = '';
  if (command === 'play') {
    method = 'PUT';
    endpoint = 'https://api.spotify.com/v1/me/player/play';
  } else if (command === 'pause') {
    method = 'PUT';
    endpoint = 'https://api.spotify.com/v1/me/player/pause';
  } else if (command === 'next') {
    endpoint = 'https://api.spotify.com/v1/me/player/next';
  } else if (command === 'previous') {
    endpoint = 'https://api.spotify.com/v1/me/player/previous';
  } else if (command === 'seek') {
    method = 'PUT';
    endpoint = `https://api.spotify.com/v1/me/player/seek?position_ms=${Math.max(0, Math.round(value || 0))}`;
  } else if (command === 'volume') {
    method = 'PUT';
    endpoint = `https://api.spotify.com/v1/me/player/volume?volume_percent=${Math.max(0, Math.min(100, Math.round(value || 0)))}`;
  }

  try {
    const res = await fetch(endpoint, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 204 || res.ok) return { ok: true };
    if (res.status === 403) {
      return { ok: false, error: 'Spotify Premium is required to control playback remotely.' };
    }
    if (res.status === 404) {
      return { ok: false, error: 'No active Spotify device found.' };
    }
    if (res.status === 429) {
      return { ok: false, error: 'Spotify API Rate Limited — please wait a few seconds.' };
    }
    return { ok: false, error: `Spotify command failed (HTTP ${res.status}).` };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error.' };
  }
}
