import {
  fetchSpotifyPlayback,
  generateCodeChallenge,
  generateCodeVerifier,
  getSpotifyRedirectUri,
  parseSpotifyPlaybackPayload,
} from './spotifyAuth.ts';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

async function run() {
  // Mock localStorage for Node environment
  const mem = createMemoryStorage();
  (globalThis as any).localStorage = mem;

  // 1. PKCE verifier length and URL-safe character set
  const verifier = generateCodeVerifier(64);
  assert(verifier.length >= 43 && verifier.length <= 128, `Verifier length out of spec: ${verifier.length}`);
  assert(/^[A-Za-z0-9\-_]+$/.test(verifier), 'Verifier must be base64url encoded');

  // 2. PKCE S256 code challenge deterministic & URL-safe
  const challenge1 = await generateCodeChallenge(verifier);
  const challenge2 = await generateCodeChallenge(verifier);
  assert(challenge1 === challenge2, 'Code challenge must be deterministic for same verifier');
  assert(/^[A-Za-z0-9\-_]+$/.test(challenge1), 'Code challenge must be base64url encoded');
  assert(challenge1 !== verifier, 'Code challenge must be hashed, not plain verifier');

  // 3. Default production redirect URI fallback in Node
  const redirect = getSpotifyRedirectUri();
  assert(redirect === 'https://sixseven-dyd0.onrender.com/callback', `Unexpected redirect URI: ${redirect}`);

  // 4. Payload parser handles playing, paused, and empty payloads
  const parsed = parseSpotifyPlaybackPayload({
    is_playing: true,
    progress_ms: 42000,
    device: { name: 'DESKTOP-WINDOWS', type: 'Computer' },
    item: {
      id: 'track123',
      name: 'Blinding Lights',
      duration_ms: 200040,
      artists: [{ name: 'The Weeknd' }],
      album: { name: 'After Hours', images: [{ url: 'https://i.scdn.co/image/test.jpg' }] },
    },
  });
  assert(parsed !== null, 'Payload should parse valid track');
  assert(parsed!.title === 'Blinding Lights', 'Title mismatch');
  assert(parsed!.artist === 'The Weeknd', 'Artist mismatch');
  assert(parsed!.isPlaying === true, 'isPlaying mismatch');
  assert(parsed!.progressMs === 42000, 'progressMs mismatch');
  assert(parsed!.deviceName === 'DESKTOP-WINDOWS', 'deviceName mismatch');
  assert(parseSpotifyPlaybackPayload({}) === null, 'Empty payload should return null');

  // Seed valid non-expired token & required scopes for mocked API tests
  mem.setItem('aurasync_spotify_access_token', 'mock_access_token');
  mem.setItem('aurasync_spotify_expires_at', String(Date.now() + 600_000));
  mem.setItem('aurasync_spotify_scope', 'user-read-currently-playing user-read-playback-state');

  // 5. Mock 200 on /v1/me/player
  const res200 = await fetchSpotifyPlayback((async () => ({
    status: 200,
    json: async () => ({
      is_playing: false,
      progress_ms: 15000,
      device: { name: 'iPhone', type: 'Smartphone' },
      item: {
        id: 't2',
        name: 'Lose Control',
        duration_ms: 210000,
        artists: [{ name: 'Teddy Swims' }],
        album: { name: "I've Tried Everything But Therapy", images: [{ url: 'https://i.scdn.co/image/lc.jpg' }] },
      },
    }),
  })) as any);
  assert(res200.status === 'ok' && res200.playback?.title === 'Lose Control', '200 /me/player should parse');
  assert(res200.playback?.isPlaying === false, 'Paused state should be preserved');

  // 6. Mock 204 on /v1/me/player falling back to 200 on /v1/me/player/currently-playing
  let calls: string[] = [];
  const resFallback = await fetchSpotifyPlayback((async (url: string) => {
    calls.push(url);
    if (url.endsWith('/v1/me/player')) {
      return { status: 204 };
    }
    return {
      status: 200,
      json: async () => ({
        is_playing: true,
        progress_ms: 5000,
        item: {
          id: 't3',
          name: 'Starboy',
          duration_ms: 230000,
          artists: [{ name: 'The Weeknd' }, { name: 'Daft Punk' }],
          album: { name: 'Starboy', images: [{ url: 'https://i.scdn.co/image/sb.jpg' }] },
        },
      }),
    };
  }) as any);
  assert(calls.length === 2, 'Should fall back to /currently-playing on 204');
  assert(resFallback.status === 'ok' && resFallback.playback?.artist === 'The Weeknd, Daft Punk', 'Fallback should parse');

  // 7. Mock 204 on both -> idle
  const resIdle = await fetchSpotifyPlayback((async () => ({ status: 204 })) as any);
  assert(resIdle.status === 'idle', '204 on both endpoints should return idle');

  // 8. Mock 403 -> restricted
  const res403 = await fetchSpotifyPlayback((async () => ({ status: 403 })) as any);
  assert(res403.status === 'restricted', '403 should return restricted');

  // 9. Mock 429 with Retry-After -> rate_limited
  const res429 = await fetchSpotifyPlayback((async () => ({
    status: 429,
    headers: { get: (h: string) => (h.toLowerCase() === 'retry-after' ? '12' : null) },
  })) as any);
  assert(res429.status === 'rate_limited' && res429.retryAfterSec === 12, '429 should parse Retry-After');

  console.log('All spotifyAuth PKCE & mocked API unit tests passed!');
}

run();
