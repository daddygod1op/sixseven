import { LyricLine, LyricWord, LyricsData } from '../types';

// Sample built-in tracks with authentic word-level timings for offline & instant style previews
export const SAMPLE_TRACKS: Record<string, { title: string; artist: string; album: string; durationMs: number; lyrics: LyricsData }> = {
  sample_synthwave: {
    title: 'Midnight City Lights',
    artist: 'AuraSync Ensemble',
    album: 'Neon Horizon',
    durationMs: 184000,
    lyrics: {
      trackName: 'Midnight City Lights',
      artistName: 'AuraSync Ensemble',
      isWordLevel: true,
      source: 'AuraSync Master License',
      lines: [
        {
          startTimeMs: 1000,
          endTimeMs: 4500,
          text: 'The city breathes in neon glow',
          words: [
            { word: 'The', startTimeMs: 1000, endTimeMs: 1400 },
            { word: 'city', startTimeMs: 1400, endTimeMs: 2000 },
            { word: 'breathes', startTimeMs: 2000, endTimeMs: 2800 },
            { word: 'in', startTimeMs: 2800, endTimeMs: 3200 },
            { word: 'neon', startTimeMs: 3200, endTimeMs: 3800 },
            { word: 'glow', startTimeMs: 3800, endTimeMs: 4500 },
          ],
        },
        {
          startTimeMs: 4800,
          endTimeMs: 8200,
          text: 'Rhythm pulses through the streets below',
          words: [
            { word: 'Rhythm', startTimeMs: 4800, endTimeMs: 5400 },
            { word: 'pulses', startTimeMs: 5400, endTimeMs: 6100 },
            { word: 'through', startTimeMs: 6100, endTimeMs: 6600 },
            { word: 'the', startTimeMs: 6600, endTimeMs: 6900 },
            { word: 'streets', startTimeMs: 6900, endTimeMs: 7600 },
            { word: 'below', startTimeMs: 7600, endTimeMs: 8200 },
          ],
        },
        {
          startTimeMs: 8500,
          endTimeMs: 12000,
          text: 'Every heartbeat matching the sound',
          words: [
            { word: 'Every', startTimeMs: 8500, endTimeMs: 9100 },
            { word: 'heartbeat', startTimeMs: 9100, endTimeMs: 9900 },
            { word: 'matching', startTimeMs: 9900, endTimeMs: 10700 },
            { word: 'the', startTimeMs: 10700, endTimeMs: 11100 },
            { word: 'sound', startTimeMs: 11100, endTimeMs: 12000 },
          ],
        },
        {
          startTimeMs: 12300,
          endTimeMs: 16500,
          text: 'Electric dreams where we are found',
          words: [
            { word: 'Electric', startTimeMs: 12300, endTimeMs: 13200 },
            { word: 'dreams', startTimeMs: 13200, endTimeMs: 14200 },
            { word: 'where', startTimeMs: 14200, endTimeMs: 14700 },
            { word: 'we', startTimeMs: 14700, endTimeMs: 15100 },
            { word: 'are', startTimeMs: 15100, endTimeMs: 15500 },
            { word: 'found', startTimeMs: 15500, endTimeMs: 16500 },
          ],
        },
        {
          startTimeMs: 17000,
          endTimeMs: 21500,
          text: 'Shining stars across the velvet sky',
          words: [
            { word: 'Shining', startTimeMs: 17000, endTimeMs: 17800 },
            { word: 'stars', startTimeMs: 17800, endTimeMs: 18700 },
            { word: 'across', startTimeMs: 18700, endTimeMs: 19500 },
            { word: 'the', startTimeMs: 19500, endTimeMs: 19900 },
            { word: 'velvet', startTimeMs: 19900, endTimeMs: 20600 },
            { word: 'sky', startTimeMs: 20600, endTimeMs: 21500 },
          ],
        },
        {
          startTimeMs: 22000,
          endTimeMs: 27000,
          text: 'Hold the frequency and never say goodbye',
          words: [
            { word: 'Hold', startTimeMs: 22000, endTimeMs: 22600 },
            { word: 'the', startTimeMs: 22600, endTimeMs: 23000 },
            { word: 'frequency', startTimeMs: 23000, endTimeMs: 24200 },
            { word: 'and', startTimeMs: 24200, endTimeMs: 24600 },
            { word: 'never', startTimeMs: 24600, endTimeMs: 25400 },
            { word: 'say', startTimeMs: 25400, endTimeMs: 25900 },
            { word: 'goodbye', startTimeMs: 25900, endTimeMs: 27000 },
          ],
        },
      ],
    },
  },
};

const cache = new Map<string, LyricsData>();

function parseTimeToMs(timeStr: string): number {
  const parts = timeStr.trim().split(':');
  if (parts.length === 2) {
    const mins = parseFloat(parts[0]);
    const secs = parseFloat(parts[1]);
    return Math.round((mins * 60 + secs) * 1000);
  }
  return 0;
}

