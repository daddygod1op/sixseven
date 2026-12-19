import { AudioFrame, LightingConfig, MusicMood, TrackInfo } from '../types';

export function analyzeMood(track: TrackInfo, frame?: AudioFrame): MusicMood {
  const text = `${track.title} ${track.artist} ${track.album}`.toLowerCase();

  // Keyword clues
  if (text.match(/lo-fi|lofi|chill|sleep|study|coffee|rain|peace/)) return 'lofi';
  if (text.match(/piano|violin|orchestra|symphony|classical|concerto|sonata|chopin|bach|mozart/)) return 'classical';
  if (text.match(/metal|rock|punk|guitar|heavy|distort|drum|rage/)) return 'rock';
  if (text.match(/edm|club|remix|house|techno|trance|synth|cyber|dance|electro/)) return 'electronic';
  if (text.match(/acoustic|ambient|breeze|quiet|soft|meditation|zen/)) return 'calm';

  // Audio frequency & BPM analysis
  if (frame) {
    if (frame.bpm > 130 && frame.bassIntensity > 0.6) return 'electronic';
    if (frame.bassIntensity > 0.7 && frame.midIntensity > 0.5) return 'rock';
    if (frame.bpm < 85 && frame.rmsLevel < 0.4) return 'calm';
    if (frame.bassIntensity < 0.3 && frame.highIntensity > 0.4) return 'classical';
    if (frame.bpm >= 75 && frame.bpm <= 95 && frame.bassIntensity > 0.4) return 'lofi';
  }

  return 'electronic';
}

export function applyMoodToLighting(mood: MusicMood, current: LightingConfig): LightingConfig {
  switch (mood) {
    case 'calm':
      return {
        ...current,
        mode: 'breathing',
        speed: 0.7,
        brightness: 75,
        spread: 60,
        thickness: 25,
      };
    case 'electronic':
      return {
        ...current,
        mode: 'music_sync',
        speed: 2.0,
        brightness: 135,
        spread: 120,
        thickness: 50,
      };
    case 'rock':
      return {
        ...current,
        mode: 'pulse',
        speed: 1.6,
        brightness: 140,
        spread: 110,
        thickness: 48,
      };
    case 'lofi':
      return {
        ...current,
        mode: 'breathing',
        speed: 0.9,
        brightness: 85,
        spread: 70,
        thickness: 30,
      };
    case 'classical':
      return {
        ...current,
        mode: 'wave',
        speed: 0.8,
        brightness: 90,
        spread: 85,
        thickness: 35,
      };
    default:
      return current;
  }
}
