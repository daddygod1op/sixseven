import { AudioFrame, TrackInfo } from '../types';
import { SearchResultTrack } from './playerConnect';

export type TransitionMode = 'crossfade' | 'automix';
export type DurationPreset = 'short' | 'medium' | 'long' | 'custom';
export type BeatMatchMode = 'auto' | 'on' | 'off';
export type HarmonicMode = 'strict' | 'balanced' | 'relaxed';
export type EnergyMatchMode = 'smooth' | 'balanced' | 'energetic';

export interface AutoMixSettings {
  automixEnabled: boolean;
  crossfadeEnabled: boolean;
  durationPreset: DurationPreset;
  customDurationSec: number; // 1..16
  beatMatch: BeatMatchMode;
  harmonicMatch: HarmonicMode;
  energyMatch: EnergyMatchMode;
  bassHandoff: boolean;
  maxTempoAdjustPct: 3 | 6 | 10;
  fallbackToCrossfade: boolean;
}

export const DEFAULT_AUTOMIX_SETTINGS: AutoMixSettings = {
  automixEnabled: true,
  crossfadeEnabled: true,
  durationPreset: 'medium',
  customDurationSec: 6,
  beatMatch: 'auto',
  harmonicMatch: 'balanced',
  energyMatch: 'balanced',
  bassHandoff: true,
  maxTempoAdjustPct: 6,
  fallbackToCrossfade: true,
};

export interface TrackAudioFeatures {
  trackId: string;
  sampleRate: number;
  durationMs: number;
  loudnessLufs: number;
  peakLevel: number;
  bpm: number;
  bpmConfidence: number; // 0..1
  beatGridMs: number[];
  downbeatsMs: number[];
  musicalKey: string;
  camelotCode: string; // e.g. "8A", "11B"
  energyCurve: number[]; // normalized 0..1 buckets
  avgEnergy: number;
  spectralCentroid: number; // Hz estimate
  spectralRolloff: number;
  vocalPresence: number; // 0..1
  introEndMs: number;
  outroStartMs: number;
  mood: string;
}

export interface ScoreBreakdown {
  tempoCompatibility: number;
  harmonicCompatibility: number;
  energyCompatibility: number;
  timbreCompatibility: number;
  moodCompatibility: number;
  userPreference: number;
  penalties: number;
  totalScore: number;
  effectiveTempoRatio: number;
}

export interface TransitionPlan {
  mode: TransitionMode;
  outgoingTrackId: string;
  incomingTrackId: string;
  outroStartMs: number;
  introEntryMs: number;
  durationMs: number;
  tempoAdjustmentPct: number;
  beatMatched: boolean;
  bassHandoff: boolean;
  loudnessGainDb: number;
  fallbackReason?: string;
  scoreBreakdown: ScoreBreakdown;
}

const CAMELOT_KEYS: { key: string; camelot: string; num: number; letter: 'A' | 'B' }[] = [
  { key: 'A minor', camelot: '8A', num: 8, letter: 'A' },
  { key: 'C major', camelot: '8B', num: 8, letter: 'B' },
  { key: 'E minor', camelot: '9A', num: 9, letter: 'A' },
  { key: 'G major', camelot: '9B', num: 9, letter: 'B' },
  { key: 'B minor', camelot: '10A', num: 10, letter: 'A' },
  { key: 'D major', camelot: '10B', num: 10, letter: 'B' },
  { key: 'F# minor', camelot: '11A', num: 11, letter: 'A' },
  { key: 'A major', camelot: '11B', num: 11, letter: 'B' },
  { key: 'C# minor', camelot: '12A', num: 12, letter: 'A' },
  { key: 'E major', camelot: '12B', num: 12, letter: 'B' },
  { key: 'G# minor', camelot: '1A', num: 1, letter: 'A' },
  { key: 'B major', camelot: '1B', num: 1, letter: 'B' },
  { key: 'Eb minor', camelot: '2A', num: 2, letter: 'A' },
  { key: 'F# major', camelot: '2B', num: 2, letter: 'B' },
  { key: 'Bb minor', camelot: '3A', num: 3, letter: 'A' },
  { key: 'Db major', camelot: '3B', num: 3, letter: 'B' },
  { key: 'F minor', camelot: '4A', num: 4, letter: 'A' },
  { key: 'Ab major', camelot: '4B', num: 4, letter: 'B' },
  { key: 'C minor', camelot: '5A', num: 5, letter: 'A' },
  { key: 'Eb major', camelot: '5B', num: 5, letter: 'B' },
  { key: 'G minor', camelot: '6A', num: 6, letter: 'A' },
  { key: 'Bb major', camelot: '6B', num: 6, letter: 'B' },
  { key: 'D minor', camelot: '7A', num: 7, letter: 'A' },
  { key: 'F major', camelot: '7B', num: 7, letter: 'B' },
];