// Parses Enhanced LRC formats containing syllable/word timestamps: [00:12.30] <00:12.30>Hello <00:12.80>world
export function parseEnhancedLrc(lrcText: string, trackName: string, artistName: string): LyricsData {
  const lines: LyricLine[] = [];
  const rawLines = lrcText.split('\n');
  let hasWordLevel = false;

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i].trim();
    if (!raw) continue;

    // Line timestamp match: [00:12.34]
    const lineTimeMatch = raw.match(/^\[(\d{2}:\d{2}\.\d{2,3})\](.*)/);
    if (!lineTimeMatch) continue;

    const startTimeMs = parseTimeToMs(lineTimeMatch[1]);
    const content = lineTimeMatch[2].trim();

    // Word timestamp check: <00:12.34>word
    const wordMatches = Array.from(content.matchAll(/<(\d{2}:\d{2}\.\d{2,3})>([^<]+)/g));

    if (wordMatches.length > 0) {
      hasWordLevel = true;
      const words: LyricWord[] = [];
      let fullText = '';

      for (let j = 0; j < wordMatches.length; j++) {
        const wStartMs = parseTimeToMs(wordMatches[j][1]);
        const wText = wordMatches[j][2].trim();
        const nextMatch = wordMatches[j + 1];
        const wEndMs = nextMatch ? parseTimeToMs(nextMatch[1]) : wStartMs + 800;

        words.push({
          word: wText,
          startTimeMs: wStartMs,
          endTimeMs: wEndMs,
        });
        fullText += (j > 0 ? ' ' : '') + wText;
      }

      const lineEndMs = words.length > 0 ? words[words.length - 1].endTimeMs + 300 : startTimeMs + 3000;

      lines.push({
        startTimeMs,
        endTimeMs: lineEndMs,
        text: fullText || content,
        words,
      });
    } else {
      // Standard LRC line without syllable timing
      lines.push({
        startTimeMs,
        endTimeMs: startTimeMs + 3500, // estimated line end until next line
        text: content,
      });
    }
  }

  // Adjust line end times to next line start times if adjacent
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].endTimeMs > lines[i + 1].startTimeMs) {
      lines[i].endTimeMs = lines[i + 1].startTimeMs;
      if (lines[i].words && lines[i].words!.length > 0) {
        const lastWord = lines[i].words![lines[i].words!.length - 1];
        if (lastWord.endTimeMs > lines[i].endTimeMs) {
          lastWord.endTimeMs = lines[i].endTimeMs;
        }
      }
    }
  }

  return {
    trackName,
    artistName,
    isWordLevel: hasWordLevel,
    lines,
    source: hasWordLevel ? 'LRCLIB Enhanced (Word-Level Timestamps)' : 'LRCLIB (Line-Level Timestamps)',
  };
}

function cleanTrackTitle(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\|.*$/g, '')
    .replace(/\s*-\s*(remix|cover|parody|live|acoustic|edit|version|remaster(?:ed)?).*$/i, '')
    .replace(/\s*(ft\.|feat\.).*$/i, '')
    .trim();
}

function extractPrimaryArtist(raw: string): string {
  const cleaned = cleanTrackTitle(raw);
  const first = cleaned.split(/[,&x×]/i)[0] || cleaned;
  return first.trim();
}

function buildEstimatedLyricsFromPlain(
  plainText: string,
  trackName: string,
  artistName: string,
  durationMs: number = 180000,
  sourceLabel: string = 'Estimated Line Sync'
): LyricsData {
  const rawLines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[.*\]$/.test(l));

  const safeDuration = Math.max(30000, durationMs);
  const startOffset = 2000;
  const usableSpan = Math.max(10000, safeDuration - startOffset - 2000);
  const step = rawLines.length > 0 ? usableSpan / rawLines.length : usableSpan;

  const lines: LyricLine[] = rawLines.map((text, idx) => ({
    startTimeMs: Math.round(startOffset + idx * step),
    endTimeMs: Math.round(startOffset + (idx + 1) * step),
    text,
  }));

  return {
    trackName,
    artistName,
    isWordLevel: false,
    isUnsynced: true,
    lines,
    source: sourceLabel,
  };
}

