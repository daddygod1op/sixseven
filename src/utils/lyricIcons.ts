export interface KeywordIcon {
  keywords: string[];
  emoji: string;
  label: string;
}

export const LYRIC_ICON_MAP: KeywordIcon[] = [
  { keywords: ['light', 'lights', 'glow', 'bright', 'shine', 'shining', 'neon', 'electric'], emoji: '⚡', label: 'Electricity' },
  { keywords: ['city', 'street', 'streets', 'town', 'road', 'walk', 'run'], emoji: '🏙️', label: 'Cityscape' },
  { keywords: ['heart', 'heartbeat', 'love', 'pulse', 'breathe', 'breathes'], emoji: '❤️', label: 'Heart' },
  { keywords: ['sound', 'music', 'rhythm', 'frequency', 'song', 'sing', 'voice'], emoji: '🎵', label: 'Music Note' },
  { keywords: ['star', 'stars', 'sky', 'night', 'midnight', 'velvet', 'moon'], emoji: '✨', label: 'Stars' },
  { keywords: ['dream', 'dreams', 'sleep', 'mind', 'thought'], emoji: '💭', label: 'Dream' },
  { keywords: ['fire', 'flame', 'burn', 'hot', 'heat'], emoji: '🔥', label: 'Flame' },
  { keywords: ['rain', 'water', 'ocean', 'sea', 'tear', 'tears', 'fall'], emoji: '💧', label: 'Water' },
  { keywords: ['sun', 'day', 'morning', 'dawn', 'sunrise'], emoji: '☀️', label: 'Sun' },
  { keywords: ['goodbye', 'leave', 'away', 'forever', 'never', 'end', 'time'], emoji: '⏳', label: 'Time' },
  { keywords: ['money', 'cash', 'pay', 'gold', 'rich', 'dollar', 'spend'], emoji: '💳', label: 'Payment' },
  { keywords: ['map', 'place', 'world', 'where', 'find', 'found', 'destination'], emoji: '📍', label: 'Location Pin' },
];

export function getLyricIcon(word: string): string | null {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  for (const item of LYRIC_ICON_MAP) {
    if (item.keywords.some((k) => clean.includes(k) || k.includes(clean))) {
      return item.emoji;
    }
  }
  return null;
}