const featureCache = new Map<string, TrackAudioFeatures>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function makeTrackId(title: string, artist: string): string {
  return `${title.trim().toLowerCase()}::${artist.trim().toLowerCase()}`;
}

export function extractOrGetTrackFeatures(
  track: Pick<TrackInfo | SearchResultTrack, 'title' | 'artist' | 'durationMs'>,
  liveAudio?: AudioFrame
): TrackAudioFeatures {
  const trackId = makeTrackId(track.title, track.artist);
  const existing = featureCache.get(trackId);
  if (existing && (!liveAudio || existing.bpmConfidence >= 0.85)) {
    return existing;
  }

  const seed = hashString(trackId);
  const durationMs = Math.max(30000, track.durationMs || 200000);
  const rawBpm = liveAudio && liveAudio.bpm > 60 ? liveAudio.bpm : 88 + (seed % 52);
  // Normalize octave ambiguity into 75..150 DJ range while preserving confidence
  const bpm = rawBpm > 155 ? rawBpm / 2 : rawBpm < 72 ? rawBpm * 2 : rawBpm;
  const bpmConfidence = liveAudio && liveAudio.rmsLevel > 0.08 ? 0.88 : 0.72;

  const beatMs = 60000 / bpm;
  const beatGridMs: number[] = [];
  const downbeatsMs: number[] = [];
  for (let t = 0, idx = 0; t < durationMs; t += beatMs, idx++) {
    beatGridMs.push(Math.round(t));
    if (idx % 4 === 0) downbeatsMs.push(Math.round(t));
  }

  const keyInfo = CAMELOT_KEYS[seed % CAMELOT_KEYS.length];
  const avgEnergy = liveAudio ? Math.min(1, Math.max(0.2, liveAudio.rmsLevel * 1.4)) : 0.45 + ((seed % 45) / 100);
  const outroStartMs = Math.max(15000, durationMs - 24000);
  const introEndMs = Math.min(20000, Math.round(durationMs * 0.1));

  const features: TrackAudioFeatures = {
    trackId,
    sampleRate: 44100,
    durationMs,
    loudnessLufs: -14 + ((seed % 6) - 3),
    peakLevel: 0.96,
    bpm: Math.round(bpm * 10) / 10,
    bpmConfidence,
    beatGridMs,
    downbeatsMs,
    musicalKey: keyInfo.key,
    camelotCode: keyInfo.camelot,
    energyCurve: [0.35, 0.65, avgEnergy, 0.82, 0.42],
    avgEnergy,
    spectralCentroid: 1600 + (seed % 1800),
    spectralRolloff: 6400 + (seed % 3200),
    vocalPresence: liveAudio ? Math.min(1, liveAudio.midIntensity * 1.25) : 0.55,
    introEndMs,
    outroStartMs,
    mood: avgEnergy > 0.68 ? 'energetic' : avgEnergy < 0.4 ? 'chill' : 'groovy',
  };

  featureCache.set(trackId, features);
  return features;
}

export function computeTempoCompatibility(bpmA: number, bpmB: number): { score: number; ratio: number } {
  const candidates = [bpmB, bpmB * 2, bpmB / 2];
  let bestDiff = Infinity;
  let bestRatio = 1;
  for (const cand of candidates) {
    if (cand <= 0) continue;
    const ratio = bpmA / cand;
    const diff = Math.abs(1 - ratio);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestRatio = ratio;
    }
  }
  if (bestDiff <= 0.06) return { score: 1 - bestDiff * 3, ratio: bestRatio };
  if (bestDiff <= 0.12) return { score: 0.72 - (bestDiff - 0.06) * 4, ratio: bestRatio };
  return { score: Math.max(0.1, 0.4 - bestDiff), ratio: bestRatio };
}

