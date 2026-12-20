import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, SkipBack, SkipForward, ListMusic, Sun, Moon, Heart, Disc3, Upload } from 'lucide-react';
import {
  AudioFrame,
  LightingConfig,
  LyricsConfig,
  LyricsData,
  LyricsStyle,
  MusicMood,
  TrackInfo,
} from './types';
import { fetchLyrics, SAMPLE_TRACKS } from './services/lyricsService';
import { extractDominantColorsFromImage } from './services/lightingEngine';
import { analyzeMood, applyMoodToLighting } from './services/moodEngine';
import { PRESET_THEMES } from './services/themes';
import { db } from './services/db';
import { audioEngine, DEFAULT_TRACK_AUDIO } from './services/audioEngine';
import { SearchResultTrack, POPULAR_TRACKS, searchOnlineTrack, resolveTrackPlayback, FALLBACK_COVER } from './services/playerConnect';
import { VinylPlayer } from './components/VinylPlayer';
import {
  SpotifyProfile,
  disconnectSpotify,
  fetchSpotifyPlayback,
  fetchSpotifyProfile,
  getStoredSpotifyProfile,
  handleSpotifyCallbackIfPresent,
  isSpotifyConnected,
  sendSpotifyPlaybackCommand,
  startSpotifyLogin,
} from './services/spotifyAuth';
import { AmbientLightingOverlay } from './components/AmbientLightingOverlay';
import { LyricsRenderer } from './components/LyricsRenderer';
import { AudioVisualizerSuite } from './components/AudioVisualizerSuite';
import { PlayerStatusPanel } from './components/PlayerStatusPanel';
import { StylePreviewModal } from './components/StylePreviewModal';
import { OnboardingModal } from './components/OnboardingModal';
import { MotionArtworkMode } from './components/MotionArtworkMode';
import { LumnControlCenter } from './components/LumnControlCenter';
import { YouTubeVideoPlayer } from './components/YouTubeVideoPlayer';
import { SearchOverlay } from './components/SearchOverlay';
import { QueueSidebar } from './components/QueueSidebar';
import { DJControlCenter } from './components/DJControlCenter';
import { DjRigV9 } from './components/DjRigV9';
import {
  AutoMixSettings,
  computeBassHandoffEqDb,
  computeEqualPowerGains,
  DEFAULT_AUTOMIX_SETTINGS,
  extractOrGetTrackFeatures,
  planTransition,
  selectBestNextTrack,
  TrackAudioFeatures,
  TransitionPlan,
} from './services/automixEngine';

declare global {
  interface Window {
    electronAPI?: any;
  }
}

