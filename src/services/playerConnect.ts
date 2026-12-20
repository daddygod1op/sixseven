import { DEFAULT_TRACK_AUDIO } from './audioEngine';

export interface SearchResultTrack {
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  previewUrl?: string;
  videoId?: string;
  durationMs: number;
  source?: string;
  kind?: 'song' | 'remix' | 'live' | 'cover' | 'instrumental' | 'album' | 'artist';
}

const AUDIUS_API = 'https://discoveryprovider.audius.co/v1';
const HISTORY_KEY = 'aurasync_search_history_v1';
const RESULT_CACHE_KEY = 'aurasync_unified_search_cache_v1';

export const TRENDING_SEARCHES = [
  'Shape of You',
  'Blinding Lights',
  'São Paulo',
  'Bexley .Road',
  'Tauba Tauba',
  'Starboy',
  'Levitating',
  'As It Was',
];

export const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80';

export const POPULAR_TRACKS: SearchResultTrack[] = [
  {
    title: 'Midnight City Lights',
    artist: 'AuraSync Ensemble',
    album: 'Neon Horizon',
    coverUrl: FALLBACK_COVER,
    previewUrl: DEFAULT_TRACK_AUDIO,
    durationMs: 184000,
    source: 'AuraSync Studio',
    kind: 'song',
  },
  {
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/6f/bc/e6/6fbce6c4-c38c-72d8-fd00-66cfff32f679/20UMGIM11048.rgb.jpg/600x600bb.jpg',
    previewUrl: '',
    durationMs: 200040,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'Levitating',
    artist: 'Dua Lipa',
    album: 'Future Nostalgia',
    coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/9a/d1/3d/9ad13d87-12a6-184a-e112-8b93a756f5d5/190295287993.jpg/600x600bb.jpg',
    previewUrl: '',
    durationMs: 203064,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'Starboy',
    artist: 'The Weeknd',
    album: 'Starboy',
    coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/85/d1/c0/85d1c0c5-1f90-23e8-848b-889c802b8e04/16UMGIM67863.rgb.jpg/600x600bb.jpg',
    previewUrl: '',
    durationMs: 230453,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'Flowers',
    artist: 'Miley Cyrus',
    album: 'Endless Summer Vacation',
    coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/6b/36/f4/6b36f41b-47ea-f570-c124-95b7183c8b28/196589844804.jpg/600x600bb.jpg',
    previewUrl: '',
    durationMs: 200600,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'As It Was',
    artist: 'Harry Styles',
    album: "Harry's House",
    coverUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/44/54/1e/44541e00-49f1-8242-3459-b6d415a0f085/196589056399.jpg/600x600bb.jpg',
    previewUrl: '',
    durationMs: 167303,
    source: 'Global Catalog',
    kind: 'song',
  },
];

// Fuzzy typo-correction helper for common queries
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export function suggestTypoCorrection(query: string): string | null {
  const q = query.trim().toLowerCase();
  if (!q || q.length < 3) return null;
  let best: string | null = null;
  let bestDist = Infinity;
  for (const term of TRENDING_SEARCHES) {
    const t = term.toLowerCase();
    if (t === q) return null;
    const dist = levenshtein(q, t);
    if (dist <= Math.max(2, Math.floor(t.length * 0.3)) && dist < bestDist) {
      bestDist = dist;
      best = term;
    }
  }
  return best;
}

export function getSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addSearchHistory(query: string) {
  const q = query.trim();
  if (!q) return;
  try {
    const next = [q, ...getSearchHistory().filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 10);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

export function clearSearchHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
}

function getApiBase(): string {
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http') && window.location.port !== '5173') {
    return '';
  }
  return 'http://localhost:4893';
}

function hasLocalBackend(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any).electronAPI) || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
}

function classifyTrackKind(title: string): SearchResultTrack['kind'] {
  const lower = title.toLowerCase();
  if (/\b(remix|rework|flip|edit)\b/.test(lower)) return 'remix';
  if (/\b(live|acoustic|session)\b/.test(lower)) return 'live';
  if (/\b(cover|tribute)\b/.test(lower)) return 'cover';
  if (/\b(instrumental|karaoke)\b/.test(lower)) return 'instrumental';
  return 'song';
}