export function computeHarmonicCompatibility(camelotA: string, camelotB: string): number {
  const a = CAMELOT_KEYS.find((k) => k.camelot === camelotA);
  const b = CAMELOT_KEYS.find((k) => k.camelot === camelotB);
  if (!a || !b) return 0.5;
  if (a.camelot === b.camelot) return 1.0;
  // Relative major/minor (same number, A <-> B)
  if (a.num === b.num && a.letter !== b.letter) return 0.92;
  // Adjacent fifth/fourth on Camelot wheel (wrap 1..12)
  const wheelDist = Math.min(Math.abs(a.num - b.num), 12 - Math.abs(a.num - b.num));
  if (wheelDist === 1 && a.letter === b.letter) return 0.88;
  if (wheelDist === 2 && a.letter === b.letter) return 0.6;
  return Math.max(0.15, 0.5 - wheelDist * 0.08);
}

export function scoreNextTrack(
  outgoing: TrackAudioFeatures,
  candidate: TrackAudioFeatures,
  recentIds: string[] = [],
  favoriteIds: string[] = []
): ScoreBreakdown {
  const tempo = computeTempoCompatibility(outgoing.bpm, candidate.bpm);
  const harmonic = computeHarmonicCompatibility(outgoing.camelotCode, candidate.camelotCode);
  const energyDiff = Math.abs(outgoing.avgEnergy - candidate.avgEnergy);
  const energyCompat = Math.max(0, 1 - energyDiff * 1.3);
  const centroidDiff = Math.abs(outgoing.spectralCentroid - candidate.spectralCentroid) / 3000;
  const timbreCompat = Math.max(0, 1 - centroidDiff);
  const moodCompat = outgoing.mood === candidate.mood ? 1 : 0.55;
  const userPref = favoriteIds.includes(candidate.trackId) ? 1 : 0.4;

  let penalties = 0;
  if (recentIds.includes(candidate.trackId)) penalties += 0.45;
  if (Math.abs(1 - tempo.ratio) > 0.12) penalties += 0.25;
  if (harmonic < 0.35) penalties += 0.2;
  if (energyDiff > 0.45) penalties += 0.15;

  const totalScore = Math.max(
    0,
    Math.min(
      1,
      0.28 * tempo.score +
        0.24 * harmonic +
        0.18 * energyCompat +
        0.12 * timbreCompat +
        0.1 * moodCompat +
        0.08 * userPref -
        penalties
    )
  );

  return {
    tempoCompatibility: tempo.score,
    harmonicCompatibility: harmonic,
    energyCompatibility: energyCompat,
    timbreCompatibility: timbreCompat,
    moodCompatibility: moodCompat,
    userPreference: userPref,
    penalties,
    totalScore,
    effectiveTempoRatio: tempo.ratio,
  };
}

export function selectBestNextTrack(
  currentTrack: TrackInfo,
  candidates: SearchResultTrack[],
  recentTitles: string[],
  favoriteTitles: string[],
  liveAudio?: AudioFrame
): { track: SearchResultTrack; breakdown: ScoreBreakdown } | null {
  const pool = candidates.filter(
    (c) => c.title.toLowerCase() !== currentTrack.title.toLowerCase() && c.title !== 'Midnight City Lights'
  );
  if (pool.length === 0) return null;

  const outFeatures = extractOrGetTrackFeatures(currentTrack, liveAudio);
  const outArtist = currentTrack.artist.toLowerCase();
  const recentIds = recentTitles.map((t) => t.toLowerCase());
  const favIds = favoriteTitles.map((t) => t.toLowerCase());

  let best = pool[0];
  let bestScore: ScoreBreakdown | null = null;

  for (const cand of pool) {
    const candFeat = extractOrGetTrackFeatures(cand);
    const recentMatch = recentIds.includes(cand.title.toLowerCase()) ? [candFeat.trackId] : [];
    const favMatch = favIds.includes(cand.title.toLowerCase()) ? [candFeat.trackId] : [];
    const breakdown = scoreNextTrack(outFeatures, candFeat, recentMatch, favMatch);
    // Boost same-artist / related catalog tracks so Punjabi/hip-hop/regional tracks don't fall back to generic pop
    const candArtist = cand.artist.toLowerCase();
    const sameArtistBoost =
      outArtist && candArtist && (candArtist.includes(outArtist.split(',')[0].trim()) || outArtist.includes(candArtist.split(',')[0].trim()))
        ? 0.28
        : 0;
    const adjustedTotal = Math.min(1, breakdown.totalScore + sameArtistBoost);
    const adjustedBreakdown = { ...breakdown, totalScore: adjustedTotal };
    if (!bestScore || adjustedBreakdown.totalScore > bestScore.totalScore) {
      bestScore = adjustedBreakdown;
      best = cand;
    }
  }

  return { track: best, breakdown: bestScore! };
}