export function App() {
  const isOverlayMode = window.location.search.includes('mode=overlay');

  // Application State
  const [activeTab, setActiveTab] = useState<'home' | 'lighting' | 'lyrics' | 'players' | 'displays' | 'themes' | 'settings' | 'about'>('home');
  const [isStyleModalOpen, setIsStyleModalOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [desktopOverlayActive, setDesktopOverlayActive] = useState(false);
  const [isTheaterMode, setIsTheaterMode] = useState(false);
  const [showTheaterControls, setShowTheaterControls] = useState(true);
  const theaterIdleTimerRef = useRef<number | null>(null);
  const [activeUpdate, setActiveUpdate] = useState<'v1' | 'v2' | 'v3' | 'v4' | 'v5' | 'v6' | 'v7' | 'v8'>('v8');
  const [autoAudioSync, setAutoAudioSync] = useState(false);
  const [activeThemeId, setActiveThemeId] = useState<string>(() => localStorage.getItem('aurasync_active_theme_id') || 'aurora-glass');
  const [recentlyPlayed, setRecentlyPlayed] = useState<SearchResultTrack[]>(() => {
    try {
      const raw = localStorage.getItem('aurasync_recent_tracks_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [favorites, setFavorites] = useState<SearchResultTrack[]>(() => {
    try {
      const raw = localStorage.getItem('aurasync_favorites_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const isDesktopApp = Boolean(typeof window !== 'undefined' && window.electronAPI);
  const localAudioInputRef = useRef<HTMLInputElement | null>(null);
  const [stageViewMode, setStageViewMode] = useState<'lyrics' | 'vinyl'>('lyrics');
  const [isStandbyVinyl, setIsStandbyVinyl] = useState(false);
  const [themeToast, setThemeToast] = useState<string | null>(null);
  const [spotifyConnected, setSpotifyConnected] = useState<boolean>(() => isSpotifyConnected());
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyProfile | null>(() => getStoredSpotifyProfile());
  const [spotifyStatusMessage, setSpotifyStatusMessage] = useState<string | null>(null);
  const [spotifyDeviceName, setSpotifyDeviceName] = useState<string | null>(null);
  const [isSpotifySynced, setIsSpotifySynced] = useState(false);
  const lastSpotifyTrackRef = useRef<string>('');
  const [isSearchOverlayOpen, setIsSearchOverlayOpen] = useState(false);
  const [isDjModalOpen, setIsDjModalOpen] = useState(false);
  const [autoFadeEnabled, setAutoFadeEnabled] = useState(() => localStorage.getItem('aurasync_autofade_enabled') !== 'false');
  const [autoFadeSeconds, setAutoFadeSeconds] = useState(() => Number(localStorage.getItem('aurasync_autofade_sec')) || 6);
  const [autoFadeProgress, setAutoFadeProgress] = useState(0);
  const [fadeMultiplier, setFadeMultiplier] = useState(1);
  const [deck2MixGain, setDeck2MixGain] = useState(0); // 0..1 simultaneous Deck 2 volume during dual-deck crossfade
  const [aiDjActive, setAiDjActive] = useState(false);
  const [activeDeck, setActiveDeck] = useState<'A' | 'B'>('A');
  const [suggestedNextTrack, setSuggestedNextTrack] = useState<SearchResultTrack | null>(null);
  const [artistCandidates, setArtistCandidates] = useState<SearchResultTrack[]>([]);
  const [automixSettings, setAutomixSettings] = useState<AutoMixSettings>(() => {
    try {
      const raw = localStorage.getItem('aurasync_automix_settings_v1');
      return raw ? { ...DEFAULT_AUTOMIX_SETTINGS, ...JSON.parse(raw) } : DEFAULT_AUTOMIX_SETTINGS;
    } catch {
      return DEFAULT_AUTOMIX_SETTINGS;
    }
  });
  const hasUserStartedInternalRef = useRef<boolean>(false);
  const autoFadeTriggeredTrackRef = useRef<string>('');
  const manualFadeTimerRef = useRef<number | null>(null);
  const spotifyRampInTimerRef = useRef<number | null>(null);
  const isManualCrossfadeRef = useRef<boolean>(false);
  const deck2TimeMsRef = useRef<number>(0);
  const sessionArtistRef = useRef<string>('');
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [queue, setQueue] = useState<SearchResultTrack[]>([]);
  const [isLightMode, setIsLightMode] = useState(() => localStorage.getItem('aurasync_theme_mode') === 'light');
  const [isLumnCenterOpen, setIsLumnCenterOpen] = useState(false);
  const [theaterFocus, setTheaterFocus] = useState<'split' | 'cover' | 'lyrics'>('split');
  const [theaterLyricsScroll, setTheaterLyricsScroll] = useState(false);
  const [seekRequest, setSeekRequest] = useState<{ positionMs: number; seq: number } | null>(null);
  const [isVideoMode, setIsVideoMode] = useState(false);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);
  const [coverTilt, setCoverTilt] = useState({ rx: 0, ry: 0, dragging: false, gx: 50, gy: 50 });
  const [isMotionArtMode, setIsMotionArtMode] = useState(false);
  const [keepAwake, setKeepAwake] = useState(true);
  const [showEqualizer, setShowEqualizer] = useState(false);
  const [autoMoodEnabled, setAutoMoodEnabled] = useState(true);
  const [currentMood, setCurrentMood] = useState<MusicMood>('electronic');

  const [volume, setVolume] = useState(85);
  const [isExternalSynced, setIsExternalSynced] = useState(false);
  const lastExternalTrackRef = useRef<string>('');
  const playbackSourceRef = useRef<'external' | 'internal'>('internal');
  const lyricsRequestIdRef = useRef(0);
  const lyricsAbortRef = useRef<AbortController | null>(null);
  const lyricsDebounceRef = useRef<number | null>(null);
  const autoSyncLockedTrackRef = useRef<string>('');
  const silentIntroMsRef = useRef<number>(0);

  const syncLyricsForTrack = (title: string, artist: string, album?: string, durationMs?: number) => {
    if (lyricsDebounceRef.current !== null) {
      window.clearTimeout(lyricsDebounceRef.current);
    }
    if (lyricsAbortRef.current) {
      lyricsAbortRef.current.abort();
    }
    const reqId = ++lyricsRequestIdRef.current;
    const controller = new AbortController();
    lyricsAbortRef.current = controller;

    // Reset lyric state and sync offset immediately on track switch so old lines/offsets never carry over
    setLyrics(null);
    setLyricsConfig((c) => (c.timingOffsetMs !== 0 ? { ...c, timingOffsetMs: 0 } : c));
    autoSyncLockedTrackRef.current = '';

    lyricsDebounceRef.current = window.setTimeout(async () => {
      try {
        const synced = await fetchLyrics(title, artist, album, durationMs, controller.signal);
        if (reqId === lyricsRequestIdRef.current && !controller.signal.aborted) {
          setLyrics(synced);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.warn('[LyricsSync] Failed:', err);
        }
      }
    }, 120);
  };

  // Now Playing Track State
  const [track, setTrack] = useState<TrackInfo>({
    player: isDesktopApp ? 'Spotify' : 'Web Player',
    title: 'Midnight City Lights',
    artist: 'AuraSync Ensemble',
    album: 'Neon Horizon',
    coverUrl: FALLBACK_COVER,
    previewUrl: DEFAULT_TRACK_AUDIO,
    durationMs: 184000,
    positionMs: 0,
    isPlaying: false,
  });

  // Real-time Audio Frame
  const [audioFrame, setAudioFrame] = useState<AudioFrame>({
    spectrum: new Array(64).fill(0.1),
    bassIntensity: 0.4,
    midIntensity: 0.3,
    highIntensity: 0.2,
    isBeat: false,
    bpm: 124,
    rmsLevel: 0.35,
  });

  // Current Lyrics Data
  const [lyrics, setLyrics] = useState<LyricsData | null>(SAMPLE_TRACKS.sample_synthwave.lyrics);

  // Lighting Configuration (Lumn)
  const [lightingConfig, setLightingConfig] = useState<LightingConfig>({
    enabled: true,
    mode: 'music_sync',
    colorMode: 'auto',
    primaryColor: '#6366f1',
    secondaryColor: '#ec4899',
    brightness: 110,
    intensity: 85,
    thickness: 42,
    spread: 95,
    speed: 1.2,
    musicSync: true,
    displayTarget: 'primary',
  });

  // Lyrics Configuration (Verci)
  const [lyricsConfig, setLyricsConfig] = useState<LyricsConfig>({
    enabled: true,
    style: 'ship',
    fontSize: 44,
    fontFamily: 'Inter, -apple-system, sans-serif',
    fontWeight: 700,
    textColor: '#e2e8f0',
    highlightColor: '#f43f5e',
    secondaryColor: '#64748b',
    autoColor: true,
    overlayOpacity: 0.95,
    overlayPosition: 'center',
    showWhenUnlocked: true,
    keepAwake: true,
    displayTarget: 'primary',
    timingOffsetMs: 0,
  });

  // Display devices
  const [displays, setDisplays] = useState<any[]>([
    { id: 1, label: 'Primary Display (1920x1080)', isPrimary: true },
  ]);

  const wsRef = useRef<WebSocket | null>(null);

  // Ensure transparent document background in Desktop Glow overlay mode + load saved theme
  useEffect(() => {
    if (isOverlayMode) {
      document.documentElement.style.background = 'transparent';
      document.body.style.background = 'transparent';
      window.electronAPI?.getOverlayState?.().then((state: any) => {
        if (!state) return;
        if (state.lightingConfig) setLightingConfig(state.lightingConfig);
        if (state.lyricsConfig) setLyricsConfig(state.lyricsConfig);
        if (state.track) setTrack(state.track);
        if (state.audioFrame) setAudioFrame(state.audioFrame);
        if (state.lyrics) setLyrics(state.lyrics);
      });
      return;
    }
    const savedThemeId = localStorage.getItem('aurasync_active_theme_id');
    if (savedThemeId) {
      const found = PRESET_THEMES.find((t) => t.id === savedThemeId);
      if (found) {
        setAutoMoodEnabled(false);
        if (found.lighting) setLightingConfig((c) => ({ ...c, ...found.lighting }));
        if (found.lyrics) setLyricsConfig((c) => ({ ...c, ...found.lyrics }));
      }
    }
  }, [isOverlayMode]);

  // Check if first-launch onboarding needed (always open on first install)
  useEffect(() => {
    const onboarded = localStorage.getItem('aurasync_setup_completed');
    if (!onboarded && !isOverlayMode) {
      setIsOnboardingOpen(true);
    }
  }, [isOverlayMode]);

  // Keyboard shortcuts: Escape exits Theater Mode, E or V toggles Equalizer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOverlayOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (isMotionArtMode || isTheaterMode) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (isMotionArtMode) setIsMotionArtMode(false);
        if (isTheaterMode) {
          setIsTheaterMode(false);
          setTheaterFocus('split');
        }
      } else if (!isTyping && (e.key.toLowerCase() === 'e' || e.key.toLowerCase() === 'v')) {
        if (e.shiftKey) {
          e.preventDefault();
          toggleVideoPlayback();
        } else {
          e.preventDefault();
          setShowEqualizer((prev) => !prev);
        }
      } else if (!isTyping && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        toggleVideoPlayback();
      } else if (!isTyping && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMotionArtMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTheaterMode, isMotionArtMode]);

  // Sync native Keep Screen Awake (powerSaveBlocker) while music is playing
  useEffect(() => {
    if (window.electronAPI?.setKeepAwake) {
      window.electronAPI.setKeepAwake(Boolean(keepAwake && track.isPlaying));
    }
  }, [keepAwake, track.isPlaying]);

  // Hide minimize/maximize/close controls in Theater Mode and restore on ESC
  useEffect(() => {
    if (window.electronAPI?.setTheaterWindow) {
      window.electronAPI.setTheaterWindow(isTheaterMode);
    }
  }, [isTheaterMode]);

  // Auto-hide Theater Mode playback controls after 2s of cursor inactivity
  useEffect(() => {
    if (!isTheaterMode) {
      setShowTheaterControls(true);
      return;
    }

    const wakeControls = () => {
      setShowTheaterControls(true);
      if (theaterIdleTimerRef.current !== null) {
        window.clearTimeout(theaterIdleTimerRef.current);
      }
      theaterIdleTimerRef.current = window.setTimeout(() => {
        setShowTheaterControls(false);
      }, 2500);
    };

    wakeControls();
    window.addEventListener('mousemove', wakeControls, { passive: true });
    window.addEventListener('pointerdown', wakeControls, { passive: true });
    window.addEventListener('touchstart', wakeControls, { passive: true });
    return () => {
      window.removeEventListener('mousemove', wakeControls);
      window.removeEventListener('pointerdown', wakeControls);
      window.removeEventListener('touchstart', wakeControls);
      if (theaterIdleTimerRef.current !== null) {
        window.clearTimeout(theaterIdleTimerRef.current);
      }
    };
  }, [isTheaterMode]);

  // Connect to native aurasync-core WebSocket server on 127.0.0.1:4892 (Desktop / local HTTP only)
  useEffect(() => {
    if (
      !isDesktopApp &&
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:'
    ) {
      return;
    }
    let reconnectTimeout: any;

    const connectWs = () => {
      try {
        const ws = new WebSocket('ws://127.0.0.1:4892');
        wsRef.current = ws;

        ws.onopen = () => {
          console.log('[AuraSync UI] Connected to native DSP daemon on ws://127.0.0.1:4892');
        };

        ws.onmessage = async (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'Audio') {
              if (!audioEngine.isPlaying() && !audioEngine.isMicrophoneActive()) {
                setAudioFrame(msg.data);
              }
            } else if (msg.type === 'Track') {
              const incomingTitle = msg.data.title || 'Unknown Track';
              const incomingArtist = msg.data.artist || 'Unknown Artist';
              const incomingKey = `${incomingTitle.toLowerCase()}::${incomingArtist.toLowerCase()}`;
              const isNewSong = lastExternalTrackRef.current !== incomingKey;

              // If Spotify is actively playing and user hasn't explicitly started an internal search track (or Spotify changed tracks), sync immediately!
              if (msg.data.is_playing && (isNewSong || (playbackSourceRef.current === 'internal' && !hasUserStartedInternalRef.current))) {
                playbackSourceRef.current = 'external';
              }
              if (playbackSourceRef.current === 'internal' && !isNewSong) {
                return;
              }
              if (playbackSourceRef.current !== 'external') {
                return;
              }
              lastExternalTrackRef.current = incomingKey;

              setIsExternalSynced(true);
              // Pause built-in audio so it never plays a random tone over Spotify/Amazon Music
              audioEngine.pause();

              setTrack((prev) => {
                const incomingPos =
                  typeof msg.data.position_ms === 'number'
                    ? msg.data.position_ms
                    : isNewSong
                    ? 0
                    : prev.positionMs;
                const drift = Math.abs(incomingPos - prev.positionMs);
                // Snap position on new song, pause, or >400ms drift so GSMTC stays tightly synced to audio
                const smoothPos =
                  isNewSong || !msg.data.is_playing || drift > 400 ? incomingPos : prev.positionMs;

                return {
                  ...prev,
                  player: msg.data.player || prev.player,
                  title: incomingTitle,
                  artist: incomingArtist,
                  album: msg.data.album || prev.album || 'Live Player Sync',
                  coverUrl:
                    msg.data.cover_url ||
                    (isNewSong
                      ? 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=500&auto=format&fit=crop&q=80'
                      : prev.coverUrl),
                  previewUrl: undefined,
                  durationMs: msg.data.duration_ms || prev.durationMs || 210000,
                  positionMs: smoothPos,
                  isPlaying: msg.data.is_playing,
                };
              });

              if (isNewSong) {
                if (msg.data.cover_url && lightingConfig.colorMode === 'auto') {
                  applyAlbumArtColors(msg.data.cover_url);
                }

                // Single-process debounced & abortable lyrics sync
                syncLyricsForTrack(incomingTitle, incomingArtist, msg.data.album, msg.data.duration_ms);
                db.addHistory(
                  {
                    player: msg.data.player || 'Spotify',
                    title: incomingTitle,
                    artist: incomingArtist,
                    album: msg.data.album || 'Live Player Sync',
                    coverUrl: msg.data.cover_url || '',
                    durationMs: msg.data.duration_ms || 210000,
                    positionMs: 0,
                    isPlaying: msg.data.is_playing,
                  },
                  currentMood
                );
              }
            }
          } catch (e) {
            console.warn('[AuraSync UI] WS parse error:', e);
          }
        };

        ws.onclose = () => {
          reconnectTimeout = setTimeout(connectWs, 2000);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        reconnectTimeout = setTimeout(connectWs, 3000);
      }
    };

    connectWs();
    return () => {
      clearTimeout(reconnectTimeout);
      wsRef.current?.close();
    };
  }, []);

  // Initial lyrics load + Spotify OAuth PKCE callback handling
  useEffect(() => {
    syncLyricsForTrack(track.title, track.artist, track.album, track.durationMs);

    handleSpotifyCallbackIfPresent().then((res) => {
      if (res.handled) {
        if (res.success) {
          playbackSourceRef.current = 'external';
          setSpotifyConnected(true);
          setSpotifyProfile(res.profile || null);
          setSpotifyStatusMessage('Checking playback...');
          setIsSpotifySynced(true);
          setThemeToast('Spotify connected!');
          setTimeout(() => setThemeToast(null), 2600);
        } else {
          setSpotifyConnected(false);
          setSpotifyStatusMessage(res.error || 'Spotify login failed.');
          setActiveTab('players');
        }
      } else if (isSpotifyConnected()) {
        playbackSourceRef.current = 'external';
        setSpotifyStatusMessage('Checking playback...');
        fetchSpotifyProfile().then((prof) => {
          if (prof) setSpotifyProfile(prof);
        });
      }
    });
  }, []);

  const syncSpotifyPlaybackOnce = async () => {
    const res = await fetchSpotifyPlayback();

    if (res.status === 'ok' && res.playback) {
      const pb = res.playback;
      setSpotifyDeviceName(pb.deviceName || null);
      setSpotifyStatusMessage(
        pb.isPlaying
          ? `Now Playing on ${pb.deviceName || 'Spotify'}`
          : `Playback Paused on ${pb.deviceName || 'Spotify'}`
      );
      setIsSpotifySynced(true);
      audioEngine.pause();

      const key = `${pb.title.toLowerCase()}::${pb.artist.toLowerCase()}`;
      const isNew = lastSpotifyTrackRef.current !== key;
      lastSpotifyTrackRef.current = key;

      setTrack((prev) => ({
        ...prev,
        player: 'Spotify Web',
        title: pb.title,
        artist: pb.artist,
        album: pb.album,
        coverUrl: pb.coverUrl || prev.coverUrl || FALLBACK_COVER,
        previewUrl: undefined,
        durationMs: pb.durationMs,
        positionMs: pb.progressMs,
        isPlaying: pb.isPlaying,
      }));

      if (isNew) {
        if (pb.coverUrl && lightingConfig.colorMode === 'auto') {
          applyAlbumArtColors(pb.coverUrl);
        }
        syncLyricsForTrack(pb.title, pb.artist, pb.album, pb.durationMs);
      }
      return 2000;
    }

    if (res.status === 'idle') {
      setSpotifyStatusMessage(res.message || 'No Active Spotify Playback');
      setSpotifyDeviceName(null);
      return 3500;
    }

    if (res.status === 'rate_limited') {
      setSpotifyStatusMessage(res.message || 'Spotify API Rate Limited');
      return Math.max(5000, (res.retryAfterSec || 10) * 1000);
    }

    if (res.status === 'unauthorized') {
      setSpotifyConnected(false);
      setSpotifyProfile(null);
      setIsSpotifySynced(false);
      setSpotifyStatusMessage(res.message || 'Spotify Session Expired — reconnect Spotify.');
      return null;
    }

    setSpotifyStatusMessage(res.message || 'Spotify Access Restricted');
    return 10000;
  };

  // Poll official Spotify Web API when connected (Mode 1) — pauses when tab hidden, respects 429 Retry-After
  useEffect(() => {
    if (!spotifyConnected) {
      setIsSpotifySynced(false);
      return;
    }

    let cancelled = false;
    let inFlight = false;
    let timerId: number | null = null;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(runPoll, delayMs);
    };

    const runPoll = async () => {
      if (cancelled || inFlight) return;
      if (document.hidden) {
        scheduleNext(5000);
        return;
      }
      if (playbackSourceRef.current === 'internal') {
        setSpotifyStatusMessage('Spotify Connected (paused while playing local/built-in audio — click Sync Now to resume).');
        scheduleNext(5000);
        return;
      }

      inFlight = true;
      try {
        const nextDelay = await syncSpotifyPlaybackOnce();
        if (nextDelay !== null) {
          scheduleNext(nextDelay);
        }
      } finally {
        inFlight = false;
      }
    };

    const handleResume = () => {
      if (!document.hidden && !cancelled) {
        runPoll();
      }
    };

    runPoll();
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
    };
  }, [spotifyConnected]);

  // CORS-safe album art color extraction helper (routes remote URLs through local /api/image-proxy on Desktop)
  const applyAlbumArtColors = (coverUrl?: string) => {
    if (!coverUrl) return;
    const useLocalProxy = isDesktopApp || (typeof window !== 'undefined' && window.location.hostname === 'localhost');
    const proxiedUrl =
      useLocalProxy && (coverUrl.startsWith('http://') || coverUrl.startsWith('https://'))
        ? `http://localhost:4893/api/image-proxy?url=${encodeURIComponent(coverUrl)}`
        : coverUrl;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      extractDominantColorsFromImage(img).then((colors) => {
        setLightingConfig((prev) => ({
          ...prev,
          primaryColor: colors.primary,
          secondaryColor: colors.secondary,
        }));
        setLyricsConfig((prev) => ({
          ...prev,
          highlightColor: colors.secondary,
        }));
      });
    };
    img.onerror = () => {
      const fallbackImg = new Image();
      fallbackImg.crossOrigin = 'anonymous';
      fallbackImg.onload = () => {
        extractDominantColorsFromImage(fallbackImg).then((colors) => {
          setLightingConfig((prev) => ({
            ...prev,
            primaryColor: colors.primary,
            secondaryColor: colors.secondary,
          }));
          setLyricsConfig((prev) => ({
            ...prev,
            highlightColor: colors.secondary,
          }));
        });
      };
      fallbackImg.src = coverUrl;
    };
    img.src = proxiedUrl;
  };

  // Extract dominant colors from album artwork whenever cover or auto mode changes
  useEffect(() => {
    if (!track.coverUrl) return;
    if (lightingConfig.colorMode !== 'auto' && !lyricsConfig.autoColor) return;
    applyAlbumArtColors(track.coverUrl);
  }, [track.coverUrl, lightingConfig.colorMode, lyricsConfig.autoColor]);

  // Analyze Mood (only on track change or toggle — never every audio beat)
  useEffect(() => {
    if (!autoMoodEnabled) return;
    const mood = analyzeMood(track, audioFrame);
    setCurrentMood(mood);
    setLightingConfig((prev) => {
      const updated = applyMoodToLighting(mood, prev);
      if (track.coverUrl && prev.colorMode === 'auto') {
        return {
          ...updated,
          primaryColor: prev.primaryColor,
          secondaryColor: prev.secondaryColor,
        };
      }
      return updated;
    });
  }, [track.title, track.artist, track.coverUrl, autoMoodEnabled]);

  // Real Audio Engine Integration (Web Audio Synthesizer & Stream Player)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultTrack[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isMicSyncActive, setIsMicSyncActive] = useState(false);

  const handleSearchInput = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    const results = await searchOnlineTrack(q);
    setSearchResults(results);
  };

  const handleToggleMic = async () => {
    const active = await audioEngine.toggleMicrophone();
    setIsMicSyncActive(active);
  };

  useEffect(() => {
    const unsub = audioEngine.onFrame((frame) => {
      setAudioFrame(frame);
    });
    const unsubErr = audioEngine.onPlaybackError(() => {
      // Clear broken previewUrl so YouTubeVideoPlayer plays the real song cleanly (Desktop only)
      if (isDesktopApp) {
        setTrack((t) => (t.previewUrl ? { ...t, previewUrl: '', isPlaying: true } : t));
      } else {
        setTrack((t) => ({ ...t, isPlaying: false }));
      }
    });
    const unsubEnded = audioEngine.onPlaybackEnded(() => {
      sendCommand('NextTrack');
    });

    // Auto-show StandBy Vinyl Player when a mobile device rotates to landscape
    const landscapeQuery = window.matchMedia('(orientation: landscape) and (max-height: 540px)');
    const handleOrientation = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        setIsStandbyVinyl(true);
      }
    };
    handleOrientation(landscapeQuery);
    landscapeQuery.addEventListener?.('change', handleOrientation);

    const unlock = () => {
      audioEngine.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    return () => {
      unsub();
      unsubErr();
      unsubEnded();
      landscapeQuery.removeEventListener?.('change', handleOrientation);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const isPlayableDirectAudio = (url?: string) => Boolean(url && audioEngine.canPlayUrl(url));

  const hasDirectAudio = isPlayableDirectAudio(track.previewUrl);

  // Sync playback position directly from audioElement (or wall-clock-accurate delta for Spotify Web / external sync).
  useEffect(() => {
    if (!track.isPlaying) return;
    if (!isExternalSynced && !isSpotifySynced && !hasDirectAudio) return;
    let lastTick = performance.now();
    const interval = setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, Math.min(250, now - lastTick));
      lastTick = now;
      if (!isExternalSynced && !isSpotifySynced && hasDirectAudio) {
        const current = audioEngine.getCurrentTimeMs();
        if (current > 0) {
          setTrack((t) => ({ ...t, positionMs: current }));
        }
      } else {
        setTrack((t) => ({
          ...t,
          positionMs: t.positionMs >= t.durationMs ? t.durationMs : t.positionMs + delta,
        }));
      }
    }, 50);
    return () => clearInterval(interval);
  }, [track.isPlaying, track.durationMs, isExternalSynced, isSpotifySynced, hasDirectAudio]);

  const toggleFavoriteTrack = (t: SearchResultTrack) => {
    setFavorites((prev) => {
      const exists = prev.some((f) => f.title.toLowerCase() === t.title.toLowerCase());
      const next = exists
        ? prev.filter((f) => f.title.toLowerCase() !== t.title.toLowerCase())
        : [t, ...prev];
      try {
        localStorage.setItem('aurasync_favorites_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Apply DJ Crossfade Curve: Deck 2 Intro enters louder (0.45 -> 1.0) over Deck 1 Outro (0.75 -> 0.0)
  const applyDualDeckMix = (
    ratio: number,
    useBassHandoff = automixSettings.bassHandoff,
    forceDualDeck = false
  ) => {
    const t = Math.max(0, Math.min(1, ratio));
    const g1 = t <= 0.02 ? 1 : Math.cos(t * (Math.PI / 2)) * 0.75;
    const g2 = t <= 0.02 ? 0 : Math.min(1, 0.45 + 0.55 * Math.sin(t * (Math.PI / 2)));
    setAutoFadeProgress(t);
    setFadeMultiplier(g1);
    const allowDeck2 = !isExternalSynced || forceDualDeck || aiDjActive;
    setDeck2MixGain(allowDeck2 ? g2 : 0);
    if (!isExternalSynced) {
      audioEngine.setVolume((volume / 100) * g1);
      if (useBassHandoff && t > 0.02 && t < 0.98) {
        const { outgoingBassDb } = computeBassHandoffEqDb(t);
        audioEngine.setEqBand(0, outgoingBassDb);
        audioEngine.setEqBand(1, outgoingBassDb * 0.75);
      } else if (t <= 0.02 || t >= 0.98) {
        audioEngine.setEqBand(0, 0);
        audioEngine.setEqBand(1, 0);
      }
    } else {
      const lvl = t <= 0.02 ? 1 : Math.max(0.06, g1);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ command: 'SetSpotifyVolume', data: { level: lvl } }));
      }
      window.electronAPI?.setSpotifyVolume?.(lvl);
    }
  };

  // Resolve artist-matched candidates for inbuilt playback OR when DJ Console is open (zero wasted network otherwise)
  useEffect(() => {
    setArtistCandidates([]);
    setSuggestedNextTrack(null);
    if ((isExternalSynced && !isDjModalOpen) || !track.artist || queue.length > 0) return;
    let cancelled = false;
    const primaryArtist = track.artist.split(',')[0].trim();
    if (primaryArtist && primaryArtist.toLowerCase() !== 'aurasync ensemble' && primaryArtist.toLowerCase() !== 'unknown artist') {
      sessionArtistRef.current = primaryArtist;
    }
    const queryArtist = primaryArtist || sessionArtistRef.current || track.artist;

    searchOnlineTrack(queryArtist).then(async (hits) => {
      if (cancelled || !Array.isArray(hits)) return;
      // Filter out random Audius uploads (e.g. unrelated Spanish/Afrobeats tracks) unless no catalog/YouTube hits exist
      const catalogHits = hits.filter(
        (h) =>
          h.source !== 'Audius' &&
          h.title.toLowerCase() !== track.title.toLowerCase() &&
          h.title !== 'Midnight City Lights'
      );
      let filtered = catalogHits.length > 0 ? catalogHits : hits.filter(
        (h) => h.title.toLowerCase() !== track.title.toLowerCase() && h.title !== 'Midnight City Lights'
      );
      // If current artist only returned 1 song, also pull from sessionArtistRef so Punjabi/artist vibe never drifts
      if (filtered.length < 2 && sessionArtistRef.current && sessionArtistRef.current !== queryArtist) {
        try {
          const sessionHits = await searchOnlineTrack(sessionArtistRef.current);
          const extra = sessionHits.filter(
            (h) =>
              h.source !== 'Audius' &&
              h.title.toLowerCase() !== track.title.toLowerCase() &&
              !filtered.some((f) => f.title.toLowerCase() === h.title.toLowerCase())
          );
          filtered = [...filtered, ...extra];
        } catch {}
      }
      if (cancelled) return;
      setArtistCandidates(filtered);
      if (filtered[0]) {
        setSuggestedNextTrack(filtered[0]);
      }
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isExternalSynced, isDjModalOpen, track.title, track.artist, queue.length]);

  const realPopularPool = POPULAR_TRACKS.filter((p) => p.title !== 'Midnight City Lights');
  const currentFeatures: TrackAudioFeatures = extractOrGetTrackFeatures(track, audioFrame);

  // Strictly prioritize live same-artist / same-vibe catalog hits; only use recent/favorites if artist search returned nothing
  const liveArtistPool = [
    ...queue,
    ...artistCandidates,
    ...(suggestedNextTrack ? [suggestedNextTrack] : []),
  ].filter((item, idx, arr) =>
    item &&
    item.title.toLowerCase() !== track.title.toLowerCase() &&
    item.title !== 'Midnight City Lights' &&
    arr.findIndex((x) => x.title.toLowerCase() === item.title.toLowerCase()) === idx
  );

  const fallbackPool = [
    ...recentlyPlayed,
    ...favorites,
    ...realPopularPool,
  ].filter((item, idx, arr) =>
    item &&
    item.source !== 'Audius' &&
    item.title.toLowerCase() !== track.title.toLowerCase() &&
    item.title !== 'Midnight City Lights' &&
    arr.findIndex((x) => x.title.toLowerCase() === item.title.toLowerCase()) === idx
  );

  const candidatePool = liveArtistPool.length > 0 ? liveArtistPool : fallbackPool;

  const autoMixPick =
    queue.length > 0
      ? {
          track: queue[0],
          breakdown: selectBestNextTrack(track, [queue[0]], [], [], audioFrame)!.breakdown,
        }
      : selectBestNextTrack(
          track,
          candidatePool,
          recentlyPlayed.slice(0, 3).map((r) => r.title),
          favorites.map((f) => f.title),
          audioFrame
        );

  const upcomingTrack: SearchResultTrack = autoMixPick?.track || realPopularPool[0];
  const incomingFeatures = extractOrGetTrackFeatures(upcomingTrack);
  const transitionPlan: TransitionPlan = planTransition(
    currentFeatures,
    incomingFeatures,
    {
      ...automixSettings,
      automixEnabled: automixSettings.automixEnabled && autoFadeEnabled,
      customDurationSec: autoFadeSeconds,
    },
    autoMixPick?.breakdown || {
      tempoCompatibility: 0.7,
      harmonicCompatibility: 0.6,
      energyCompatibility: 0.7,
      timbreCompatibility: 0.7,
      moodCompatibility: 0.6,
      userPreference: 0.5,
      penalties: 0,
      totalScore: 0.65,
      effectiveTempoRatio: 1,
    }
  );

  // Spotify / Apple Music-style AutoMix & Crossfade Engine (never stalls at song end)
  useEffect(() => {
    if (isManualCrossfadeRef.current || manualFadeTimerRef.current !== null || spotifyRampInTimerRef.current !== null) {
      return;
    }
    if (!autoFadeEnabled || !track.isPlaying || track.durationMs < 15000) {
      if (autoFadeProgress !== 0) {
        applyDualDeckMix(0);
      }
      return;
    }
    const fadeMs = automixSettings.automixEnabled ? transitionPlan.durationMs : autoFadeSeconds * 1000;
    const leadMs = isExternalSynced ? 1200 : 0; // Account for Windows GSMTC position latency
    const remaining = track.durationMs - track.positionMs;
    const trackKey = `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`;

    if (remaining <= fadeMs + leadMs && remaining >= -500) {
      const denom = Math.max(1000, fadeMs);
      const p = Math.max(0, Math.min(1, 1 - Math.max(0, remaining - leadMs) / denom));
      applyDualDeckMix(p);

      if (remaining <= (isExternalSynced ? 1200 : 650) && autoFadeTriggeredTrackRef.current !== trackKey) {
        autoFadeTriggeredTrackRef.current = trackKey;
        promoteDeck2Seamlessly();
      }
    } else if (autoFadeProgress !== 0) {
      applyDualDeckMix(0);
    }
  }, [autoFadeEnabled, autoFadeSeconds, automixSettings.automixEnabled, transitionPlan.durationMs, track.isPlaying, track.positionMs, track.durationMs, track.title, track.artist, volume, isExternalSynced]);

  // Seamlessly swap the live-playing Deck 2 to become the main active deck WITHOUT restarting or re-buffering!
  // If Spotify is active (isExternalSynced), trigger Spotify NextTrack and smoothly fade Spotify's intro back up!
  const promoteDeck2Seamlessly = (forceDualDeck = false) => {
    if (isExternalSynced && !forceDualDeck) {
      if (spotifyRampInTimerRef.current !== null) {
        window.clearInterval(spotifyRampInTimerRef.current);
      }
      sendCommand('NextTrack');
      // Smoothly ramp Spotify's intro volume back up from 0.12 -> 1.0 over 1.4s
      const fadeInStart = performance.now();
      const fadeInMs = 1400;
      spotifyRampInTimerRef.current = window.setInterval(() => {
        const p = Math.min(1, (performance.now() - fadeInStart) / fadeInMs);
        const vol = 0.12 + p * 0.88;
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ command: 'SetSpotifyVolume', data: { level: vol } }));
        }
        window.electronAPI?.setSpotifyVolume?.(vol);
        setAutoFadeProgress(1 - p);
        if (p >= 1) {
          if (spotifyRampInTimerRef.current !== null) {
            window.clearInterval(spotifyRampInTimerRef.current);
            spotifyRampInTimerRef.current = null;
          }
          applyDualDeckMix(0);
          setAiDjActive(false);
        }
      }, 30);
      return;
    }

    const promoted = queue.length > 0 ? queue[0] : upcomingTrack;
    if (queue.length > 0) {
      setQueue((q) => q.slice(1));
    }
    const continueFromMs = deck2TimeMsRef.current;
    deck2TimeMsRef.current = 0;

    // Pause Spotify if it was playing externally and restore Spotify session volume to 100%
    if (isExternalSynced) {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        if (track.isPlaying) {
          wsRef.current.send(JSON.stringify({ command: 'PlayPause' }));
        }
        wsRef.current.send(JSON.stringify({ command: 'SetSpotifyVolume', data: { level: 1.0 } }));
      }
      window.electronAPI?.setSpotifyVolume?.(1.0);
    }

    hasUserStartedInternalRef.current = true;
    playbackSourceRef.current = 'internal';
    lastExternalTrackRef.current = '';
    setIsExternalSynced(false);
    setSeekRequest(null);
    silentIntroMsRef.current = 0;
    autoSyncLockedTrackRef.current = '';

    // Flip activeDeck ('A' <-> 'B') so the already-playing YouTubePlayer stays live at its exact timestamp!
    setActiveDeck((d) => (d === 'A' ? 'B' : 'A'));
    applyDualDeckMix(0);
    setAiDjActive(false);

    setTrack({
      player: track.player || 'Spotify',
      title: promoted.title,
      artist: promoted.artist,
      album: promoted.album,
      coverUrl: promoted.coverUrl,
      previewUrl: '',
      durationMs: promoted.durationMs || 210000,
      positionMs: continueFromMs,
      isPlaying: true,
    });

    setRecentlyPlayed((prev) => {
      const next = [
        promoted,
        ...prev.filter((r) => r.title.toLowerCase() !== promoted.title.toLowerCase()),
      ].slice(0, 12);
      try {
        localStorage.setItem('aurasync_recent_tracks_v1', JSON.stringify(next));
      } catch {}
      return next;
    });

    syncLyricsForTrack(promoted.title, promoted.artist, promoted.album, promoted.durationMs);
    if (lightingConfig.colorMode === 'auto' && promoted.coverUrl) {
      applyAlbumArtColors(promoted.coverUrl);
    }
  };

  const triggerManualFadeToNext = (durationMs = 2400, bassSwap = false) => {
    if (manualFadeTimerRef.current !== null) {
      window.clearInterval(manualFadeTimerRef.current);
    }
    const start = performance.now();
    // AI DJ Mix (bassSwap=true) ALWAYS runs True Dual-Deck overlap so Deck 1 & Deck 2 mix simultaneously!
    const useDualOverlap = bassSwap || !isExternalSynced;
    const warmupMs = useDualOverlap ? 1100 : 0;
    const totalMs = useDualOverlap ? Math.max(durationMs, 6000) : 1600;
    let switched = false;
    applyDualDeckMix(useDualOverlap ? 0.22 : 0.05, bassSwap, useDualOverlap);
    manualFadeTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - start;
      if (elapsed < warmupMs) {
        applyDualDeckMix(0.22, bassSwap, useDualOverlap);
      } else if (elapsed < totalMs) {
        const p = !useDualOverlap
          ? elapsed / totalMs
          : 0.22 + ((elapsed - warmupMs) / (totalMs - warmupMs)) * 0.78;
        applyDualDeckMix(p, bassSwap, useDualOverlap);
        if (bassSwap && !isExternalSynced) {
          const bassCut = -7 * Math.sin(p * Math.PI);
          audioEngine.setEqBand(0, bassCut);
          audioEngine.setEqBand(1, bassCut * 0.7);
        }
      } else if (!switched) {
        switched = true;
        if (manualFadeTimerRef.current !== null) {
          window.clearInterval(manualFadeTimerRef.current);
          manualFadeTimerRef.current = null;
        }
        if (bassSwap && !isExternalSynced) {
          audioEngine.setEqBand(0, 0);
          audioEngine.setEqBand(1, 0);
        }
        promoteDeck2Seamlessly(useDualOverlap);
      }
    }, 30);
  };

  const handleToggleAiDj = () => {
    if (aiDjActive) {
      setAiDjActive(false);
      if (manualFadeTimerRef.current !== null) {
        window.clearInterval(manualFadeTimerRef.current);
        manualFadeTimerRef.current = null;
      }
      audioEngine.setEqBand(0, 0);
      audioEngine.setEqBand(1, 0);
      applyDualDeckMix(0);
      return;
    }
    setAiDjActive(true);
    setAutoFadeEnabled(true);
    localStorage.setItem('aurasync_autofade_enabled', 'true');
    // 6.5s Equal-Power + Bass-Swap AI DJ transition with 700ms Deck 2 pre-start
    triggerManualFadeToNext(6500, true);
  };

  // Update 8: Audio-Listening Auto Lyric Sync Engine (only runs when explicitly enabled via AutoSync / Audio Sync)
  // Safely aligns vocal onset within [-2500ms, +2500ms] without ever hiding active lyrics.
  useEffect(() => {
    if ((!autoAudioSync && !isMicSyncActive) || !track.isPlaying || !lyrics || lyrics.isUnsynced || lyrics.lines.length === 0) {
      return;
    }
    const trackKey = `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`;
    if (autoSyncLockedTrackRef.current === trackKey) return;

    const firstVocalMs = lyrics.lines[0].startTimeMs;
    const vocalEnergy = audioFrame.midIntensity * 0.7 + audioFrame.rmsLevel * 0.3;
    const effectivePos = Math.max(0, track.positionMs + lyricsConfig.timingOffsetMs);

    // Only wait briefly during a genuine silent intro, capped at -2500ms so lyrics never disappear
    if (effectivePos >= firstVocalMs && track.positionMs < firstVocalMs + 3000 && vocalEnergy < 0.08) {
      silentIntroMsRef.current += 60;
      if (silentIntroMsRef.current >= 350) {
        silentIntroMsRef.current = 0;
        setLyricsConfig((c) => ({
          ...c,
          timingOffsetMs: Math.max(-2500, c.timingOffsetMs - 250),
        }));
      }
      return;
    }

    // Once vocals are detected or playback passes firstVocalMs + 2500ms, lock for this track
    if (vocalEnergy >= 0.12 || track.positionMs >= firstVocalMs + 2500) {
      autoSyncLockedTrackRef.current = trackKey;
    }
  }, [autoAudioSync, isMicSyncActive, track.isPlaying, track.title, track.artist, track.positionMs, audioFrame.midIntensity, audioFrame.rmsLevel, lyrics, lyricsConfig.timingOffsetMs]);

  const handleLocalAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const parts = cleanName.split(' - ');
    const artist = parts.length > 1 ? parts[0].trim() : 'Local Audio';
    const title = parts.length > 1 ? parts.slice(1).join(' - ').trim() : cleanName;

    loadCustomTrack({
      title: title || 'Local Track',
      artist,
      album: 'Local File',
      coverUrl: FALLBACK_COVER,
      previewUrl: objectUrl,
      durationMs: 180000,
      source: 'Local File',
      kind: 'song',
    });
    e.target.value = '';
  };

  const loadCustomTrack = (selectedTrack: SearchResultTrack, startPositionMs = 0) => {
    hasUserStartedInternalRef.current = true;
    playbackSourceRef.current = 'internal';
    lastExternalTrackRef.current = '';
    setIsExternalSynced(false);
    setSeekRequest(null);
    silentIntroMsRef.current = 0;
    autoSyncLockedTrackRef.current = '';
    const preview = selectedTrack.previewUrl;
    if (isPlayableDirectAudio(preview)) {
      audioEngine.playTrack(preview, startPositionMs);
    } else {
      // Wipe any previous HTMLAudio position so YouTube (Desktop) or async iTunes resolver (Web) plays cleanly
      audioEngine.resetPlayback();
      if (!isDesktopApp) {
        const expectedTitle = selectedTrack.title;
        resolveTrackPlayback(selectedTrack).then((resolved) => {
          if (resolved.previewUrl && isPlayableDirectAudio(resolved.previewUrl)) {
            setTrack((curr) => {
              if (curr.title !== expectedTitle) return curr;
              audioEngine.playTrack(resolved.previewUrl, startPositionMs);
              return {
                ...curr,
                previewUrl: resolved.previewUrl,
                coverUrl: resolved.coverUrl || curr.coverUrl,
                durationMs: resolved.durationMs || curr.durationMs,
                isPlaying: true,
              };
            });
          }
        });
      }
    }
    setTrack({
      player: isDesktopApp ? track.player || 'Spotify' : 'Web Player',
      title: selectedTrack.title,
      artist: selectedTrack.artist,
      album: selectedTrack.album,
      coverUrl: selectedTrack.coverUrl || FALLBACK_COVER,
      previewUrl: preview || '',
      durationMs: selectedTrack.durationMs,
      positionMs: startPositionMs,
      isPlaying: true,
    });

    setRecentlyPlayed((prev) => {
      const next = [
        selectedTrack,
        ...prev.filter((r) => r.title.toLowerCase() !== selectedTrack.title.toLowerCase()),
      ].slice(0, 12);
      try {
        localStorage.setItem('aurasync_recent_tracks_v1', JSON.stringify(next));
      } catch {}
      return next;
    });

    // Single-process debounced & abortable lyrics sync
    syncLyricsForTrack(
      selectedTrack.title,
      selectedTrack.artist,
      selectedTrack.album,
      selectedTrack.durationMs
    );

    // Update ambient lighting colors from cover artwork if in auto mode
    if (lightingConfig.colorMode === 'auto' && selectedTrack.coverUrl) {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        extractDominantColorsFromImage(img).then(({ primary, secondary }) => {
          setLightingConfig((c) => ({ ...c, primaryColor: primary, secondaryColor: secondary }));
        });
      };
      img.src = selectedTrack.coverUrl;
    }
  };

  // Sync desktop glow overlay window lifecycle ONLY from main window when toggle or display target changes
  useEffect(() => {
    if (!isOverlayMode && window.electronAPI) {
      window.electronAPI.syncOverlays(desktopOverlayActive && lightingConfig.enabled, lightingConfig.displayTarget);
    }
  }, [isOverlayMode, desktopOverlayActive, lightingConfig.enabled, lightingConfig.displayTarget]);

  // Forward live state to Electron overlay window ONLY while desktopOverlayActive is enabled
  useEffect(() => {
    if (desktopOverlayActive && window.electronAPI) {
      window.electronAPI.forwardOverlayState({
        lightingConfig,
        lyricsConfig,
        track,
        audioFrame,
        lyrics,
      });
    }
  }, [desktopOverlayActive, lightingConfig, lyricsConfig, track, audioFrame, lyrics]);

  // Listen for Electron tray & system events
  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.getAllDisplays().then((d: any) => {
        if (d && d.length > 0) setDisplays(d);
      });
      window.electronAPI.onOverlayClosedByUser(() => {
        setDesktopOverlayActive(false);
      });
      window.electronAPI.onTrayToggleLighting((enabled: boolean) => {
        setLightingConfig((c) => ({ ...c, enabled }));
      });
      window.electronAPI.onTrayToggleLyrics((enabled: boolean) => {
        setLyricsConfig((c) => ({ ...c, enabled }));
      });
      window.electronAPI.onOverlayUpdate((state: any) => {
        if (state.lightingConfig) setLightingConfig(state.lightingConfig);
        if (state.lyricsConfig) setLyricsConfig(state.lyricsConfig);
        if (state.track) setTrack(state.track);
        if (state.audioFrame) setAudioFrame(state.audioFrame);
        if (state.lyrics) setLyrics(state.lyrics);
      });
    }
  }, []);

  // OVERLAY MODE (Transparent Screen-Saver Borderless Window)
  if (isOverlayMode) {
    const currentLine = lyrics?.lines.find(
      (l) => track.positionMs >= l.startTimeMs && track.positionMs <= l.endTimeMs
    ) || null;

    return (
      <div className="relative w-screen h-screen overflow-hidden bg-transparent select-none">
        <AmbientLightingOverlay config={{ ...lightingConfig, enabled: true }} audioFrame={audioFrame} />
        {lyricsConfig.enabled && (
          <div
            className={`absolute inset-x-0 ${
              lyricsConfig.overlayPosition === 'top'
                ? 'top-12'
                : lyricsConfig.overlayPosition === 'bottom'
                ? 'bottom-16'
                : 'inset-y-0 flex items-center'
            } z-40 pointer-events-none`}
            style={{ opacity: lyricsConfig.overlayOpacity }}
          >
            <LyricsRenderer
              currentLine={currentLine}
              currentTimeMs={Math.max(0, track.positionMs + lyricsConfig.timingOffsetMs)}
              config={lyricsConfig}
            />
          </div>
        )}
      </div>
    );
  }

  // Find active lyric line + upcoming line synced with clamped timing offset
  const effectivePosMs = Math.max(0, track.positionMs + lyricsConfig.timingOffsetMs);
  const currentLineIndex = (() => {
    if (!lyrics || lyrics.lines.length === 0) return -1;
    if (effectivePosMs < lyrics.lines[0].startTimeMs) return -1;
    const exactIdx = lyrics.lines.findIndex(
      (l) => effectivePosMs >= l.startTimeMs && effectivePosMs <= l.endTimeMs
    );
    if (exactIdx !== -1) return exactIdx;
    for (let i = lyrics.lines.length - 1; i >= 0; i--) {
      if (effectivePosMs >= lyrics.lines[i].startTimeMs) return i;
    }
    return 0;
  })();

  const currentLine = (() => {
    if (!lyrics || lyrics.lines.length === 0) return null;
    if (currentLineIndex === -1) {
      return {
        startTimeMs: 0,
        endTimeMs: lyrics.lines[0].startTimeMs,
        text: '♪',
        words: [{ word: '♪', startTimeMs: 0, endTimeMs: lyrics.lines[0].startTimeMs }],
      };
    }
    return lyrics.lines[currentLineIndex];
  })();

  const prevLine =
    lyrics && lyrics.lines.length > 0 && currentLineIndex > 0
      ? lyrics.lines[currentLineIndex - 1]
      : null;

  const nextLine =
    lyrics && lyrics.lines.length > 0
      ? currentLineIndex === -1
        ? lyrics.lines[0]
        : lyrics.lines[currentLineIndex + 1] || null
      : null;

  // Send playback commands: Spotify Web API, Desktop GSMTC, OR internal audioEngine — NEVER both at once
  const sendCommand = (cmd: string, data?: any) => {
    if (isSpotifySynced) {
      audioEngine.pause();
      if (cmd === 'PlayPause') {
        const nextPlaying = !track.isPlaying;
        setTrack((t) => ({ ...t, isPlaying: nextPlaying }));
        sendSpotifyPlaybackCommand(nextPlaying ? 'play' : 'pause').then((r) => {
          if (!r.ok && r.error) setSpotifyStatusMessage(r.error);
          else window.setTimeout(() => syncSpotifyPlaybackOnce(), 450);
        });
      } else if (cmd === 'NextTrack') {
        sendSpotifyPlaybackCommand('next').then((r) => {
          if (!r.ok && r.error) setSpotifyStatusMessage(r.error);
          else window.setTimeout(() => syncSpotifyPlaybackOnce(), 450);
        });
      } else if (cmd === 'PrevTrack') {
        sendSpotifyPlaybackCommand('previous').then((r) => {
          if (!r.ok && r.error) setSpotifyStatusMessage(r.error);
          else window.setTimeout(() => syncSpotifyPlaybackOnce(), 450);
        });
      }
      return;
    }

    if (isExternalSynced) {
      audioEngine.pause();
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ command: cmd, data }));
      }
      if (cmd === 'PlayPause') {
        setTrack((t) => ({ ...t, isPlaying: !t.isPlaying }));
      }
      return;
    }

    if (cmd === 'PlayPause') {
      if (track.isPlaying) {
        audioEngine.pause();
        setTrack((t) => ({ ...t, isPlaying: false }));
      } else {
        if (hasDirectAudio) {
          audioEngine.playTrack(track.previewUrl, track.positionMs);
        } else {
          audioEngine.pause();
        }
        setTrack((t) => ({ ...t, isPlaying: true }));
      }
    } else if (cmd === 'NextTrack') {
      if (queue.length > 0) {
        const [nextQueued, ...rest] = queue;
        setQueue(rest);
        loadCustomTrack(nextQueued);
        return;
      }
      if (upcomingTrack) {
        loadCustomTrack(upcomingTrack);
      } else {
        const nextTrack = realPopularPool[0] || POPULAR_TRACKS[0];
        loadCustomTrack(nextTrack);
      }
    } else if (cmd === 'PrevTrack') {
      const currentIndex = realPopularPool.findIndex((p) => p.title.toLowerCase() === track.title.toLowerCase());
      const prevTrack = realPopularPool[(currentIndex - 1 + realPopularPool.length) % realPopularPool.length] || POPULAR_TRACKS[0];
      loadCustomTrack(prevTrack);
    }
  };

  const showTemporaryVideoNotice = (msg: string) => {
    setVideoNotice(msg);
    window.setTimeout(() => {
      setVideoNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const toggleVideoPlayback = () => {
    setIsVideoMode((prev) => !prev);
  };

  const handleSeekToTime = (positionMs: number) => {
    const newPos = Math.max(0, Math.min(track.durationMs || positionMs, positionMs));
    setTrack((t) => ({ ...t, positionMs: newPos }));
    if (isExternalSynced && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ command: 'Seek', data: { position_ms: newPos } }));
    } else if (hasDirectAudio) {
      audioEngine.seek(newPos);
    } else {
      setSeekRequest((prev) => ({ positionMs: newPos, seq: (prev?.seq ?? 0) + 1 }));
    }
  };

  const handleSeekDelta = (deltaMs: number) => {
    const newPos = Math.max(0, Math.min(track.durationMs, track.positionMs + deltaMs));
    handleSeekToTime(newPos);
  };

  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className={`relative flex flex-col h-[100dvh] w-full select-none overflow-hidden transition-colors duration-300 ${
        isLightMode ? 'text-slate-900' : 'text-slate-100'
      }`}
      style={{
        background: isLightMode
          ? `radial-gradient(circle at 18% 12%, ${lightingConfig.primaryColor}48 0%, transparent 56%), radial-gradient(circle at 82% 85%, ${lightingConfig.secondaryColor}3d 0%, transparent 60%), linear-gradient(135deg, color-mix(in srgb, ${lightingConfig.primaryColor} 16%, #f4f6fb) 0%, color-mix(in srgb, ${lightingConfig.secondaryColor} 12%, #eaedf6) 100%)`
          : `radial-gradient(circle at 18% 12%, ${lightingConfig.primaryColor}5a 0%, transparent 58%), radial-gradient(circle at 82% 85%, ${lightingConfig.secondaryColor}4d 0%, transparent 62%), linear-gradient(135deg, color-mix(in srgb, ${lightingConfig.primaryColor} 24%, #070913) 0%, color-mix(in srgb, ${lightingConfig.secondaryColor} 20%, #090b14) 55%, #06070d 100%)`,
      }}
    >
      {/* Title Bar (Frosted VisionOS Glass) */}
      <div className="min-h-11 bg-white/[0.03] backdrop-blur-3xl border-b border-white/[0.1] flex flex-wrap md:flex-nowrap items-center justify-between gap-2 px-3 sm:px-4 py-1.5 shrink-0 [app-region:drag] z-40 relative">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-indigo-500 to-pink-500 flex items-center justify-center text-[10px] font-black text-white shadow-md">
            A
          </div>
          <span className="font-bold text-xs tracking-widest text-white/90">AURASYNC</span>
          <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/[0.06] text-white/40 font-mono">
            PRO
          </span>
        </div>

        {/* Center Live Search & Sync Bar */}
        <div className="relative order-3 md:order-2 w-full md:w-auto md:flex-1 max-w-md md:mx-4 [app-region:no-drag]">
          <div
            onClick={() => {
              if (activeUpdate === 'v4' || activeUpdate === 'v5' || activeUpdate === 'v6' || activeUpdate === 'v7' || activeUpdate === 'v8') setIsSearchOverlayOpen(true);
            }}
            className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.07] backdrop-blur-2xl border border-white/[0.14] hover:border-white/30 transition-all text-xs cursor-text shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
          >
            <span className="text-white/50 text-[11px]">⌕</span>
            <input
              type="text"
              placeholder="Search songs, artists... (Ctrl+K)"
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              onFocus={() => {
                if (activeUpdate === 'v4' || activeUpdate === 'v5' || activeUpdate === 'v6' || activeUpdate === 'v7' || activeUpdate === 'v8') {
                  setIsSearchOverlayOpen(true);
                } else {
                  setIsSearchFocused(true);
                }
              }}
              className="w-full bg-transparent border-0 text-xs text-white placeholder-white/40 focus:outline-none [app-region:no-drag]"
            />
            <kbd className="hidden sm:inline-block text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-white/40">
              Ctrl+K
            </kbd>
            {searchQuery && (
              <button
                onClick={() => { setSearchQuery(''); setSearchResults([]); }}
                className="text-white/40 hover:text-white text-xs"
              >
                ✕
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          {isSearchFocused && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-[#0d0f17]/95 backdrop-blur-2xl border border-white/10 rounded-2xl p-2 shadow-2xl z-50 space-y-1 max-h-72 overflow-y-auto">
              {searchResults.map((r, i) => (
                <div
                  key={i}
                  onMouseDown={() => {
                    loadCustomTrack(r);
                    setIsSearchFocused(false);
                    setSearchQuery('');
                  }}
                  className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 cursor-pointer transition-colors"
                >
                  <img src={r.coverUrl} className="w-8 h-8 rounded-lg object-cover shadow" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-white truncate">{r.title}</div>
                    <div className="text-[10px] text-white/50 truncate">{r.artist}</div>
                  </div>
                  <span className="text-xs text-indigo-400 font-bold">▶</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Tools & Window Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 order-2 md:order-3 [app-region:no-drag]">
          <input
            ref={localAudioInputRef}
            type="file"
            accept="audio/*"
            onChange={handleLocalAudioUpload}
            className="hidden"
          />
          {isDesktopApp ? (
            <select
              value={track.player}
              onChange={(e) => setTrack((t) => ({ ...t, player: e.target.value }))}
              className="hidden sm:inline-block bg-white/[0.04] border border-white/[0.08] rounded-full px-2.5 py-1 text-[11px] font-medium text-white/70 cursor-pointer hover:border-white/20 transition-colors"
            >
              <option value="Spotify">🟢 Spotify</option>
              <option value="Amazon Music">🔵 Amazon Music</option>
              <option value="Apple Music">🔴 Apple Music</option>
              <option value="System Media">🪟 Windows Media</option>
            </select>
          ) : null}
          {/* Local Audio Upload (Desktop Bar) */}
          {!isDesktopApp && (
            <button
              onClick={() => localAudioInputRef.current?.click()}
              className="hidden md:flex px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.1] text-white/80 transition-all items-center gap-1"
              title="Play a local audio file (MP3, WAV, M4A, OGG)"
            >
              <Upload className="w-3 h-3" />
              <span>Local Audio</span>
            </button>
          )}

          {/* StandBy Vinyl Button (Desktop Bar — mobile uses bottom nav) */}
          <button
            onClick={() => setIsStandbyVinyl(true)}
            className="hidden md:flex px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.1] text-white/80 transition-all items-center gap-1"
            title="Open Fullscreen Vinyl StandBy Mode"
          >
            <Disc3 className="w-3.5 h-3.5" />
            <span>Vinyl</span>
          </button>

          {/* Mic / Live System Audio Toggle */}
          <button
            onClick={handleToggleMic}
            className={`hidden sm:flex px-2.5 py-1 rounded-full text-[11px] font-medium transition-all items-center gap-1.5 border ${
              isMicSyncActive
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                : 'bg-white/[0.04] border-white/[0.08] text-white/60 hover:text-white'
            }`}
            title="Capture Live Microphone Audio"
          >
            <span>🎙️</span>
            <span>{isMicSyncActive ? 'Sync: ON' : 'Audio Sync'}</span>
          </button>

          {/* Update Version Switcher (U1 - U8) */}
          <div className="hidden lg:flex items-center bg-white/[0.04] border border-white/[0.08] rounded-full p-0.5 text-[10px] font-semibold">
            {(['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'] as const).map((ver) => (
              <button
                key={ver}
                onClick={() => {
                  setActiveUpdate(ver);
                  if (ver === 'v1') {
                    setLyricsConfig((c) => ({ ...c, wordBlur: 0 }));
                    setIsLumnCenterOpen(false);
                  } else if (ver === 'v2') {
                    setLyricsConfig((c) => ({ ...c, wordBlur: 0.9 }));
                    setIsLumnCenterOpen(false);
                  } else if (ver === 'v3') {
                    setLyricsConfig((c) => ({ ...c, wordBlur: c.wordBlur ?? 0.9 }));
                    setIsLumnCenterOpen(true);
                  } else {
                    setLyricsConfig((c) => ({ ...c, wordBlur: c.wordBlur ?? 0.9 }));
                    setIsLumnCenterOpen(false);
                  }
                }}
                className={`px-2 py-0.5 rounded-full transition-all ${
                  activeUpdate === ver
                    ? 'bg-white/20 text-white shadow'
                    : 'text-white/45 hover:text-white/80'
                }`}
                title={
                  ver === 'v1'
                    ? 'Update 1: Classic Single-Line Studio'
                    : ver === 'v2'
                    ? 'Update 2: Vertical Kinetic & Video Studio'
                    : ver === 'v3'
                    ? 'Update 3: Lumn Control Center & Blur Tuning'
                    : ver === 'v4'
                    ? 'Update 4: Unified Search, Queue & Zero-Glitch Sync'
                    : ver === 'v5'
                    ? 'Update 5: VisionOS Glass, Home Redesign & DJ Console'
                    : ver === 'v6'
                    ? 'Update 6: Auto/Scroll Lyrics Seek, Song-Adaptive Themes & DJ Help'
                    : ver === 'v7'
                    ? 'Update 7: iDJ Live / djay Dual-Turntable Rig, Tonearms, Scratching & vjay VideoMix'
                    : 'Update 8 (Main): AutoMix DSP Engine, Spotify Sync & Pro DJ Console'
                }
              >
                {ver === 'v1' ? 'U1' : ver === 'v2' ? 'U2' : ver === 'v3' ? 'U3' : ver === 'v4' ? 'U4' : ver === 'v5' ? 'U5' : ver === 'v6' ? 'U6' : ver === 'v7' ? 'U7' : 'U8'}
              </button>
            ))}
          </div>

          {/* Queue & Recommendations Toggle (Desktop Bar) */}
          <button
            onClick={() => setIsQueueOpen((prev) => !prev)}
            className={`hidden md:flex px-2.5 py-1 rounded-full text-[11px] font-medium transition-all items-center gap-1 border ${
              isQueueOpen
                ? 'bg-indigo-500/25 border-indigo-400/50 text-indigo-200'
                : 'bg-white/[0.04] border-white/[0.08] text-white/70 hover:text-white'
            }`}
            title="Toggle Queue & Smart Recommendations"
          >
            <ListMusic className="w-3.5 h-3.5" />
            {queue.length > 0 && <span className="text-[10px] font-mono">{queue.length}</span>}
          </button>

          {/* Persistent Dark / Light Mode Toggle (Desktop Bar) */}
          <button
            onClick={() => {
              const next = !isLightMode;
              setIsLightMode(next);
              localStorage.setItem('aurasync_theme_mode', next ? 'light' : 'dark');
            }}
            className="hidden md:flex p-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-white/70 hover:text-white transition-all"
            title={isLightMode ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          >
            {isLightMode ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>

          {/* Integrated Spotify Connect / Status (Web Mode) or Spotify Desktop Player */}
          {isDesktopApp ? (
            <button
              onClick={() => window.electronAPI?.openSpotifyPlayer?.(searchQuery || undefined)}
              className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 rounded-full text-[11px] font-medium text-emerald-300 hover:text-emerald-200 transition-all flex items-center gap-1.5"
              title="Open Integrated Spotify Web Player inside AuraSync"
            >
              <span>🟢</span>
              <span>Spotify</span>
            </button>
          ) : (
            <button
              onClick={() => {
                if (spotifyConnected) {
                  setActiveTab('players');
                } else {
                  playbackSourceRef.current = 'external';
                  startSpotifyLogin().catch((err) => {
                    setSpotifyStatusMessage(err?.message || 'Could not start Spotify login.');
                    setActiveTab('players');
                  });
                }
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all flex items-center gap-1.5 border ${
                spotifyConnected
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
              }`}
              title={spotifyConnected ? 'Spotify Connected — view status' : 'Connect Spotify'}
            >
              <span>🟢</span>
              <span className="hidden sm:inline">{spotifyConnected ? 'Spotify Live' : 'Connect Spotify'}</span>
            </button>
          )}

          {/* Motion Artwork Mode (Desktop Bar) */}
          <button
            onClick={() => setIsMotionArtMode(true)}
            className="hidden md:flex px-2.5 py-1 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-full text-[11px] font-medium text-white/70 hover:text-white transition-all items-center gap-1"
            title="Open Fullscreen Motion Artwork & Lock-Screen Controls (M)"
          >
            <span>🖼️</span>
            <span>Motion Art</span>
          </button>

          {/* Theater Mode */}
          <button
            onClick={() => {
              setIsTheaterMode(true);
              try {
                if (window.innerWidth < 768) {
                  (screen.orientation as any)?.lock?.('landscape').catch(() => {});
                }
              } catch {}
            }}
            className="px-2.5 py-1 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-full text-[11px] font-medium text-white/70 hover:text-white transition-all flex items-center gap-1"
            title="Open Fullscreen Theater Experience"
          >
            <span>⛶</span>
            <span>Theater</span>
          </button>

          {/* Desktop Edge Glow */}
          <button
            onClick={() => {
              setDesktopOverlayActive((prev) => {
                const next = !prev;
                if (next) {
                  setLightingConfig((c) => ({ ...c, enabled: true }));
                } else {
                  window.electronAPI?.closeDesktopOverlay?.();
                  window.electronAPI?.syncOverlays?.(false, lightingConfig.displayTarget);
                }
                return next;
              });
            }}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all flex items-center gap-1 border ${
              desktopOverlayActive
                ? 'bg-indigo-600 border-indigo-400 text-white animate-pulse'
                : 'bg-white/[0.04] border-white/[0.08] text-white/70 hover:text-white'
            }`}
            title="Toggle Desktop Screen-Edge Ambient Glow (Click-through)"
          >
            <span>✨</span>
            <span>{desktopOverlayActive ? 'Glow: ON' : 'Desktop Glow'}</span>
          </button>
        </div>

        {/* Native Windows titleBarOverlay spacer (Desktop only) */}
        {isDesktopApp && <div className="w-32 shrink-0 [app-region:no-drag]" />}
      </div>

      {/* Main Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar (Frosted Glass — Desktop/Tablet) */}
        <div className="hidden md:flex w-56 bg-white/[0.03] backdrop-blur-3xl border-r border-white/[0.1] flex-col justify-between p-3 shrink-0 shadow-[inset_-1px_0_0_rgba(255,255,255,0.05)]">
          <div className="space-y-6">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-white/30 px-3 mb-2">
                Modules
              </div>
              <div className="space-y-1">
                <button
                  onClick={() => setActiveTab('home')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'home'
                      ? 'bg-white/[0.08] text-white border border-white/10 shadow-sm'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="text-sm">🏠</span>
                  <span>Dashboard</span>
                </button>
                <button
                  onClick={() => setActiveTab('lighting')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'lighting'
                      ? 'bg-white/[0.08] text-white border border-white/10 shadow-sm'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="text-sm">✨</span>
                  <span>Ambient Lighting</span>
                  {lightingConfig.enabled && (
                    <span className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('lyrics')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'lyrics'
                      ? 'bg-white/[0.08] text-white border border-white/10 shadow-sm'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="text-sm">🎤</span>
                  <span>Lyrics Studio</span>
                  {lyricsConfig.enabled && (
                    <span className="ml-auto w-1.5 h-1.5 rounded-full bg-rose-400" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-white/30 px-3 mb-2">
                System
              </div>
              <div className="space-y-1">
                <button
                  onClick={() => setActiveTab('players')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'players'
                      ? 'bg-white/[0.08] text-white border border-white/10 shadow-sm'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="text-sm">🎵</span>
                  <span>Music Players</span>
                </button>
                <button
                  onClick={() => setActiveTab('displays')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'displays'
                      ? 'bg-white/[0.08] text-white border border-white/10 shadow-sm'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="text-sm">🖥️</span>
                  <span>Display Setup</span>
                </button>
                <button
                  onClick={() => setActiveTab('themes')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'themes'
                      ? 'bg-white/[0.08] text-white border border-white/10 shadow-sm'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="text-sm">🎨</span>
                  <span>Themes & Visuals</span>
                </button>
                <button
                  onClick={() => setActiveTab('settings')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    activeTab === 'settings'
                      ? 'bg-white/[0.08] text-white border border-white/10 shadow-sm'
                      : 'text-white/40 hover:text-white/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="text-sm">⚙️</span>
                  <span>Settings</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6 md:p-8 pb-24 md:pb-8 bg-transparent">
          {/* TAB 1: HOME DASHBOARD */}
          {activeTab === 'home' && (
            <div className="max-w-5xl mx-auto space-y-6 sm:space-y-8">
              {/* Top Banner with DJ Studio Button & Quick Toggles (Hidden on mobile so player is front-and-center) */}
              <div className="hidden md:flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setIsDjModalOpen(true)}
                    className="px-3.5 py-2 rounded-2xl bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_28px_rgba(0,0,0,0.4)] text-xs font-bold text-white flex items-center gap-2 transition-all hover:-translate-y-0.5 active:translate-y-0 shrink-0"
                  >
                    <span>🎛️</span>
                    <span>DJ Studio</span>
                  </button>
                  <div>
                    <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2 flex-wrap">
                      Unified Music Studio
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-white/50 border border-white/[0.08]">
                        LUMN + VERCI
                      </span>
                    </h1>
                    <p className="text-[11px] sm:text-xs text-white/45 mt-0.5">
                      Real-time edge ambient bloom, interactive vinyl & synced lyrics.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Mood Badge */}
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono">
                    <span className="text-white/40 text-[10px]">MOOD:</span>
                    <span className="font-bold text-white text-[11px] uppercase tracking-wider">{currentMood}</span>
                  </div>

                  {/* Ambient Lighting Quick Toggle */}
                  <button
                    onClick={() => setLightingConfig((c) => ({ ...c, enabled: !c.enabled }))}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all border ${
                      lightingConfig.enabled
                        ? 'bg-white/10 border-white/25 text-white shadow-sm'
                        : 'bg-white/[0.02] border-white/[0.06] text-white/30 hover:text-white/60'
                    }`}
                  >
                    <span>✨</span>
                    <span>Lighting: {lightingConfig.enabled ? 'ON' : 'OFF'}</span>
                  </button>

                  {/* Lyrics Quick Toggle */}
                  <button
                    onClick={() => setLyricsConfig((c) => ({ ...c, enabled: !c.enabled }))}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all border ${
                      lyricsConfig.enabled
                        ? 'bg-white/10 border-white/25 text-white shadow-sm'
                        : 'bg-white/[0.02] border-white/[0.06] text-white/30 hover:text-white/60'
                    }`}
                  >
                    <span>🎤</span>
                    <span>Lyrics: {lyricsConfig.enabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>

              {/* Now Playing Card & Live Stage */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                {/* Album Art & Controls (5 cols) */}
                <div className="lg:col-span-5 min-w-0 relative bg-[#0b0d13]/70 backdrop-blur-2xl border border-white/[0.08] rounded-3xl p-4 sm:p-6 shadow-2xl flex flex-col justify-between overflow-hidden">
                  {/* TryLumn Ambient Background Glow Halo */}
                  <div
                    className="absolute -top-12 -left-12 w-64 h-64 rounded-full opacity-40 blur-3xl pointer-events-none transition-all duration-700"
                    style={{ background: lightingConfig.primaryColor }}
                  />

                  <div className="space-y-5 relative z-10">
                    {/* Album Artwork */}
                    <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-2xl border border-white/10 group">
                      <img
                        src={track.coverUrl || FALLBACK_COVER}
                        alt={track.album}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = FALLBACK_COVER;
                        }}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-white/90 bg-black/50 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
                          {track.player}
                        </span>
                        <span className="text-[11px] font-bold text-emerald-400 bg-black/50 backdrop-blur-md px-3 py-1 rounded-full border border-emerald-500/30 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE
                        </span>
                      </div>
                    </div>

                    <div>
                      <h2 className="text-2xl font-extrabold text-white tracking-tight truncate">{track.title}</h2>
                      <p className="text-sm font-medium text-white/60 truncate mt-0.5">{track.artist}</p>
                      <p className="text-xs text-white/40 truncate mt-0.5">{track.album}</p>
                    </div>
                  </div>

                  {/* Playback Progress Slider & Media Controls */}
                  <div className="space-y-5 mt-6 relative z-10">
                    <div>
                      <input
                        type="range"
                        min="0"
                        max={track.durationMs}
                        value={track.positionMs}
                        onChange={(e) => {
                          const newPos = parseInt(e.target.value);
                          setTrack((t) => ({ ...t, positionMs: newPos }));
                          if (isExternalSynced && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                            wsRef.current.send(JSON.stringify({ command: 'Seek', data: { position_ms: newPos } }));
                          } else {
                            audioEngine.seek(newPos);
                          }
                        }}
                        className="w-full accent-indigo-500 h-1.5 bg-white/10 rounded-lg cursor-pointer hover:bg-white/20 transition-colors"
                      />
                      <div className="flex justify-between text-[11px] font-mono text-white/40 mt-1.5">
                        <span>{formatTime(track.positionMs)}</span>
                        <span>{formatTime(track.durationMs)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-4">
                      <button
                        onClick={() => sendCommand('PrevTrack')}
                        className="w-11 h-11 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_32px_rgba(0,0,0,0.45)] text-white flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.16] hover:border-white/35 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_12px_36px_rgba(0,0,0,0.55)] active:translate-y-0 active:scale-95"
                        title="Previous Track"
                      >
                        <SkipBack className="w-4 h-4 fill-white/90 text-white" />
                      </button>
                      <button
                        onClick={() => sendCommand('PlayPause')}
                        className="w-14 h-14 rounded-full bg-white/[0.12] backdrop-blur-2xl border border-white/25 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.38),0_10px_36px_rgba(0,0,0,0.5)] text-white flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.2] hover:border-white/40 hover:shadow-[inset_0_1px_2px_rgba(255,255,255,0.55),0_14px_40px_rgba(0,0,0,0.6)] active:translate-y-0 active:scale-95"
                        title={track.isPlaying ? 'Pause' : 'Play'}
                      >
                        {track.isPlaying ? (
                          <Pause className="w-6 h-6 fill-white text-white" />
                        ) : (
                          <Play className="w-6 h-6 fill-white text-white ml-0.5" />
                        )}
                      </button>
                      <button
                        onClick={() => sendCommand('NextTrack')}
                        className="w-11 h-11 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_32px_rgba(0,0,0,0.45)] text-white flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.16] hover:border-white/35 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_12px_36px_rgba(0,0,0,0.55)] active:translate-y-0 active:scale-95"
                        title="Next Track"
                      >
                        <SkipForward className="w-4 h-4 fill-white/90 text-white" />
                      </button>
                    </div>

                    {/* Master Speaker Volume Slider */}
                    <div className="flex items-center gap-3 px-1 pt-1">
                      <button
                        onClick={() => {
                          const nextVol = volume === 0 ? 85 : 0;
                          setVolume(nextVol);
                          audioEngine.setVolume(nextVol / 100);
                        }}
                        className="text-xs text-white/60 hover:text-white transition-colors w-5 text-center"
                        title={volume === 0 ? 'Unmute' : 'Mute'}
                      >
                        {volume === 0 ? '🔇' : volume < 40 ? '🔉' : '🔊'}
                      </button>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={volume}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          setVolume(val);
                          audioEngine.setVolume(val / 100);
                        }}
                        className="flex-1 accent-white/80 h-1 bg-white/10 rounded-lg cursor-pointer"
                        title={`Volume: ${volume}%`}
                      />
                      <span className="text-[10px] font-mono text-white/40 w-8 text-right">{volume}%</span>
                    </div>

                    {/* Quick Track Switcher Chips */}
                    <div className="pt-3 border-t border-white/[0.06]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-2">
                        Instant Hit Tracks:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {POPULAR_TRACKS.map((t, idx) => (
                          <button
                            key={idx}
                            onClick={() => loadCustomTrack(t)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border ${
                              track.title === t.title
                                ? 'bg-white/15 border-white/30 text-white shadow'
                                : 'bg-white/[0.03] border-white/[0.06] text-white/60 hover:text-white hover:bg-white/[0.08]'
                            }`}
                          >
                            ▶ {t.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Synchronized Stage Preview (7 cols) */}
                <div className="lg:col-span-7 min-w-0 flex flex-col gap-6">
                  {/* Ambient Border Glow & Kinetic Typography / Vinyl Stage */}
                  <div className="relative w-full min-h-[420px] sm:min-h-[460px] flex-1 bg-white/[0.04] backdrop-blur-2xl rounded-3xl border border-white/[0.09] shadow-2xl overflow-hidden flex flex-col justify-between">
                    {/* Live Screen Edge Glow Overlay Preview */}
                    <AmbientLightingOverlay config={lightingConfig} audioFrame={audioFrame} isPreview />

                    {/* Stage Mode Switcher (Lyrics vs Interactive Vinyl) */}
                    <div className="relative z-30 flex items-center justify-between px-4 sm:px-6 pt-4">
                      <div className="inline-flex items-center p-1 rounded-full bg-black/35 backdrop-blur-xl border border-white/10 text-[11px] font-semibold">
                        <button
                          onClick={() => setStageViewMode('lyrics')}
                          className={`px-3 py-1 rounded-full transition-all ${
                            stageViewMode === 'lyrics'
                              ? 'bg-white/20 text-white shadow'
                              : 'text-white/55 hover:text-white'
                          }`}
                        >
                          🎤 Lyrics
                        </button>
                        <button
                          onClick={() => setStageViewMode('vinyl')}
                          className={`px-3 py-1 rounded-full transition-all ${
                            stageViewMode === 'vinyl'
                              ? 'bg-white/20 text-white shadow'
                              : 'text-white/55 hover:text-white'
                          }`}
                        >
                          💿 Vinyl Player
                        </button>
                      </div>
                      <button
                        onClick={() => setIsStandbyVinyl(true)}
                        className="px-2.5 py-1 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/10 text-[10px] font-mono text-white/75 transition-all"
                        title="Open Fullscreen StandBy Vinyl"
                      >
                        ⛶ StandBy
                      </button>
                    </div>

                    {stageViewMode === 'vinyl' ? (
                      <div className="flex-1 relative z-20 p-2 sm:p-4">
                        <VinylPlayer
                          track={track}
                          audioFrame={audioFrame}
                          primaryColor={lightingConfig.primaryColor}
                          secondaryColor={lightingConfig.secondaryColor}
                          currentLine={currentLine}
                          isAudioReactive={!isSpotifySynced && !isExternalSynced}
                          isFavorite={favorites.some((f) => f.title.toLowerCase() === track.title.toLowerCase())}
                          volume={volume}
                          onVolumeChange={(val) => {
                            setVolume(val);
                            audioEngine.setVolume(val / 100);
                            if (isSpotifySynced) sendSpotifyPlaybackCommand('volume', val);
                          }}
                          onToggleFavorite={() =>
                            toggleFavoriteTrack({
                              title: track.title,
                              artist: track.artist,
                              album: track.album,
                              coverUrl: track.coverUrl || '',
                              previewUrl: track.previewUrl,
                              durationMs: track.durationMs,
                            })
                          }
                          onToggleStandby={() => setIsStandbyVinyl(true)}
                          onSwitchToLyrics={() => setStageViewMode('lyrics')}
                          onPlayPause={() => sendCommand('PlayPause')}
                          onPrev={() => sendCommand('PrevTrack')}
                          onNext={() => sendCommand('NextTrack')}
                          onSeek={(newPos) => {
                            setTrack((t) => ({ ...t, positionMs: newPos }));
                            if (isExternalSynced && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                              wsRef.current.send(JSON.stringify({ command: 'Seek', data: { position_ms: newPos } }));
                            } else {
                              audioEngine.seek(newPos);
                            }
                          }}
                        />
                      </div>
                    ) : (
                      <>
                        {/* Active Kinetic Lyrics / Translations */}
                        <div className="flex-1 flex items-center justify-center px-4 sm:px-8 py-6 relative z-20">
                          <LyricsRenderer
                            currentLine={currentLine}
                            nextLine={nextLine}
                            allLines={lyrics?.lines}
                            currentLineIndex={currentLineIndex}
                            isUnsynced={lyrics?.isUnsynced}
                            onSeekToTime={(ms) => {
                              setTrack((t) => ({ ...t, positionMs: ms }));
                              audioEngine.seek(ms);
                            }}
                            currentTimeMs={effectivePosMs}
                            config={lyricsConfig}
                          />
                        </div>

                        {/* Style Option Bar (Below Lyrics / Translations) */}
                        <div className="relative z-20 px-4 sm:px-6 py-4 border-t border-white/[0.06] bg-black/20 backdrop-blur-md flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold text-white/50 uppercase tracking-widest bg-white/[0.04] px-3 py-1 rounded-full border border-white/5">
                              Style: {lyricsConfig.style.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() =>
                                toggleFavoriteTrack({
                                  title: track.title,
                                  artist: track.artist,
                                  album: track.album,
                                  coverUrl: track.coverUrl || '',
                                  previewUrl: track.previewUrl,
                                  durationMs: track.durationMs,
                                })
                              }
                              className={`p-2 rounded-xl border transition-all ${
                                favorites.some((f) => f.title.toLowerCase() === track.title.toLowerCase())
                                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-400'
                                  : 'bg-white/[0.06] border-white/10 text-white/60 hover:text-white'
                              }`}
                              title="Favorite Track"
                            >
                              <Heart className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setIsStyleModalOpen(true)}
                              className="px-3.5 py-1.5 bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-semibold text-white rounded-xl transition-all shadow-sm"
                            >
                              Gallery (13 Styles) ➔
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Audio Visualizer Bar (Opened via E / V shortcut) */}
                  {showEqualizer && (
                    <AudioVisualizerSuite frame={audioFrame} accentColor={lightingConfig.primaryColor} isPlaying={track.isPlaying} />
                  )}
                </div>
              </div>

              {/* Update 5/6/7/8: Glassmorphic Home Content Sections & DJ Control Center */}
              {(activeUpdate === 'v5' || activeUpdate === 'v6' || activeUpdate === 'v7' || activeUpdate === 'v8') && (
                <div className="space-y-8 pt-2">
                  {/* Recently Played & Favorites Row */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="p-5 rounded-3xl bg-white/[0.03] backdrop-blur-2xl border border-white/[0.08] space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-white/60">Recently Played</h3>
                        <span className="text-[10px] font-mono text-white/35">{recentlyPlayed.length} tracks</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {(recentlyPlayed.length > 0 ? recentlyPlayed : POPULAR_TRACKS.slice(0, 3)).slice(0, 6).map((item, i) => (
                          <div
                            key={i}
                            onClick={() => loadCustomTrack(item)}
                            className="p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] cursor-pointer transition-all hover:-translate-y-0.5 group"
                          >
                            <img src={item.coverUrl} alt={item.title} className="w-full aspect-square rounded-xl object-cover mb-2 shadow" />
                            <div className="text-xs font-semibold truncate">{item.title}</div>
                            <div className="text-[10px] opacity-50 truncate">{item.artist}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-5 rounded-3xl bg-white/[0.03] backdrop-blur-2xl border border-white/[0.08] space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-widest text-white/60">Favorites & Continue Listening</h3>
                        <span className="text-[10px] font-mono text-rose-300/70">{favorites.length} saved</span>
                      </div>
                      <div className="space-y-2">
                        {(favorites.length > 0 ? favorites : POPULAR_TRACKS.slice(1, 5)).slice(0, 4).map((item, i) => (
                          <div
                            key={i}
                            onClick={() => loadCustomTrack(item)}
                            className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] cursor-pointer transition-all"
                          >
                            <img src={item.coverUrl} alt={item.title} className="w-10 h-10 rounded-xl object-cover shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-semibold truncate">{item.title}</div>
                              <div className="text-[10px] opacity-55 truncate">{item.artist}</div>
                            </div>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10">Play</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Recommended Mixes & Personal Collections */}
                  <div className="p-5 rounded-3xl bg-white/[0.03] backdrop-blur-2xl border border-white/[0.08] space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-white/60">
                      Recommended Mixes & Personal Collections
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { title: 'Late Night Synthwave', subtitle: 'Ambient • Electronic', track: POPULAR_TRACKS[0] },
                        { title: 'After Hours Drive', subtitle: 'The Weeknd Mix', track: POPULAR_TRACKS[1] },
                        { title: 'Neon Pop Energy', subtitle: 'Dua Lipa • Dance', track: POPULAR_TRACKS[2] },
                        { title: 'Starlight Chill', subtitle: 'Curated Collection', track: POPULAR_TRACKS[3] },
                      ].map((mix, idx) => (
                        <div
                          key={idx}
                          onClick={() => loadCustomTrack(mix.track)}
                          className="p-3.5 rounded-2xl bg-gradient-to-br from-white/[0.06] to-white/[0.02] hover:from-white/[0.12] border border-white/[0.08] cursor-pointer transition-all hover:-translate-y-0.5"
                        >
                          <div className="text-xs font-bold truncate">{mix.title}</div>
                          <div className="text-[10px] opacity-50 mt-1 truncate">{mix.subtitle}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: AMBIENT LIGHTING (LUMN) */}
          {activeTab === 'lighting' && (
            <div className="max-w-4xl mx-auto space-y-8">
              <div className="flex items-center justify-between border-b border-slate-800 pb-5">
                <div>
                  <h2 className="text-2xl font-bold text-white">Ambient Screen-Edge Lighting</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Transform your display perimeter into soft, beat-reactive ambient lighting.
                  </p>
                </div>
                <button
                  onClick={() =>
                    setLightingConfig({
                      enabled: true,
                      mode: 'music_sync',
                      colorMode: 'gradient',
                      primaryColor: '#6366f1',
                      secondaryColor: '#ec4899',
                      brightness: 110,
                      intensity: 85,
                      thickness: 42,
                      spread: 95,
                      speed: 1.2,
                      musicSync: true,
                      displayTarget: 'primary',
                    })
                  }
                  className="text-xs text-slate-400 hover:text-white underline font-medium"
                >
                  Reset Settings
                </button>
              </div>

              {/* Desktop Screen-Edge Glow Launcher Card */}
              <div className="bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-slate-900/60 border border-indigo-500/30 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">Desktop Perimeter Ambient Glow</span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${desktopOverlayActive ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-400'}`}>
                      {desktopOverlayActive ? '● ACTIVE ON MONITOR' : '○ INACTIVE'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 max-w-lg">
                    Projects soft, real-time beat-reactive gaussian lighting along your monitor bezels. Completely click-through so you can keep browsing or working normally. Press <kbd className="px-1.5 py-0.5 bg-slate-800 rounded text-slate-300 font-mono text-[10px]">ESC</kbd> anytime to dismiss.
                  </p>
                </div>
                <button
                  onClick={() => setDesktopOverlayActive(!desktopOverlayActive)}
                  className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                    desktopOverlayActive
                      ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                  }`}
                >
                  {desktopOverlayActive ? '⏹ Stop Desktop Glow (ESC)' : '🚀 Launch Desktop Glow'}
                </button>
              </div>

              {/* Live Preview Display */}
              <div className="relative w-full h-64 bg-slate-950 rounded-3xl border border-slate-800 overflow-hidden flex items-center justify-center shadow-2xl">
                <AmbientLightingOverlay config={lightingConfig} audioFrame={audioFrame} isPreview />
                <div className="text-center z-10">
                  <div className="text-xs font-mono text-slate-500 uppercase tracking-widest mb-1">
                    Display Preview
                  </div>
                  <div className="text-lg font-bold text-white">
                    Mode: {lightingConfig.mode.replace('_', ' ').toUpperCase()}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    {lightingConfig.musicSync ? 'Audio Beat Detection Active' : 'Static Mode'}
                  </div>
                </div>
              </div>

              {/* Animation Mode Selector */}
              <div className="space-y-3">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Lighting Animation Mode (6 Modes)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(['music_sync', 'static', 'pulse', 'wave', 'spectrum', 'breathing'] as const).map(
                    (m) => (
                      <button
                        key={m}
                        onClick={() => setLightingConfig((c) => ({ ...c, mode: m }))}
                        className={`p-3.5 rounded-xl border text-left transition-all ${
                          lightingConfig.mode === m
                            ? 'bg-indigo-950/50 border-indigo-500 text-white shadow-lg shadow-indigo-500/20'
                            : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <div className="font-bold text-xs uppercase tracking-wide">
                          {m.replace('_', ' ')}
                        </div>
                        <div className="text-[11px] opacity-75 mt-0.5">
                          {m === 'music_sync' && 'Pulses with audio beats'}
                          {m === 'static' && 'Constant ambient glow'}
                          {m === 'pulse' && 'Smooth brightness cycles'}
                          {m === 'wave' && 'Traveling gradient edge'}
                          {m === 'spectrum' && 'Multi-frequency responsive'}
                          {m === 'breathing' && 'Slow luminescent breath'}
                        </div>
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Color Controls */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 space-y-6">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Color Configuration
                </h3>

                <div className="flex gap-4">
                  {(['gradient', 'single', 'auto'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => {
                        setLightingConfig((c) => ({ ...c, colorMode: mode }));
                        if (mode === 'auto') {
                          setLyricsConfig((c) => ({ ...c, autoColor: true }));
                          applyAlbumArtColors(track.coverUrl);
                        }
                      }}
                      className={`flex-1 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${
                        lightingConfig.colorMode === mode
                          ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-600/30'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {mode === 'gradient' && 'Two-Color Gradient'}
                      {mode === 'single' && 'Single Color'}
                      {mode === 'auto' && 'Auto Album-Art'}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-slate-300">
                        Primary Lighting Color
                      </label>
                      <span className="text-[11px] font-mono text-slate-400">
                        {lightingConfig.primaryBrightness ?? 85}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={lightingConfig.primaryColor}
                        onChange={(e) =>
                          setLightingConfig((c) => ({ ...c, primaryColor: e.target.value, colorMode: 'gradient' }))
                        }
                        className="w-12 h-10 rounded cursor-pointer bg-transparent border-0"
                      />
                      <input
                        type="text"
                        value={lightingConfig.primaryColor}
                        onChange={(e) =>
                          setLightingConfig((c) => ({ ...c, primaryColor: e.target.value, colorMode: 'gradient' }))
                        }
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={lightingConfig.primaryBrightness ?? 85}
                      onChange={(e) =>
                        setLightingConfig((c) => ({ ...c, primaryBrightness: parseInt(e.target.value) }))
                      }
                      className="w-full accent-indigo-500 h-1 bg-slate-800 rounded-lg mt-2.5 cursor-pointer"
                      title="Primary Color Brightness"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-slate-300">
                        Secondary Lighting Color
                      </label>
                      <span className="text-[11px] font-mono text-slate-400">
                        {lightingConfig.secondaryBrightness ?? 85}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={lightingConfig.secondaryColor}
                        onChange={(e) =>
                          setLightingConfig((c) => ({ ...c, secondaryColor: e.target.value, colorMode: 'gradient' }))
                        }
                        className="w-12 h-10 rounded cursor-pointer bg-transparent border-0"
                      />
                      <input
                        type="text"
                        value={lightingConfig.secondaryColor}
                        onChange={(e) =>
                          setLightingConfig((c) => ({ ...c, secondaryColor: e.target.value, colorMode: 'gradient' }))
                        }
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="100"
                      value={lightingConfig.secondaryBrightness ?? 85}
                      onChange={(e) =>
                        setLightingConfig((c) => ({ ...c, secondaryBrightness: parseInt(e.target.value) }))
                      }
                      className="w-full accent-pink-500 h-1 bg-slate-800 rounded-lg mt-2.5 cursor-pointer"
                      title="Secondary Color Brightness"
                    />
                  </div>
                </div>

                {/* Notch Compatibility Toggle */}
                <label className="flex items-center justify-between p-3.5 bg-slate-950/70 border border-slate-800/80 rounded-xl cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-white">Notch Compatibility</div>
                    <div className="text-[11px] text-slate-400">Adapts top-edge glow curve around display notches and camera cutouts.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(lightingConfig.notchCompatibility)}
                    onChange={(e) =>
                      setLightingConfig((c) => ({ ...c, notchCompatibility: e.target.checked }))
                    }
                    className="w-4 h-4 accent-indigo-600 rounded"
                  />
                </label>
              </div>

              {/* Sliders: Brightness, Thickness, Spread, Speed */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-300 mb-2">
                    <span>Glow Brightness</span>
                    <span className="font-mono text-indigo-400">{lightingConfig.brightness}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="200"
                    value={lightingConfig.brightness}
                    onChange={(e) =>
                      setLightingConfig((c) => ({ ...c, brightness: parseInt(e.target.value) }))
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-300 mb-2">
                    <span>Glow Intensity</span>
                    <span className="font-mono text-indigo-400">{lightingConfig.intensity}%</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={lightingConfig.intensity}
                    onChange={(e) =>
                      setLightingConfig((c) => ({ ...c, intensity: parseInt(e.target.value) }))
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-300 mb-2">
                    <span>Glow Thickness</span>
                    <span className="font-mono text-indigo-400">{lightingConfig.thickness}px</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="80"
                    value={lightingConfig.thickness}
                    onChange={(e) =>
                      setLightingConfig((c) => ({ ...c, thickness: parseInt(e.target.value) }))
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-300 mb-2">
                    <span>Glow Spread</span>
                    <span className="font-mono text-indigo-400">{lightingConfig.spread}px</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="160"
                    value={lightingConfig.spread}
                    onChange={(e) =>
                      setLightingConfig((c) => ({ ...c, spread: parseInt(e.target.value) }))
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LYRICS STUDIO (VERCI) */}
          {activeTab === 'lyrics' && (
            <div className="max-w-4xl mx-auto space-y-8">
              <div className="flex items-center justify-between border-b border-slate-800 pb-5">
                <div>
                  <h2 className="text-2xl font-bold text-white">Intelligent Lyrics Engine</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Word-by-word synchronized kinetic typography and motion scenes.
                  </p>
                </div>
                <button
                  onClick={() => setIsStyleModalOpen(true)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/30 transition-all"
                >
                  Open Style Gallery (13 Styles) ➔
                </button>
              </div>

              {/* Stage Preview */}
              <div className="relative w-full h-64 bg-slate-950 rounded-3xl border border-slate-800 overflow-hidden flex items-center justify-center shadow-2xl">
                <LyricsRenderer
                  currentLine={currentLine}
                  currentTimeMs={track.positionMs}
                  config={lyricsConfig}
                />
              </div>

              {/* Font & Typography Settings */}
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 space-y-6">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Typography & Font Controls
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-2">
                      Font Family (7 Presets)
                    </label>
                    <select
                      value={lyricsConfig.fontFamily}
                      onChange={(e) => setLyricsConfig((c) => ({ ...c, fontFamily: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white"
                    >
                      <option value="Inter, sans-serif">Inter (Modern Clean)</option>
                      <option value="SF Pro Display, -apple-system, sans-serif">SF Pro / Apple Native</option>
                      <option value="Montserrat, sans-serif">Montserrat (Geometric Bold)</option>
                      <option value="Fira Code, monospace">Fira Code (Developer IDE)</option>
                      <option value="Poppins, sans-serif">Poppins (Playful)</option>
                      <option value="Plus Jakarta Sans, sans-serif">Plus Jakarta Sans</option>
                      <option value="Outfit, sans-serif">Outfit (Editorial)</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-semibold text-slate-300 mb-2">
                      <span>Font Size Preset</span>
                      <span className="font-mono text-indigo-400">{lyricsConfig.fontSize}px</span>
                    </div>
                    <div className="flex gap-2">
                      {[
                        { label: 'Small', size: 22 },
                        { label: 'Medium', size: 32 },
                        { label: 'Large', size: 44 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          onClick={() => setLyricsConfig((c) => ({ ...c, fontSize: preset.size }))}
                          className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all ${
                            lyricsConfig.fontSize === preset.size
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-2">
                      Active Word Highlight Color
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="color"
                        value={lyricsConfig.highlightColor}
                        onChange={(e) => setLyricsConfig((c) => ({ ...c, highlightColor: e.target.value }))}
                        className="w-12 h-10 rounded cursor-pointer bg-transparent border-0"
                      />
                      <input
                        type="text"
                        value={lyricsConfig.highlightColor}
                        onChange={(e) => setLyricsConfig((c) => ({ ...c, highlightColor: e.target.value }))}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-2">
                      Overlay Position on Screen
                    </label>
                    <div className="flex gap-2">
                      {(['bottom', 'center', 'top'] as const).map((pos) => (
                        <button
                          key={pos}
                          onClick={() => setLyricsConfig((c) => ({ ...c, overlayPosition: pos }))}
                          className={`flex-1 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${
                            lyricsConfig.overlayPosition === pos
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MUSIC PLAYERS */}
          {activeTab === 'players' && (
            <div className="max-w-4xl mx-auto space-y-8">
              <div>
                <h2 className="text-2xl font-bold text-white">Music Player Diagnostics</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Inspect connection status, lyrics availability, and fine-tune latency timings.
                </p>
              </div>

              <PlayerStatusPanel
                track={track}
                lyrics={lyrics}
                timingOffsetMs={lyricsConfig.timingOffsetMs}
                onOffsetChange={(offsetMs) => setLyricsConfig((c) => ({ ...c, timingOffsetMs: offsetMs }))}
                onResetOffset={() => setLyricsConfig((c) => ({ ...c, timingOffsetMs: 0 }))}
                onSelectPlayer={(p) => setTrack((t) => ({ ...t, player: p }))}
                onLoadTrack={loadCustomTrack}
                onSendCommand={sendCommand}
                spotifyConnected={spotifyConnected}
                spotifyProfile={spotifyProfile}
                spotifyStatusMessage={spotifyStatusMessage}
                spotifyDeviceName={spotifyDeviceName}
                onConnectSpotify={(clientId) => {
                  playbackSourceRef.current = 'external';
                  startSpotifyLogin(clientId).catch((err) => {
                    setSpotifyStatusMessage(err?.message || 'Could not start Spotify login.');
                  });
                }}
                onDisconnectSpotify={() => {
                  disconnectSpotify();
                  setSpotifyConnected(false);
                  setSpotifyProfile(null);
                  setIsSpotifySynced(false);
                  setSpotifyDeviceName(null);
                  setSpotifyStatusMessage('Disconnected from Spotify.');
                }}
                onUploadLocalAudio={() => localAudioInputRef.current?.click()}
                onSyncSpotifyNow={() => {
                  playbackSourceRef.current = 'external';
                  setSpotifyStatusMessage('Checking playback...');
                  syncSpotifyPlaybackOnce();
                }}
              />
            </div>
          )}

          {/* TAB 5: DISPLAYS */}
          {activeTab === 'displays' && (
            <div className="max-w-4xl mx-auto space-y-8">
              <div>
                <h2 className="text-2xl font-bold text-white">Smart Display Management</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Select which monitors receive ambient lighting and lyrics overlays.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {displays.map((d) => {
                  const isSelected =
                    lightingConfig.displayTarget === 'all' ||
                    (lightingConfig.displayTarget === 'primary' && d.isPrimary) ||
                    lightingConfig.displayTarget === d.id;

                  return (
                    <div
                      key={d.id}
                      className={`p-6 rounded-2xl border transition-all ${
                        isSelected
                          ? 'bg-indigo-950/40 border-indigo-500 ring-1 ring-indigo-500'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-4">
                        <span className="text-2xl">🖥️</span>
                        {d.isPrimary && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                            PRIMARY DISPLAY
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-white">{d.label}</h3>
                      <p className="text-xs text-slate-400 mt-1">Status: Ready for Transparent Overlay</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 6: THEMES & MOOD */}
          {activeTab === 'themes' && (
            <div className="max-w-5xl mx-auto space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
                <div>
                  <h2 className="text-2xl font-bold text-white">Visual Themes & Atmosphere</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Preset combinations of lighting colors, animation modes, and lyrics typography.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => {
                      localStorage.removeItem('aurasync_active_theme_id');
                      setActiveThemeId('auto-song');
                      setAutoMoodEnabled(true);
                      setLightingConfig((prev) => applyMoodToLighting(analyzeMood(track, audioFrame), { ...prev, colorMode: 'auto' }));
                      setLyricsConfig((prev) => ({ ...prev, autoColor: true }));
                      if (track.coverUrl) {
                        const img = new Image();
                        img.crossOrigin = 'anonymous';
                        img.src = track.coverUrl;
                        img.onload = () => {
                          extractDominantColorsFromImage(img).then((colors) => {
                            setLightingConfig((prev) => ({
                              ...prev,
                              colorMode: 'auto',
                              primaryColor: colors.primary,
                              secondaryColor: colors.secondary,
                            }));
                            setLyricsConfig((prev) => ({
                              ...prev,
                              autoColor: true,
                              highlightColor: colors.secondary,
                            }));
                          });
                        };
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all backdrop-blur-xl ${
                      activeThemeId === 'auto-song'
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 shadow-lg shadow-emerald-500/10'
                        : 'bg-white/[0.06] border-white/[0.12] text-white/80 hover:bg-white/[0.12] hover:text-white'
                    }`}
                    title="Adapt background, buttons, and visuals to the currently playing song"
                  >
                    Match Theme to Song
                  </button>

                  <button
                    onClick={() => setActiveTab('lighting')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] border border-white/[0.12] text-white/85 hover:bg-white/[0.12] hover:text-white transition-all backdrop-blur-xl"
                    title="Customise lighting colors, intensity, and visual effects"
                  >
                    Customise
                  </button>

                  {/* Mood Engine Toggle */}
                  <label className="flex items-center gap-3 px-4 py-2 bg-white/[0.06] border border-white/[0.12] rounded-xl cursor-pointer backdrop-blur-xl">
                    <span className="text-xs font-semibold text-slate-300">Smart Mood Engine:</span>
                    <input
                      type="checkbox"
                      checked={autoMoodEnabled}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        setAutoMoodEnabled(enabled);
                        if (enabled) {
                          localStorage.removeItem('aurasync_active_theme_id');
                          setActiveThemeId('auto-song');
                          const mood = analyzeMood(track, audioFrame);
                          setCurrentMood(mood);
                          setLightingConfig((prev) => applyMoodToLighting(mood, { ...prev, colorMode: 'auto' }));
                          setLyricsConfig((prev) => ({ ...prev, autoColor: true }));
                          if (track.coverUrl) {
                            const img = new Image();
                            img.crossOrigin = 'anonymous';
                            img.src = track.coverUrl;
                            img.onload = () => {
                              extractDominantColorsFromImage(img).then((colors) => {
                                setLightingConfig((prev) => ({
                                  ...prev,
                                  colorMode: 'auto',
                                  primaryColor: colors.primary,
                                  secondaryColor: colors.secondary,
                                }));
                                setLyricsConfig((prev) => ({
                                  ...prev,
                                  autoColor: true,
                                  highlightColor: colors.secondary,
                                }));
                              });
                            };
                          }
                        }
                      }}
                      className="w-4 h-4 accent-indigo-600 rounded"
                    />
                    <span className="text-xs font-bold text-indigo-400">
                      {autoMoodEnabled ? 'AUTOMATIC' : 'MANUAL'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Theme Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {PRESET_THEMES.map((theme) => (
                  <div
                    key={theme.id}
                    onClick={() => {
                      setAutoMoodEnabled(false);
                      setActiveThemeId(theme.id);
                      localStorage.setItem('aurasync_active_theme_id', theme.id);
                      if (theme.lighting) setLightingConfig((c) => ({ ...c, ...theme.lighting, colorMode: 'gradient' }));
                      if (theme.lyrics) setLyricsConfig((c) => ({ ...c, ...theme.lyrics }));
                      setThemeToast(`Applied theme: ${theme.name}`);
                      window.setTimeout(() => setThemeToast(null), 2400);
                    }}
                    className={`p-5 backdrop-blur-2xl rounded-2xl cursor-pointer transition-all flex flex-col justify-between border ${
                      activeThemeId === theme.id
                        ? 'bg-white/[0.1] border-indigo-400/70 ring-1 ring-indigo-400/40 shadow-lg'
                        : 'bg-white/[0.04] border-white/[0.08] hover:border-indigo-500/60 hover:bg-white/[0.07]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400">
                          {theme.mood}
                        </span>
                        <div
                          className="w-4 h-4 rounded-full border border-white/20"
                          style={{
                            background: `linear-gradient(135deg, ${theme.lighting.primaryColor}, ${theme.lighting.secondaryColor})`,
                          }}
                        />
                      </div>
                      <h3 className="text-base font-bold text-white">{theme.name}</h3>
                      <p className="text-xs text-slate-400 mt-1">{theme.description}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-500">
                      <span>Click to apply theme</span>
                      <span>➔</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 7: SETTINGS & AUTOMATION */}
          {activeTab === 'settings' && (
            <div className="max-w-4xl mx-auto space-y-8">
              <div>
                <h2 className="text-2xl font-bold text-white">Application Settings & Automation</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Configure background automation rules, performance modes, and accessibility.
                </p>
              </div>

              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-2">
                  Automation Rules
                </h3>
                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl cursor-pointer">
                  <div>
                    <span className="text-xs text-slate-200 font-medium block">
                      Keep screen awake while music is playing
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Prevents display sleep during active playback
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={keepAwake}
                    onChange={(e) => setKeepAwake(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl cursor-pointer">
                  <span className="text-xs text-slate-300 font-medium">
                    Automatically start lighting when music plays
                  </span>
                  <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-600 rounded" />
                </label>
                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl cursor-pointer">
                  <span className="text-xs text-slate-300 font-medium">
                    Automatically show kinetic lyrics overlay
                  </span>
                  <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-600 rounded" />
                </label>
                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl cursor-pointer">
                  <span className="text-xs text-slate-300 font-medium">
                    Disable overlays when full-screen game or app is active
                  </span>
                  <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-600 rounded" />
                </label>
                <label className="flex items-center justify-between p-3 bg-slate-950 rounded-xl cursor-pointer">
                  <span className="text-xs text-slate-300 font-medium">
                    Start AuraSync with Windows/macOS login
                  </span>
                  <input type="checkbox" defaultChecked className="w-4 h-4 accent-indigo-600 rounded" />
                </label>
              </div>

              <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-2">
                  Privacy & Data Management
                </h3>
                <div className="flex items-center justify-between p-3 bg-slate-950 rounded-xl">
                  <div>
                    <div className="text-xs text-white font-semibold">Local Playback History</div>
                    <div className="text-[11px] text-slate-400">All data is stored purely on-device.</div>
                  </div>
                  <button
                    onClick={() => {
                      db.clearHistory();
                      alert('Local history cleared!');
                    }}
                    className="px-4 py-1.5 rounded-lg bg-rose-600/20 text-rose-400 border border-rose-500/30 text-xs font-semibold hover:bg-rose-600/30 transition-colors"
                  >
                    Clear History
                  </button>
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-950 rounded-xl">
                  <div>
                    <div className="text-xs text-white font-semibold">First-Launch Setup Wizard</div>
                    <div className="text-[11px] text-slate-400">Re-run the initial AuraSync onboarding wizard.</div>
                  </div>
                  <button
                    onClick={() => {
                      localStorage.removeItem('aurasync_setup_completed');
                      setIsOnboardingOpen(true);
                    }}
                    className="px-4 py-1.5 rounded-lg bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 text-xs font-semibold hover:bg-indigo-600/30 transition-colors"
                  >
                    Reset Setup Wizard
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: ABOUT */}
          {activeTab === 'about' && (
            <div className="max-w-3xl mx-auto space-y-6 text-center py-12">
              <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-indigo-500 to-pink-500 flex items-center justify-center text-3xl font-black text-white mx-auto shadow-2xl shadow-indigo-500/30">
                A
              </div>
              <h2 className="text-3xl font-black text-white">AuraSync Desktop</h2>
              <p className="text-sm text-slate-400 max-w-lg mx-auto">
                Unified ambient screen-edge lighting and intelligent kinetic typography lyrics desktop application.
              </p>
              <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-2xl max-w-md mx-auto text-xs text-slate-300 space-y-2 text-left">
                <div className="flex justify-between">
                  <span className="text-slate-500">Architecture:</span>
                  <span className="font-mono text-white">Tauri 2 / Electron + Rust Native Core</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Audio Capture:</span>
                  <span className="font-mono text-white">Direct Hardware Loopback (WASAPI / CoreAudio)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Lyrics Provider:</span>
                  <span className="font-mono text-white">LRCLIB Licensed Word-Level API</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Styles:</span>
                  <span className="font-mono text-white">13 Kinetic Typography & Motion Scenes</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Queue & Smart Recommendations Sidebar */}
        <QueueSidebar
          isOpen={isQueueOpen}
          onClose={() => setIsQueueOpen(false)}
          queue={queue}
          currentTitle={track.title}
          onPlayTrack={(t) => loadCustomTrack(t)}
          onRemoveFromQueue={(idx) => setQueue((q) => q.filter((_, i) => i !== idx))}
          onAddToQueue={(t) => setQueue((q) => [...q, t])}
          isLightMode={isLightMode}
        />
      </div>

      {/* Fullscreen Theater Mode Overlay (No outer transform/animate-fadeIn so iOS rotation never clips half-screen!) */}
      {isTheaterMode && (
        <div
          className="fixed inset-0 z-50 h-[100dvh] w-full flex flex-col justify-between px-3 sm:px-8 lg:px-12 py-3 sm:py-6 overflow-hidden select-none"
          style={{
            paddingTop: 'max(10px, env(safe-area-inset-top))',
            paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
            background: `radial-gradient(circle at 22% 28%, ${lightingConfig.primaryColor}33 0%, transparent 55%), radial-gradient(circle at 78% 75%, ${lightingConfig.secondaryColor}2b 0%, transparent 58%), linear-gradient(135deg, #070a14 0%, #0d1224 50%, #090c17 100%)`,
          }}
        >
          {/* Auto-hiding Exit Theater button (fades away with Play/Pause until screen is touched) */}
          <button
            type="button"
            onClick={() => {
              setIsTheaterMode(false);
              setTheaterFocus('split');
              if (document.fullscreenElement) {
                document.exitFullscreen?.().catch(() => {});
              }
              try {
                (screen.orientation as any)?.unlock?.();
              } catch {}
            }}
            className={`absolute top-3 right-3 sm:top-6 sm:right-6 z-50 min-h-[40px] px-3.5 py-1.5 rounded-full bg-white/[0.1] hover:bg-white/[0.2] backdrop-blur-xl border border-white/20 text-xs font-semibold text-white/90 flex items-center gap-1.5 transition-all duration-300 ${
              showTheaterControls
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 -translate-y-2 pointer-events-none'
            }`}
            title="Exit Theater Mode"
          >
            <span>✕</span>
            <span>Exit</span>
          </button>

          {/* Lightweight Album-Art Backdrop (GPU-friendly on iPhone) */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
            {track.coverUrl && (
              <img
                src={track.coverUrl}
                alt=""
                className={`w-full h-full object-cover transition-opacity duration-700 ${
                  theaterFocus === 'lyrics'
                    ? 'scale-110 blur-2xl md:blur-[42px] opacity-40'
                    : 'scale-110 blur-2xl md:blur-[80px] opacity-25'
                }`}
              />
            )}
            <div
              className={`absolute inset-0 transition-all duration-700 ${
                theaterFocus === 'lyrics'
                  ? 'bg-gradient-to-br from-black/45 via-black/55 to-black/75'
                  : 'bg-gradient-to-br from-black/50 via-black/60 to-black/80'
              }`}
            />
          </div>

          {/* Subtle Merging Toast if Video Playback Unavailable */}
          {videoNotice && (
            <div className="absolute top-8 inset-x-0 flex justify-center z-40 pointer-events-none animate-fadeIn">
              <div className="px-4 py-1.5 rounded-full bg-white/[0.04] backdrop-blur-xl border border-white/[0.06] text-white/55 text-[11px] tracking-widest uppercase">
                {videoNotice}
              </div>
            </div>
          )}

          {/* Interactive Theater Stage (Side-by-side Split on BOTH mobile portrait & desktop | Double-click Cover -> Center | Double-click Lyrics -> Centered Lyrics) */}
          <div
            className={`relative z-20 flex-1 items-center max-w-7xl mx-auto w-full min-h-0 transition-all duration-500 ${
              theaterFocus === 'split'
                ? 'grid grid-cols-12 gap-3 sm:gap-6 lg:gap-12'
                : 'flex justify-center'
            }`}
          >
            {/* Left / Center: Interactive 3D Grab-Tilt Album Cover Photo (or Muted Music Video) */}
            {theaterFocus !== 'lyrics' && (
              <div
                onClick={(e) => {
                  if (e.detail === 2) {
                    setTheaterFocus((prev) => (prev === 'cover' ? 'split' : 'cover'));
                  } else if (e.detail >= 3) {
                    toggleVideoPlayback();
                  }
                }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setCoverTilt((prev) => ({ ...prev, dragging: true }));
                }}
                onPointerMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = (e.clientX - rect.left) / rect.width;
                  const ny = (e.clientY - rect.top) / rect.height;
                  const mult = coverTilt.dragging ? 28 : 10;
                  setCoverTilt((prev) => ({
                    ...prev,
                    rx: (0.5 - ny) * mult,
                    ry: (nx - 0.5) * mult,
                    gx: Math.max(0, Math.min(100, nx * 100)),
                    gy: Math.max(0, Math.min(100, ny * 100)),
                  }));
                }}
                onPointerUp={() => setCoverTilt({ rx: 0, ry: 0, dragging: false, gx: 50, gy: 50 })}
                onPointerLeave={() => setCoverTilt({ rx: 0, ry: 0, dragging: false, gx: 50, gy: 50 })}
                className={`flex flex-col items-center justify-center select-none min-w-0 ${
                  theaterFocus === 'cover' && isVideoMode
                    ? ''
                    : theaterFocus === 'split'
                    ? 'col-span-5'
                    : ''
                } ${coverTilt.dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                style={theaterFocus === 'cover' && isVideoMode ? undefined : { perspective: '1100px' }}
              >
                <div
                  className={theaterFocus === 'cover' && isVideoMode ? 'relative w-full flex justify-center' : 'relative w-full flex justify-center'}
                  style={
                    isVideoMode || (typeof window !== 'undefined' && window.innerWidth < 768)
                      ? undefined
                      : {
                          transform: `rotateX(${coverTilt.rx}deg) rotateY(${coverTilt.ry}deg) scale(${coverTilt.dragging ? 1.05 : 1})`,
                          transition: coverTilt.dragging
                            ? 'transform 40ms linear'
                            : 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }
                  }
                >
                  {!(theaterFocus === 'cover' && isVideoMode) && (
                    <div
                      className="hidden md:block absolute -inset-6 rounded-[40px] opacity-35 blur-2xl transition-colors duration-1000 pointer-events-none"
                      style={{
                        background: `radial-gradient(circle, ${lightingConfig.primaryColor}, ${lightingConfig.secondaryColor}, transparent 70%)`,
                      }}
                    />
                  )}
                  <div
                    className={`overflow-hidden transition-all duration-300 shrink-0 ${
                      theaterFocus === 'cover' && isVideoMode
                        ? 'relative w-[min(92vw,76dvh)] aspect-video rounded-2xl shadow-2xl border border-white/15'
                        : theaterFocus === 'cover'
                        ? 'relative w-[min(68vw,54dvh,420px)] h-[min(68vw,54dvh,420px)] rounded-3xl shadow-[0_28px_90px_rgba(0,0,0,0.85)] border border-white/15'
                        : 'relative w-[min(36vw,48dvh,340px)] h-[min(36vw,48dvh,340px)] rounded-2xl sm:rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] border border-white/15 bg-black/25'
                    }`}
                  >
                    <img
                      src={track.coverUrl || FALLBACK_COVER}
                      alt={track.album}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = FALLBACK_COVER;
                      }}
                      className={`w-full h-full object-contain pointer-events-none transition-opacity duration-300 ${
                        isVideoMode ? 'opacity-0' : 'opacity-100'
                      }`}
                    />
                    {isVideoMode && (
                      <YouTubeVideoPlayer
                        title={track.title}
                        artist={track.artist}
                        positionMs={track.positionMs}
                        isPlaying={track.isPlaying}
                        isVisible={isVideoMode}
                        muted={isExternalSynced || isSpotifySynced || hasDirectAudio}
                        volume={Math.round(volume * fadeMultiplier)}
                        seekRequest={seekRequest}
                        onTimeUpdate={(ms) => {
                          if (!isExternalSynced && !isSpotifySynced && !hasDirectAudio) {
                            setTrack((t) => ({ ...t, positionMs: ms }));
                          }
                        }}
                        onDurationUpdate={(dur) => {
                          if (!isExternalSynced && !isSpotifySynced && !hasDirectAudio && dur > 0) {
                            setTrack((t) => ({ ...t, durationMs: dur }));
                          }
                        }}
                        onEnded={() => sendCommand('NextTrack')}
                        onStatusMessage={(msg) => {
                          if (msg) showTemporaryVideoNotice(msg);
                        }}
                      />
                    )}
                    {/* Dynamic 3D Specular Glass Glare (Only when showing album cover, never over YouTube player) */}
                    {!isVideoMode && (
                      <div
                        className="absolute inset-0 pointer-events-none transition-opacity duration-300"
                        style={{
                          opacity: coverTilt.dragging ? 0.24 : 0,
                          background: `radial-gradient(circle at ${coverTilt.gx}% ${coverTilt.gy}%, rgba(255,255,255,0.45), transparent 60%)`,
                        }}
                      />
                    )}
                  </div>
                </div>
                {!(theaterFocus === 'cover' && isVideoMode) && (
                  <div className="mt-3 sm:mt-6 text-center max-w-full px-1 sm:px-4">
                    <h2 className="text-sm sm:text-2xl font-bold text-white tracking-tight truncate">{track.title}</h2>
                    <p className="text-[11px] sm:text-sm font-medium text-white/60 truncate mt-0.5 sm:mt-1">{track.artist}</p>
                  </div>
                )}
              </div>
            )}

            {/* Right / Center: Spacious Synchronized Word-by-Word Kinetic Lyrics */}
            {theaterFocus !== 'cover' && (
              <div
                onClick={(e) => {
                  if (e.detail === 2) {
                    setTheaterFocus((prev) => (prev === 'lyrics' ? 'split' : 'lyrics'));
                  } else if (e.detail >= 3) {
                    toggleVideoPlayback();
                  }
                }}
                className={`w-full h-full min-h-0 overflow-hidden flex items-center justify-center cursor-pointer transition-all duration-500 ${
                  theaterFocus === 'split'
                    ? 'col-span-7'
                    : 'max-w-6xl px-2 sm:px-8'
                }`}
              >
                <LyricsRenderer
                  prevLine={activeUpdate === 'v1' ? null : prevLine}
                  currentLine={currentLine}
                  nextLine={activeUpdate === 'v1' ? null : nextLine}
                  allLines={activeUpdate === 'v1' && !lyrics?.isUnsynced ? undefined : lyrics?.lines}
                  currentLineIndex={activeUpdate === 'v1' ? -1 : currentLineIndex}
                  isUnsynced={lyrics?.isUnsynced}
                  isExpanded={theaterLyricsScroll}
                  onSeekToTime={handleSeekToTime}
                  currentTimeMs={effectivePosMs}
                  config={{
                    ...lyricsConfig,
                    wordBlur: activeUpdate === 'v1' ? 0 : lyricsConfig.wordBlur ?? 0.9,
                    fontSize:
                      typeof window !== 'undefined' && (window.innerWidth < 768 || window.innerHeight < 540)
                        ? theaterFocus === 'lyrics'
                          ? Math.min(44, Math.round(lyricsConfig.fontSize * 1.1))
                          : Math.min(35, Math.round(lyricsConfig.fontSize * 0.92))
                        : theaterFocus === 'lyrics'
                        ? Math.round(lyricsConfig.fontSize * 1.32)
                        : Math.round(lyricsConfig.fontSize * 1.12),
                  }}
                />
              </div>
            )}
          </div>

          {/* Bottom: Floating Auto-Hiding Equalizer & Frosted Apple Glass Playback Controls (0px space when hidden) */}
          <div
            className={`absolute inset-x-0 bottom-3 sm:bottom-6 z-30 flex flex-col items-center gap-4 max-w-2xl mx-auto w-full px-3 transition-all duration-300 ${
              showTheaterControls || showEqualizer
                ? 'pointer-events-auto'
                : 'pointer-events-none'
            }`}
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {showEqualizer && (
              <div className="w-full animate-fadeIn">
                <AudioVisualizerSuite frame={audioFrame} accentColor={lightingConfig.primaryColor} isPlaying={track.isPlaying} />
              </div>
            )}
            <div
              className={`flex flex-wrap items-center justify-center gap-2 sm:gap-4 transition-all duration-300 ${
                showTheaterControls
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 translate-y-3 pointer-events-none'
              }`}
            >
              <button
                onClick={() => sendCommand('PrevTrack')}
                className="w-11 h-11 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_32px_rgba(0,0,0,0.45)] text-white flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.16] hover:border-white/35 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_12px_36px_rgba(0,0,0,0.55)] active:translate-y-0 active:scale-95"
                title="Previous Track"
              >
                <SkipBack className="w-4 h-4 fill-white/90 text-white" />
              </button>
              <button
                onClick={() => sendCommand('PlayPause')}
                className="w-14 h-14 rounded-full bg-white/[0.12] backdrop-blur-2xl border border-white/25 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.38),0_10px_36px_rgba(0,0,0,0.5)] text-white flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.2] hover:border-white/40 hover:shadow-[inset_0_1px_2px_rgba(255,255,255,0.55),0_14px_40px_rgba(0,0,0,0.6)] active:translate-y-0 active:scale-95"
                title={track.isPlaying ? 'Pause' : 'Play'}
              >
                {track.isPlaying ? (
                  <Pause className="w-6 h-6 fill-white text-white" />
                ) : (
                  <Play className="w-6 h-6 fill-white text-white ml-0.5" />
                )}
              </button>
              <button
                onClick={() => sendCommand('NextTrack')}
                className="w-11 h-11 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_32px_rgba(0,0,0,0.45)] text-white flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/[0.16] hover:border-white/35 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_12px_36px_rgba(0,0,0,0.55)] active:translate-y-0 active:scale-95"
                title="Next Track"
              >
                <SkipForward className="w-4 h-4 fill-white/90 text-white" />
              </button>
              <button
                onClick={toggleVideoPlayback}
                className={`px-3.5 h-11 rounded-full backdrop-blur-2xl border shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_32px_rgba(0,0,0,0.45)] text-xs font-medium flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 ${
                  isVideoMode
                    ? 'bg-white/25 border-white/45 text-white'
                    : 'bg-white/[0.08] border-white/20 text-white/80 hover:bg-white/[0.16] hover:border-white/35 hover:text-white'
                }`}
                title="Toggle Music Video (W / Triple-click)"
              >
                Video
              </button>

              {/* Auto | Scroll Lyrics Mode Pill Toggle */}
              <div
                className="h-11 p-1 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_32px_rgba(0,0,0,0.45)] flex items-center"
                title="Auto: Classic Synced Style | Scroll: Scrollable Interactive Seekable Lyrics"
              >
                <button
                  onClick={() => setTheaterLyricsScroll(false)}
                  className={`px-3 h-full rounded-full text-xs font-medium transition-all duration-200 ${
                    !theaterLyricsScroll
                      ? 'bg-white/25 text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Auto
                </button>
                <button
                  onClick={() => setTheaterLyricsScroll(true)}
                  className={`px-3 h-full rounded-full text-xs font-medium transition-all duration-200 ${
                    theaterLyricsScroll
                      ? 'bg-white/25 text-white shadow-sm'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Scroll
                </button>
              </div>

              {/* Instant Lyric Sync Offset Nudge (-0.5s / Reset / +0.5s) + Auto Audio Sync Toggle */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="h-11 px-1.5 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_32px_rgba(0,0,0,0.45)] flex items-center gap-1 text-[11px] font-mono text-white/80"
                title="Fine-tune lyric sync timing or enable Audio-Listening Auto Sync"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setAutoAudioSync((prev) => !prev);
                  }}
                  className={`px-2.5 h-8 rounded-full text-[10px] font-sans font-semibold transition-colors ${
                    autoAudioSync || isMicSyncActive
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                      : 'text-white/60 hover:bg-white/15 hover:text-white'
                  }`}
                  title="Listen to audio vocal onset to auto-sync lyrics"
                >
                  {autoAudioSync || isMicSyncActive ? 'AutoSync' : 'Manual'}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLyricsConfig((c) => ({ ...c, timingOffsetMs: Math.max(-15000, c.timingOffsetMs - 500) }));
                  }}
                  className="px-2 h-8 rounded-full hover:bg-white/15 hover:text-white transition-colors"
                  title="Delay lyrics by -0.5s"
                >
                  -0.5s
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLyricsConfig((c) => ({ ...c, timingOffsetMs: 0 }));
                  }}
                  className="px-2 h-8 rounded-full hover:bg-white/15 text-white/95 transition-colors"
                  title="Reset lyric sync offset to 0.0s"
                >
                  {lyricsConfig.timingOffsetMs === 0
                    ? '0.0s'
                    : `${lyricsConfig.timingOffsetMs > 0 ? '+' : ''}${(lyricsConfig.timingOffsetMs / 1000).toFixed(1)}s`}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLyricsConfig((c) => ({ ...c, timingOffsetMs: Math.min(15000, c.timingOffsetMs + 500) }));
                  }}
                  className="px-2 h-8 rounded-full hover:bg-white/15 hover:text-white transition-colors"
                  title="Advance lyrics by +0.5s"
                >
                  +0.5s
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Motion Artwork & Lock-Screen Player Mode (Lumn) */}
      {isMotionArtMode && (
        <MotionArtworkMode
          track={track}
          lightingConfig={lightingConfig}
          audioFrame={audioFrame}
          volume={volume}
          keepAwake={keepAwake}
          onVolumeChange={(val) => {
            setVolume(val);
            audioEngine.setVolume(val / 100);
          }}
          onToggleKeepAwake={() => setKeepAwake((prev) => !prev)}
          onCommand={sendCommand}
          onSeekDelta={handleSeekDelta}
          onClose={() => setIsMotionArtMode(false)}
        />
      )}

      {/* Update 7: Numark iDJ Live / Algoriddim djay Turntable Rig | Update 8 (Main): Pro DJ Control Center */}
      {activeUpdate === 'v7' ? (
        <DjRigV9
          isOpen={isDjModalOpen}
          onClose={() => setIsDjModalOpen(false)}
          track={track}
          nextTrack={
            isExternalSynced && queue.length === 0 && !aiDjActive && !suggestedNextTrack
              ? {
                  title: 'Spotify Queue • Next Track',
                  artist: 'Playing from your Spotify Playlist',
                  album: track.album,
                  coverUrl: track.coverUrl || '',
                  durationMs: track.durationMs,
                  source: 'Spotify',
                  kind: 'song',
                }
              : upcomingTrack
          }
          audioFrame={audioFrame}
          autoFadeEnabled={autoFadeEnabled}
          autoFadeSeconds={autoFadeSeconds}
          autoFadeProgress={autoFadeProgress}
          aiDjActive={aiDjActive}
          onToggleAiDj={handleToggleAiDj}
          onToggleAutoFade={() => {
            setAutoFadeEnabled((prev) => {
              const next = !prev;
              localStorage.setItem('aurasync_autofade_enabled', String(next));
              return next;
            });
          }}
          onChangeAutoFadeSeconds={(sec) => {
            setAutoFadeSeconds(sec);
            localStorage.setItem('aurasync_autofade_sec', String(sec));
          }}
          onCrossfadeChange={(ratio) => {
            isManualCrossfadeRef.current = ratio > 0.02 && ratio < 0.94;
            applyDualDeckMix(ratio);
          }}
          onFadeToNext={() => {
            isManualCrossfadeRef.current = false;
            triggerManualFadeToNext();
          }}
          onPlayPause={() => sendCommand('PlayPause')}
          onSeekToTime={handleSeekToTime}
          onOpenSearchForQueue={() => {
            setIsDjModalOpen(false);
            setIsSearchOverlayOpen(true);
          }}
          onToggleVideoMode={() => {
            setIsTheaterMode(true);
            setIsVideoMode(true);
          }}
          currentFeatures={currentFeatures}
          transitionPlan={transitionPlan}
          automixSettings={automixSettings}
          onUpdateAutomixSettings={(patch) => {
            setAutomixSettings((prev) => {
              const next = { ...prev, ...patch };
              try {
                localStorage.setItem('aurasync_automix_settings_v1', JSON.stringify(next));
              } catch {}
              return next;
            });
          }}
        />
      ) : (
        /* Update 5-8: Pro DJ Control Center Centered Blurred Modal */
        <DJControlCenter
          isOpen={isDjModalOpen}
          onClose={() => setIsDjModalOpen(false)}
          track={track}
          nextTrack={
            isExternalSynced && queue.length === 0 && !aiDjActive && !suggestedNextTrack
              ? {
                  title: 'Spotify Queue • Next Track',
                  artist: 'Playing from your Spotify Playlist',
                  album: track.album,
                  coverUrl: track.coverUrl || '',
                  durationMs: track.durationMs,
                  source: 'Spotify',
                  kind: 'song',
                }
              : upcomingTrack
          }
          audioFrame={audioFrame}
          accentColor={lightingConfig.primaryColor}
          autoFadeEnabled={autoFadeEnabled}
          autoFadeSeconds={autoFadeSeconds}
          autoFadeProgress={autoFadeProgress}
          aiDjActive={aiDjActive}
          onToggleAiDj={handleToggleAiDj}
          onToggleAutoFade={() => {
            setAutoFadeEnabled((prev) => {
              const next = !prev;
              localStorage.setItem('aurasync_autofade_enabled', String(next));
              return next;
            });
          }}
          onChangeAutoFadeSeconds={(sec) => {
            setAutoFadeSeconds(sec);
            localStorage.setItem('aurasync_autofade_sec', String(sec));
          }}
          onCrossfadeChange={(ratio) => {
            isManualCrossfadeRef.current = ratio > 0.02 && ratio < 0.94;
            applyDualDeckMix(ratio);
          }}
          onFadeToNext={() => {
            isManualCrossfadeRef.current = false;
            triggerManualFadeToNext();
          }}
          onPlayPause={() => sendCommand('PlayPause')}
          onNext={() => sendCommand('NextTrack')}
          onPrev={() => sendCommand('PrevTrack')}
          currentFeatures={currentFeatures}
          transitionPlan={transitionPlan}
          automixSettings={automixSettings}
          onUpdateAutomixSettings={(patch) => {
            setAutomixSettings((prev) => {
              const next = { ...prev, ...patch };
              try {
                localStorage.setItem('aurasync_automix_settings_v1', JSON.stringify(next));
              } catch {}
              return next;
            });
          }}
        />
      )}

      {/* Update 4: Modern Unified Search Overlay (Ctrl+K) */}
      <SearchOverlay
        isOpen={isSearchOverlayOpen}
        onClose={() => setIsSearchOverlayOpen(false)}
        onSelectTrack={(t) => loadCustomTrack(t)}
        onAddToQueue={(t) => setQueue((q) => [...q, t])}
        isLightMode={isLightMode}
        initialQuery={searchQuery}
        onQueryChange={setSearchQuery}
      />

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0b0d14]/90 backdrop-blur-2xl border-t border-white/10 px-2 py-1.5 flex items-center justify-around">
        {[
          { id: 'home', label: 'Studio', icon: '🏠' },
          { id: 'vinyl', label: 'Vinyl', icon: '💿' },
          { id: 'lyrics', label: 'Lyrics', icon: '🎤' },
          { id: 'players', label: 'Players', icon: '🎵' },
          { id: 'themes', label: 'Themes', icon: '🎨' },
          { id: 'dj', label: 'DJ', icon: '🎛️' },
        ].map((item) => {
          const isActive =
            item.id === 'vinyl'
              ? isStandbyVinyl || (activeTab === 'home' && stageViewMode === 'vinyl')
              : item.id === 'dj'
              ? isDjModalOpen
              : activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === 'vinyl') {
                  setActiveTab('home');
                  setStageViewMode('vinyl');
                  setIsStandbyVinyl(true);
                } else if (item.id === 'dj') {
                  setIsDjModalOpen(true);
                } else {
                  setIsStandbyVinyl(false);
                  setActiveTab(item.id as any);
                }
              }}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold transition-all ${
                isActive ? 'text-white bg-white/15' : 'text-white/55 hover:text-white'
              }`}
            >
              <span className="text-sm leading-none">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Fullscreen StandBy / Landscape Vinyl Player */}
      {isStandbyVinyl && (
        <div className="fixed inset-0 z-50 bg-black">
          <VinylPlayer
            track={track}
            audioFrame={audioFrame}
            primaryColor={lightingConfig.primaryColor}
            secondaryColor={lightingConfig.secondaryColor}
            currentLine={currentLine}
            isStandby
            isAudioReactive={!isSpotifySynced && !isExternalSynced}
            isFavorite={favorites.some((f) => f.title.toLowerCase() === track.title.toLowerCase())}
            volume={volume}
            onVolumeChange={(val) => {
              setVolume(val);
              audioEngine.setVolume(val / 100);
              if (isSpotifySynced) sendSpotifyPlaybackCommand('volume', val);
            }}
            onToggleFavorite={() =>
              toggleFavoriteTrack({
                title: track.title,
                artist: track.artist,
                album: track.album,
                coverUrl: track.coverUrl || '',
                previewUrl: track.previewUrl,
                durationMs: track.durationMs,
              })
            }
            onToggleStandby={() => setIsStandbyVinyl(false)}
            onSwitchToLyrics={() => {
              setIsStandbyVinyl(false);
              setStageViewMode('lyrics');
            }}
            onPlayPause={() => sendCommand('PlayPause')}
            onPrev={() => sendCommand('PrevTrack')}
            onNext={() => sendCommand('NextTrack')}
            onSeek={(newPos) => {
              setTrack((t) => ({ ...t, positionMs: newPos }));
              if (isExternalSynced && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify({ command: 'Seek', data: { position_ms: newPos } }));
              } else {
                audioEngine.seek(newPos);
              }
            }}
          />
        </div>
      )}

      {/* Theme Applied Toast */}
      {themeToast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 px-4 py-2 rounded-full bg-black/80 backdrop-blur-xl border border-white/20 text-xs font-semibold text-white shadow-2xl">
          ✨ {themeToast}
        </div>
      )}

      {/* Update 3: Lumn Control Center */}
      <LumnControlCenter
        isOpen={isLumnCenterOpen}
        onClose={() => setIsLumnCenterOpen(false)}
        lightingConfig={lightingConfig}
        setLightingConfig={setLightingConfig}
        lyricsConfig={lyricsConfig}
        setLyricsConfig={setLyricsConfig}
        keepAwake={keepAwake}
        setKeepAwake={setKeepAwake}
        onOpenMotionArt={() => setIsMotionArtMode(true)}
        displays={displays}
      />

      {/* Style Gallery Modal */}
      <StylePreviewModal
        isOpen={isStyleModalOpen}
        onClose={() => setIsStyleModalOpen(false)}
        config={lyricsConfig}
        onSelectStyle={(style) => setLyricsConfig((c) => ({ ...c, style }))}
      />

      {/* Setup Onboarding Wizard */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        onFinish={() => {
          setIsOnboardingOpen(false);
          localStorage.setItem('aurasync_setup_completed', 'true');
        }}
        lightingConfig={lightingConfig}
        setLightingConfig={setLightingConfig}
        lyricsConfig={lyricsConfig}
        setLyricsConfig={setLyricsConfig}
      />
      {/* Unified Ping-Pong Dual-Deck Players (Deck A & Deck B) — Desktop App only (Web Mode uses HTML5/WebAudio) */}
      {isDesktopApp && !(isTheaterMode && isVideoMode) && !hasDirectAudio && (
        <>
          {(!isExternalSynced || activeDeck === 'B' && (aiDjActive || deck2MixGain > 0.02)) && (
            <div key="deck-a" className="fixed bottom-0 right-0 w-px h-px opacity-0 pointer-events-none overflow-hidden">
              <YouTubeVideoPlayer
                title={activeDeck === 'A' ? track.title : upcomingTrack.title}
                artist={activeDeck === 'A' ? track.artist : upcomingTrack.artist}
                positionMs={activeDeck === 'A' ? track.positionMs : 0}
                isPlaying={
                  activeDeck === 'A'
                    ? track.isPlaying && !isExternalSynced
                    : deck2MixGain > 0.02
                }
                isVisible={false}
                muted={
                  activeDeck === 'A'
                    ? isExternalSynced || fadeMultiplier <= 0.02
                    : deck2MixGain <= 0.02
                }
                volume={Math.round(volume * (activeDeck === 'A' ? fadeMultiplier : deck2MixGain))}
                seekRequest={activeDeck === 'A' ? seekRequest : null}
                onTimeUpdate={(ms) => {
                  if (activeDeck === 'A') {
                    if (!isExternalSynced) setTrack((t) => ({ ...t, positionMs: ms }));
                  } else {
                    deck2TimeMsRef.current = ms;
                  }
                }}
                onDurationUpdate={(dur) => {
                  if (activeDeck === 'A' && dur > 0 && !isExternalSynced) {
                    setTrack((t) => ({ ...t, durationMs: dur }));
                  }
                }}
                onEnded={() => {
                  if (activeDeck === 'A' && !isExternalSynced) sendCommand('NextTrack');
                }}
              />
            </div>
          )}
          {(activeDeck === 'B' || (!isExternalSynced && (isDjModalOpen || deck2MixGain > 0.02 || (autoFadeEnabled && track.isPlaying && track.durationMs - track.positionMs <= (autoFadeSeconds + 6) * 1000))) || (isExternalSynced && activeDeck === 'A' && (aiDjActive || deck2MixGain > 0.02 || isDjModalOpen))) && (
            <div key="deck-b" className="fixed bottom-0 left-0 w-px h-px opacity-0 pointer-events-none overflow-hidden">
              <YouTubeVideoPlayer
                title={activeDeck === 'B' ? track.title : upcomingTrack.title}
                artist={activeDeck === 'B' ? track.artist : upcomingTrack.artist}
                positionMs={activeDeck === 'B' ? track.positionMs : 0}
                isPlaying={
                  activeDeck === 'B'
                    ? track.isPlaying && !isExternalSynced
                    : deck2MixGain > 0.02
                }
                isVisible={false}
                muted={
                  activeDeck === 'B'
                    ? isExternalSynced || fadeMultiplier <= 0.02
                    : deck2MixGain <= 0.02
                }
                volume={Math.round(volume * (activeDeck === 'B' ? fadeMultiplier : deck2MixGain))}
                seekRequest={activeDeck === 'B' ? seekRequest : null}
                onTimeUpdate={(ms) => {
                  if (activeDeck === 'B') {
                    if (!isExternalSynced) setTrack((t) => ({ ...t, positionMs: ms }));
                  } else {
                    deck2TimeMsRef.current = ms;
                  }
                }}
                onDurationUpdate={(dur) => {
                  if (activeDeck === 'B' && dur > 0 && !isExternalSynced) {
                    setTrack((t) => ({ ...t, durationMs: dur }));
                  }
                }}
                onEnded={() => {
                  if (activeDeck === 'B' && !isExternalSynced) sendCommand('NextTrack');
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="h-[100dvh] w-full bg-[#090a0f] text-white flex flex-col items-center justify-center p-6 text-center gap-4">
          <div className="text-lg font-bold">Something went wrong in the view</div>
          <div className="text-xs text-white/60 max-w-md">{this.state.message}</div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold"
          >
            Recover View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AppWithBoundary() {
  return (
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
