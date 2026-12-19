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

export const POPULAR_TRACKS: SearchResultTrack[] = [
  {
    title: 'Midnight City Lights',
    artist: 'AuraSync Ensemble',
    album: 'Neon Horizon',
    coverUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80',
    previewUrl: '',
    durationMs: 184000,
    source: 'AuraSync Studio',
    kind: 'song',
  },
  {
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    coverUrl: 'https://audius-creator-1.theblueprint.xyz/content/01K2M4THEWN6EA8FQ95TQ3GFCE/480x480.jpg',
    previewUrl: '',
    durationMs: 155000,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'Levitating',
    artist: 'Dua Lipa',
    album: 'Future Nostalgia',
    coverUrl: 'https://audius-creator-8.theblueprint.xyz/content/QmUjrtTCmCaEfSRKeT7sgUUvHXLrjMwf4FqxaDrUoxD4wj/480x480.jpg',
    previewUrl: '',
    durationMs: 97000,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'Starboy',
    artist: 'The Weeknd',
    album: 'Starboy',
    coverUrl: 'https://audius-discovery-1.altego.net/content/baeaaaiqsebzcp43xwbyx6vwdqxptvz34mreczlts2dklbm2dmgc5j5prdn36e/480x480.jpg',
    previewUrl: '',
    durationMs: 195000,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'Flowers',
    artist: 'Miley Cyrus',
    album: 'Endless Summer Vacation',
    coverUrl: 'https://v.monophonic.digital/content/QmSuryJPx4178TsY8NkmH13fACHKBUz6Y7wA3FgC9mrMrX/480x480.jpg',
    previewUrl: '',
    durationMs: 168000,
    source: 'Global Catalog',
    kind: 'song',
  },
  {
    title: 'As It Was',
    artist: 'Harry Styles',
    album: "Harry's House",
    coverUrl: 'https://audius-content-8.figment.io/content/01HSJ6A4715BKK6NWFGXH6KY7F/480x480.jpg',
    previewUrl: '',
    durationMs: 165000,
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

  // 1. Unified Backend Search (YouTube Music + Global iTunes/Spotify Catalog)
  try {
    const res = await fetch(`${getApiBase()}/api/unified-search?q=${encodeURIComponent(q)}`);
    if (res.ok) {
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

  // 3. Audius MP3 catalog fallback / supplement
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
                'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80',
              previewUrl: `${AUDIUS_API}/tracks/${t.id}/stream`,
              durationMs: (t.duration || 180) * 1000,
              source: 'Audius',
              kind: 'song' as const,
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