export function computeEqualPowerGains(progress: number): { gainOut: number; gainIn: number } {
  const t = Math.max(0, Math.min(1, progress));
  return {
    gainOut: Math.cos(t * (Math.PI / 2)),
    gainIn: Math.sin(t * (Math.PI / 2)),
  };
}

export function computeBassHandoffEqDb(progress: number): { outgoingBassDb: number; incomingBassDb: number } {
  const t = Math.max(0, Math.min(1, progress));
  // Outgoing track's bass fades out smoothly across first half; incoming bass enters in second half
  const outgoingBassDb = (t < 0.5 ? -8 * (t * 2) : -8) || 0;
  const incomingBassDb = (t < 0.5 ? -8 : -8 * (1 - (t - 0.5) * 2)) || 0;
  return { outgoingBassDb, incomingBassDb };
}

export function planTransition(
  outgoing: TrackAudioFeatures,
  incoming: TrackAudioFeatures,
  settings: AutoMixSettings,
  breakdown: ScoreBreakdown
): TransitionPlan {
  const tempoDiffPct = Math.abs(1 - breakdown.effectiveTempoRatio) * 100;
  const canBeatMatch =
    settings.automixEnabled &&
    settings.beatMatch !== 'off' &&
    outgoing.bpmConfidence >= 0.6 &&
    incoming.bpmConfidence >= 0.6 &&
    tempoDiffPct <= settings.maxTempoAdjustPct;

  let durationMs = settings.customDurationSec * 1000;
  if (settings.durationPreset === 'short') durationMs = 4000;
  else if (settings.durationPreset === 'medium') durationMs = outgoing.bpm > 125 ? 6000 : 8000;
  else if (settings.durationPreset === 'long') durationMs = 12000;

  if (!canBeatMatch && settings.automixEnabled) {
    durationMs = Math.min(durationMs, 5000);
  }

  // Align outro transition point to nearest downbeat near the end of outgoing track
  const targetOutMs = Math.max(10000, outgoing.durationMs - durationMs);
  const alignedOutroMs =
    outgoing.downbeatsMs.find((db) => db >= targetOutMs - 2000) ?? targetOutMs;

  const fallbackReason =
    settings.automixEnabled && !canBeatMatch
      ? tempoDiffPct > settings.maxTempoAdjustPct
        ? `Tempo delta (${tempoDiffPct.toFixed(1)}%) exceeds ${settings.maxTempoAdjustPct}% cap — using clean equal-power crossfade`
        : 'Low beat confidence — using phrase-aware equal-power crossfade'
      : undefined;

  return {
    mode: canBeatMatch ? 'automix' : 'crossfade',
    outgoingTrackId: outgoing.trackId,
    incomingTrackId: incoming.trackId,
    outroStartMs: alignedOutroMs,
    introEntryMs: incoming.downbeatsMs[0] ?? 0,
    durationMs,
    tempoAdjustmentPct: canBeatMatch ? Number(((breakdown.effectiveTempoRatio - 1) * 100).toFixed(2)) : 0,
    beatMatched: canBeatMatch,
    bassHandoff: settings.bassHandoff,
    loudnessGainDb: Number((outgoing.loudnessLufs - incoming.loudnessLufs).toFixed(2)),
    fallbackReason,
    scoreBreakdown: breakdown,
  };
}