function pickBestLrclibMatch(
  results: any[],
  targetTitle: string,
  targetArtist: string,
  durationMs?: number
): any | null {
  const normTitle = targetTitle.toLowerCase();
  const normArtist = targetArtist.toLowerCase();
  const targetSec = durationMs && durationMs > 0 ? durationMs / 1000 : null;

  let best: any = null;
  let bestScore = -1;

  for (const r of results) {
    if (!r.syncedLyrics && !r.plainLyrics) continue;
    const rTitle = (r.trackName || '').toLowerCase();
    const rArtist = (r.artistName || '').toLowerCase();

    let score = 0;
    if (r.syncedLyrics) score += 50;
    else if (r.plainLyrics) score += 15;

    if (rArtist === normArtist) score += 45;
    else if (normArtist && (rArtist.includes(normArtist) || normArtist.includes(rArtist))) score += 35;

    if (rTitle === normTitle) score += 35;
    else if (normTitle && (rTitle.includes(normTitle) || normTitle.includes(rTitle))) score += 20;

    if (targetSec && r.duration) {
      const diff = Math.abs(r.duration - targetSec);
      if (diff <= 5) score += 25;
      else if (diff <= 12) score += 10;
      else if (diff > 30) score -= 35;
    }

    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }

  // Require at least a reasonable artist or title + sync match so wrong songs aren't shown
  return bestScore >= 60 ? best : null;
}

export async function fetchLyrics(
  trackName: string,
  artistName: string,
  albumName?: string,
  durationMs?: number,
  signal?: AbortSignal
): Promise<LyricsData> {
  const key = `${trackName.toLowerCase()}::${artistName.toLowerCase()}`;
  if (cache.has(key)) {
    return cache.get(key)!;
  }

  // Check built-in sample track
  if (trackName.toLowerCase().includes('midnight city') || trackName.toLowerCase().includes('sample')) {
    const sample = SAMPLE_TRACKS.sample_synthwave.lyrics;
    cache.set(key, sample);
    return sample;
  }

  const cleanedTitle = cleanTrackTitle(trackName) || trackName;
  const primaryArtist = extractPrimaryArtist(artistName) || artistName;

  // 1. Exact LRCLIB lookup (using primary artist so multi-artist strings don't 404)
  try {
    const params = new URLSearchParams({
      track_name: cleanedTitle,
      artist_name: primaryArtist,
    });
    if (albumName) params.append('album_name', albumName);
    if (durationMs && durationMs > 0) {
      params.append('duration', Math.round(durationMs / 1000).toString());
    }

    const response = await fetch(`https://lrclib.net/api/get?${params.toString()}`, { signal });
    if (response.ok) {
      const data = await response.json();
      if (data.syncedLyrics) {
        const parsed = parseEnhancedLrc(data.syncedLyrics, trackName, artistName);
        cache.set(key, parsed);
        return parsed;
      }
      if (data.plainLyrics) {
        const estimated = buildEstimatedLyricsFromPlain(
          data.plainLyrics,
          trackName,
          artistName,
          durationMs,
          'LRCLIB (Estimated Line Sync)'
        );
        cache.set(key, estimated);
        return estimated;
      }
    }
  } catch (err) {
    console.warn('[LyricsService] Exact LRCLIB lookup failed:', err);
  }

  // 2. Scored LRCLIB search (prevents wrong-song matches by scoring artist + title + duration)
  try {
    const q = `${cleanedTitle} ${primaryArtist}`.trim();
    const searchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, { signal });
    if (searchRes.ok) {
      const results = await searchRes.json();
      if (Array.isArray(results) && results.length > 0) {
        const match = pickBestLrclibMatch(results, cleanedTitle, primaryArtist, durationMs);
        if (match?.syncedLyrics) {
          const parsed = parseEnhancedLrc(match.syncedLyrics, trackName, artistName);
          cache.set(key, parsed);
          return parsed;
        }
        if (match?.plainLyrics) {
          const estimated = buildEstimatedLyricsFromPlain(
            match.plainLyrics,
            trackName,
            artistName,
            durationMs,
            'LRCLIB (Estimated Line Sync)'
          );
          cache.set(key, estimated);
          return estimated;
        }
      }
    }
  } catch (err) {
    console.warn('[LyricsService] Scored LRCLIB search failed:', err);
  }

  // 3. Fallback to Lyrics.ovh for songs missing from LRCLIB
  try {
    const ovhRes = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(primaryArtist)}/${encodeURIComponent(cleanedTitle)}`,
      { signal }
    );
    if (ovhRes.ok) {
      const ovhData = await ovhRes.json();
      if (ovhData?.lyrics) {
        const estimated = buildEstimatedLyricsFromPlain(
          ovhData.lyrics,
          trackName,
          artistName,
          durationMs,
          'Lyrics.ovh (Estimated Line Sync)'
        );
        cache.set(key, estimated);
        return estimated;
      }
    }
  } catch (err) {
    console.warn('[LyricsService] Lyrics.ovh fallback failed:', err);
  }

  // 4. Clean instrumental/unavailable placeholder (never show wrong song's lyrics)
  const fallback: LyricsData = {
    trackName,
    artistName,
    isWordLevel: false,
    source: 'No synced lyrics found for this track',
    lines: [
      {
        startTimeMs: 0,
        endTimeMs: durationMs || 180000,
        text: `♪ ${trackName} — ${artistName} ♪`,
      },
    ],
  };
  cache.set(key, fallback);
  return fallback;
}
