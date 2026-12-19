export type LyricsStyle =
  | 'ship'
  | 'fisheye'
  | 'visual'
  | 'fisheye_visual'
  | 'codestyle'
  | 'codestyle_visual'
  | 'branches'
  | 'web'
  | 'constellation'
  | 'native_chat'
  | 'native_money'
  | 'native_map'
  | 'native_notifications';

export type LightingMode =
  | 'music_sync'
  | 'static'
  | 'pulse'
  | 'wave'
  | 'spectrum'
  | 'breathing';

export type MusicMood =
  | 'calm'
  | 'electronic'
  | 'rock'
  | 'lofi'
  | 'classical'
  | 'ambient';

export interface TrackInfo {
  player: string;
  title: string;
  artist: string;
  album: string;
  coverUrl?: string;
  previewUrl?: string;
  durationMs: number;
  positionMs: number;
  isPlaying: boolean;
}

export interface AudioFrame {
  spectrum: number[];
  bassIntensity: number;
  midIntensity: number;
  highIntensity: number;
  isBeat: boolean;
  bpm: number;
  rmsLevel: number;
}

export interface LyricWord {
  word: string;
  startTimeMs: number;
  endTimeMs: number;
}

export interface LyricLine {
  startTimeMs: number;
  endTimeMs: number;
  text: string;
  words?: LyricWord[];
}

export interface LyricsData {
  trackName: string;
  artistName: string;
  isWordLevel: boolean;
  isUnsynced?: boolean;
  lines: LyricLine[];
  source: string;
}

export interface LightingConfig {
  enabled: boolean;
  mode: LightingMode;
  colorMode: 'auto' | 'single' | 'gradient' | 'custom';
  primaryColor: string;
  secondaryColor: string;
  primaryBrightness?: number;   // 0 to 100
  secondaryBrightness?: number; // 0 to 100
  notchCompatibility?: boolean;
  brightness: number;   // 0 to 200
  intensity: number;    // 0 to 100
  thickness: number;    // px, 10 to 80
  spread: number;       // px, 20 to 150
  speed: number;        // 0.2 to 3.0
  musicSync: boolean;
  displayTarget: 'primary' | 'all' | number;
}

export interface LyricsConfig {
  enabled: boolean;
  style: LyricsStyle;
  fontSize: number;     // px, 18 to 48
  fontFamily: string;
  fontWeight: number;
  textColor: string;
  highlightColor: string;
  secondaryColor: string;
  autoColor: boolean;
  overlayOpacity: number; // 0.1 to 1.0
  overlayPosition: 'bottom' | 'center' | 'top';
  showWhenUnlocked: boolean;
  keepAwake: boolean;
  displayTarget: 'primary' | 'all' | number;
  timingOffsetMs: number;
  wordBlur?: number;
}

export interface VisualTheme {
  id: string;
  name: string;
  description: string;
  lighting: Partial<LightingConfig>;
  lyrics: Partial<LyricsConfig>;
  mood: MusicMood;
}

export interface PlayerStatusChecklist {
  playerRunning: boolean;
  canAccessPlayer: boolean;
  currentSong: string;
  lyricsFound: boolean;
  wordTimestampsAvailable: boolean;
  playerName: string;
}