export async function searchItunesCatalog(query: string, limit = 10): Promise<SearchResultTrack[]> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`
    );
    if (!res.ok) return [];
    const json = await res.json();
    if (!Array.isArray(json?.results)) return [];
    return json.results.map((item: any) => ({
      title: item.trackName || query,
      artist: item.artistName || 'Unknown Artist',
      album: item.collectionName || 'Single',
      coverUrl: item.artworkUrl100
        ? String(item.artworkUrl100).replace('100x100bb', '600x600bb')
        : FALLBACK_COVER,
      previewUrl: item.previewUrl || '',
      durationMs: item.trackTimeMillis || 180000,
      source: 'Apple / Global Catalog',
      kind: classifyTrackKind(item.trackName || ''),
    }));
  } catch (e) {
    console.warn('[PlayerConnect] iTunes search failed:', e);
    return [];
  }
}

export async function resolveTrackPlayback(track: SearchResultTrack): Promise<SearchResultTrack> {
  if (track.previewUrl) return track;
  if (track.title.toLowerCase() === 'midnight city lights') {
    return { ...track, previewUrl: DEFAULT_TRACK_AUDIO };
  }
  const hits = await searchItunesCatalog(`${track.title} ${track.artist}`, 5);
  const match =
    hits.find((h) => h.previewUrl && h.title.toLowerCase().includes(track.title.toLowerCase())) ||
    hits.find((h) => Boolean(h.previewUrl));
  if (match) {
    return {
      ...track,
      previewUrl: match.previewUrl,
      coverUrl: track.coverUrl || match.coverUrl,
      durationMs: track.durationMs || match.durationMs,
    };
  }
  return track;
}

export async function searchOnlineTrack(query: string): Promise<SearchResultTrack[]> {
  const q = query.trim();
  if (!q) return POPULAR_TRACKS;

  const cacheKey = q.toLowerCase();
  try {
    const rawCache = sessionStorage.getItem(RESULT_CACHE_KEY);
    const cache = rawCache ? JSON.parse(rawCache) : {};
    if (Array.isArray(cache[cacheKey]) && cache[cacheKey].length > 0) {
      return cache[cacheKey];
    }
  } catch {
    // Ignore
  }

  const results: SearchResultTrack[] = [];

  // 1. Unified Backend Search (only when running in Electron / local backend)
  if (hasLocalBackend()) {
    try {
      const res = await fetch(`${getApiBase()}/api/unified-search?q=${encodeURIComponent(q)}`);
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const unified = await res.json();
        if (Array.isArray(unified) && unified.length > 0) {
          results.push(...unified);
        }
      }
    } catch (e) {
      console.warn('[PlayerConnect] Unified search fallback:', e);
    }

    // 2. Electron IPC Global iTunes fallback
    if (results.length === 0) {
      try {
        if (typeof window !== 'undefined' && (window as any).electronAPI?.searchSongs) {
          const globalHits = await (window as any).electronAPI.searchSongs(q);
          if (Array.isArray(globalHits) && globalHits.length > 0) {
            results.push(...globalHits);
          }
        }
      } catch (e) {
        console.warn('[PlayerConnect] Global IPC search failed:', e);
      }
    }
  }

  // 3. Official Global Catalog (CORS-enabled iTunes Search API) — returns real studio tracks & artwork
  if (results.length < 4) {
    const itunesHits = await searchItunesCatalog(q, 10);
    results.push(...itunesHits);
  }

  // 4. Audius MP3 catalog fallback / supplement (only if needed)
  if (results.length < 4) {
    try {
      const res = await fetch(`${AUDIUS_API}/tracks/search?query=${encodeURIComponent(q)}&limit=6`);
      if (res.ok) {
        const json = await res.json();
        if (json.data && json.data.length > 0) {
          results.push(
            ...json.data.map((t: any) => ({
              title: t.title || q,
              artist: t.user?.name || 'Unknown Artist',
              album: t.genre || 'Single',
              coverUrl:
                t.artwork?.['480x480'] ||
                t.artwork?.['150x150'] ||
                FALLBACK_COVER,
              previewUrl: `${AUDIUS_API}/tracks/${t.id}/stream`,
              durationMs: (t.duration || 180) * 1000,
              source: 'Audius',
              kind: classifyTrackKind(t.title || ''),
            }))
          );
        }
      }
    } catch (e) {
      console.warn('[PlayerConnect] Audius search failed:', e);
    }
  }

  if (results.length > 0) {
    try {
      const rawCache = sessionStorage.getItem(RESULT_CACHE_KEY);
      const cache = rawCache ? JSON.parse(rawCache) : {};
      cache[cacheKey] = results;
      sessionStorage.setItem(RESULT_CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore
    }
    return results;
  }

  return POPULAR_TRACKS.filter(
    (t) => t.title.toLowerCase().includes(cacheKey) || t.artist.toLowerCase().includes(cacheKey)
  );
}
