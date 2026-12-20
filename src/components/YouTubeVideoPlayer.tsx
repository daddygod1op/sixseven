import React, { useEffect, useRef, useState } from 'react';

interface YouTubeSearchResult {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
}

interface YouTubeVideoPlayerProps {
  title: string;
  artist: string;
  positionMs: number;
  isPlaying: boolean;
  isVisible: boolean;
  muted?: boolean;
  volume?: number; // 0..100
  seekRequest?: { positionMs: number; seq: number } | null;
  onEnded: () => void;
  onTimeUpdate?: (positionMs: number) => void;
  onDurationUpdate?: (durationMs: number) => void;
  onStatusMessage?: (msg: string | null) => void;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const CACHE_KEY = 'aurasync_youtube_video_cache_v1';

function readCache(): Record<string, YouTubeSearchResult[]> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, YouTubeSearchResult[]>) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }
}

function hasLocalBackend(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean((window as any).electronAPI) ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );
}

function getApiBase(): string {
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http') && window.location.port !== '5173') {
    return '';
  }
  return 'http://localhost:4893';
}

async function searchYouTubeApiV3(query: string, ytKey: string): Promise<{ items: YouTubeSearchResult[]; error?: string }> {
  const cache = readCache();
  const cacheKey = `yt_${query.toLowerCase()}`;
  const cached = cache[cacheKey];
  if (Array.isArray(cached) && cached.length > 0) {
    return { items: cached };
  }
  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=5&q=${encodeURIComponent(query)}&key=${encodeURIComponent(ytKey)}`
    );
    const json = await res.json();
    if (!res.ok) {
      return {
        items: [],
        error: json?.error?.message || `YouTube API error (${res.status})`,
      };
    }
    const items: YouTubeSearchResult[] = (json.items || [])
      .filter((it: any) => it?.id?.videoId)
      .map((it: any) => ({
        videoId: it.id.videoId,
        title: it.snippet?.title || query,
        channelTitle: it.snippet?.channelTitle || '',
        thumbnail: it.snippet?.thumbnails?.high?.url || '',
      }));
    if (items.length > 0) {
      cache[cacheKey] = items;
      writeCache(cache);
    }
    return { items };
  } catch (err: any) {
    return { items: [], error: err?.message || 'Failed to reach YouTube Data API v3.' };
  }
}

export const YouTubeVideoPlayer: React.FC<YouTubeVideoPlayerProps> = ({
  title,
  artist,
  positionMs,
  isPlaying,
  isVisible,
  muted = true,
  volume = 85,
  seekRequest,
  onEnded,
  onTimeUpdate,
  onDurationUpdate,
  onStatusMessage,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const isPlayerReadyRef = useRef(false);
  const resultsRef = useRef<YouTubeSearchResult[]>([]);
  const attemptIndexRef = useRef(0);
  const positionMsRef = useRef(positionMs);
  positionMsRef.current = positionMs;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const triedLyricFallbackRef = useRef(false);
  const suppressTimeUpdateUntilRef = useRef(0);
  const lastSyncCheckRef = useRef(0);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  const [isLoading, setIsLoading] = useState(false);
  const [webVideoUrl, setWebVideoUrl] = useState<string | null>(null);
  const webVideoRef = useRef<HTMLVideoElement | null>(null);
  const [errorInfo, setErrorInfo] = useState<{ message: string; watchUrl?: string } | null>(null);
  const [apiReady, setApiReady] = useState(Boolean(window.YT && window.YT.Player));

  // 1. Load YouTube IFrame Player API script once
  useEffect(() => {
    if (window.YT && window.YT.Player) {
      setApiReady(true);
      return;
    }

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      setApiReady(true);
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  }, []);

  // 2. Create YT.Player inside an imperatively managed child node so React never crashes on removeChild
  useEffect(() => {
    if (!apiReady || !containerRef.current || playerRef.current) return;

    const mountNode = document.createElement('div');
    mountNode.style.width = '100%';
    mountNode.style.height = '100%';
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(mountNode);

    const origin =
      window.location.protocol.startsWith('http') ? window.location.origin : 'http://localhost:4893';

    playerRef.current = new window.YT.Player(mountNode, {
      width: '100%',
      height: '100%',
      host: 'https://www.youtube.com',
      playerVars: {
        origin,
        autoplay: 1,
        controls: 0,
        cc_load_policy: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
      },
      events: {
        onReady: (event: any) => {
          isPlayerReadyRef.current = true;
          const captionsEnabled = localStorage.getItem('aurasync_yt_captions') === 'on';
          if (!captionsEnabled) {
            try {
              event.target.unloadModule?.('captions');
              event.target.unloadModule?.('cc');
              event.target.setOption?.('captions', 'track', {});
            } catch {}
          }
          const iframe = event.target?.getIframe?.();
          if (iframe) {
            iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
            iframe.style.width = '100%';
            iframe.style.height = '100%';
            iframe.style.minWidth = '200px';
            iframe.style.minHeight = '200px';
          }
          if (mutedRef.current) {
            event.target.mute();
          } else {
            event.target.unMute?.();
            event.target.setVolume?.(85);
          }
          const first = resultsRef.current[attemptIndexRef.current];
          if (first) {
            if (isPlayingRef.current) {
              event.target.loadVideoById({
                videoId: first.videoId,
                startSeconds: Math.floor(positionMsRef.current / 1000),
              });
            } else {
              event.target.cueVideoById?.({
                videoId: first.videoId,
                startSeconds: Math.floor(positionMsRef.current / 1000),
              });
            }
          }
        },
        onStateChange: (event: any) => {
          const captionsEnabled = localStorage.getItem('aurasync_yt_captions') === 'on';
          if (!captionsEnabled && (event.data === 1 || event.data === 3 || event.data === 5)) {
            try {
              event.target.unloadModule?.('captions');
              event.target.unloadModule?.('cc');
              event.target.setOption?.('captions', 'track', {});
            } catch {}
          }
          if (event.data === 1 && !isPlayingRef.current) {
            // Pre-buffered standby deck: pause immediately once video stream is buffered at 0:00
            try {
              event.target.pauseVideo?.();
            } catch {}
          }
          if (event.data === window.YT?.PlayerState?.ENDED) {
            onEndedRef.current();
          }
        },
        onError: async (event: any) => {
          const code = event?.data;
          console.error('[YouTube Player onError]', code, 'attempt:', attemptIndexRef.current);
          if ([2, 5, 100, 101, 150, 153].includes(code)) {
            const nextIdx = attemptIndexRef.current + 1;
            if (nextIdx < resultsRef.current.length) {
              attemptIndexRef.current = nextIdx;
              const nextItem = resultsRef.current[nextIdx];
              if (playerRef.current && isPlayerReadyRef.current) {
                playerRef.current.loadVideoById(nextItem.videoId);
              }
            } else if (!triedLyricFallbackRef.current && title) {
              // Official Audio/Topic videos often block embedding (150/101); automatically retry with lyrics upload
              triedLyricFallbackRef.current = true;
              try {
                const lyricQuery = `${title} ${artist} lyrics`.trim();
                let data: YouTubeSearchResult[] = [];
                const ytKey = (import.meta as any).env?.VITE_YOUTUBE_API_KEY?.trim?.();
                if (!hasLocalBackend() && ytKey) {
                  const ytOut = await searchYouTubeApiV3(lyricQuery, ytKey);
                  data = ytOut.items;
                } else if (hasLocalBackend()) {
                  const res = await fetch(`${getApiBase()}/api/search?q=${encodeURIComponent(lyricQuery)}`);
                  const json = await res.json();
                  if (Array.isArray(json)) data = json;
                }
                if (data.length > 0 && playerRef.current && isPlayerReadyRef.current) {
                  resultsRef.current = data;
                  attemptIndexRef.current = 0;
                  playerRef.current.loadVideoById(data[0].videoId);
                  return;
                }
              } catch {}
              const firstId = resultsRef.current[0]?.videoId;
              const watchUrl = firstId ? `https://www.youtube.com/watch?v=${firstId}` : undefined;
              setErrorInfo({
                message: 'Video unavailable for embedded playback.',
                watchUrl,
              });
            } else {
              const firstId = resultsRef.current[0]?.videoId;
              const watchUrl = firstId ? `https://www.youtube.com/watch?v=${firstId}` : undefined;
              setErrorInfo({
                message: 'Video unavailable for embedded playback.',
                watchUrl,
              });
              window.setTimeout(() => {
                onEndedRef.current();
              }, 3500);
            }
          }
        },
      },
    });

    return () => {
      isPlayerReadyRef.current = false;
      try {
        playerRef.current?.destroy?.();
      } catch {}
      playerRef.current = null;
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [apiReady]);

  // 3. Search & cache "<title> <artist> official video" when song changes, reuse loadVideoById
  useEffect(() => {
    if (!title) return;
    let cancelled = false;

    const loadSongVideo = async () => {
      triedLyricFallbackRef.current = false;
      setErrorInfo(null);
      setWebVideoUrl(null);
      setIsLoading(true);
      onStatusMessage?.(null);

      // Web Mode (static hosting): use HTTP-referrer-restricted VITE_YOUTUBE_API_KEY if configured, else iTunes Music Video API
      if (!hasLocalBackend()) {
        const ytKey = (import.meta as any).env?.VITE_YOUTUBE_API_KEY?.trim?.();
        if (ytKey) {
          const ytQuery = `${title} ${artist}`.trim();
          const { items: ytItems, error: ytErr } = await searchYouTubeApiV3(ytQuery, ytKey);

          if (!cancelled && ytItems.length > 0) {
            setIsLoading(false);
            resultsRef.current = ytItems;
            attemptIndexRef.current = 0;
            if (playerRef.current && isPlayerReadyRef.current) {
              suppressTimeUpdateUntilRef.current = performance.now() + 600;
              if (mutedRef.current) playerRef.current.mute?.();
              else {
                playerRef.current.unMute?.();
                playerRef.current.setVolume?.(Math.max(0, Math.min(100, Math.round(volumeRef.current))));
              }
              if (isPlayingRef.current) {
                playerRef.current.loadVideoById({
                  videoId: ytItems[0].videoId,
                  startSeconds: Math.floor(positionMsRef.current / 1000),
                  suggestedQuality: isVisible ? 'default' : 'small',
                });
                playerRef.current.playVideo();
              } else {
                playerRef.current.cueVideoById?.({
                  videoId: ytItems[0].videoId,
                  startSeconds: Math.floor(positionMsRef.current / 1000),
                  suggestedQuality: 'small',
                });
              }
            }
            return;
          }
          if (!cancelled && ytErr) {
            onStatusMessage?.(ytErr);
          }
        }

        try {
          const res = await fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(`${title} ${artist}`.trim())}&media=musicVideo&entity=musicVideo&limit=3`
          );
          if (res.ok) {
            const json = await res.json();
            const hit = Array.isArray(json?.results) ? json.results.find((r: any) => Boolean(r.previewUrl)) : null;
            if (!cancelled && hit?.previewUrl) {
              setWebVideoUrl(hit.previewUrl);
              setIsLoading(false);
              return;
            }
          }
        } catch {}
        if (!cancelled) {
          setIsLoading(false);
          const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${artist}`.trim())}`;
          setErrorInfo({
            message: 'No embeddable music video stream found for this track.',
            watchUrl: ytSearchUrl,
          });
        }
        return;
      }

      const query = isVisible ? `${title} ${artist}`.trim() : `${title} ${artist} audio`.trim();
      const cacheKey = query.toLowerCase();
      const cache = readCache();

      let items: YouTubeSearchResult[] | undefined = cache[cacheKey];

      if (!items || items.length === 0) {
        try {
          const res = await fetch(`${getApiBase()}/api/search?q=${encodeURIComponent(query)}`);
          const data = await res.json();
          if (!res.ok) {
            console.error('[YouTube Search Error]', res.status, data);
            if (!cancelled) {
              const errMsg = data?.error || `YouTube API error (${res.status})`;
              setErrorInfo({ message: errMsg });
              onStatusMessage?.(errMsg);
              setIsLoading(false);
            }
            return;
          }
          items = Array.isArray(data) ? data : [];
          if (items.length > 0) {
            cache[cacheKey] = items;
            writeCache(cache);
          }
        } catch (err: any) {
          console.error('[YouTube Search Fetch Failed]', err);
          if (!cancelled) {
            setErrorInfo({ message: 'Failed to reach /api/search backend.' });
            setIsLoading(false);
          }
          return;
        }
      }

      if (cancelled) return;
      setIsLoading(false);

      if (!items || items.length === 0) {
        setErrorInfo({ message: 'No embeddable video found for this song.' });
        return;
      }

      resultsRef.current = items;
      attemptIndexRef.current = 0;

      if (playerRef.current && isPlayerReadyRef.current) {
        suppressTimeUpdateUntilRef.current = performance.now() + 600;
        if (mutedRef.current) {
          playerRef.current.mute();
        } else {
          playerRef.current.unMute?.();
          playerRef.current.setVolume?.(Math.max(0, Math.min(100, Math.round(volumeRef.current))));
        }
        // Use cueVideoById (0 bandwidth) on standby decks, and lowest video quality when hidden audio-only
        if (isPlayingRef.current) {
          playerRef.current.loadVideoById({
            videoId: items[0].videoId,
            startSeconds: Math.floor(positionMsRef.current / 1000),
            suggestedQuality: isVisible ? 'default' : 'small',
          });
          playerRef.current.playVideo();
        } else {
          playerRef.current.cueVideoById?.({
            videoId: items[0].videoId,
            startSeconds: Math.floor(positionMsRef.current / 1000),
            suggestedQuality: 'small',
          });
        }
      }
    };

    loadSongVideo();

    return () => {
      cancelled = true;
    };
  }, [title, artist]);

  // 4. Sync Play / Pause, Mute & live timestamp with Spotify / active player
  useEffect(() => {
    if (!playerRef.current || !isPlayerReadyRef.current) return;
    try {
      if (muted) {
        playerRef.current.mute?.();
      } else {
        playerRef.current.unMute?.();
        playerRef.current.setVolume?.(Math.max(0, Math.min(100, Math.round(volume))));
      }
    } catch {}
  }, [muted, volume]);

  useEffect(() => {
    if (!seekRequest || !playerRef.current || !isPlayerReadyRef.current) return;
    try {
      suppressTimeUpdateUntilRef.current = performance.now() + 750;
      playerRef.current.seekTo?.(seekRequest.positionMs / 1000, true);
      if (isPlaying) {
        playerRef.current.playVideo?.();
      }
    } catch {}
  }, [seekRequest?.seq]);

  useEffect(() => {
    if (!onTimeUpdate || !isPlaying || muted) return;
    const timer = window.setInterval(() => {
      try {
        if (performance.now() < suppressTimeUpdateUntilRef.current) return;
        const state = playerRef.current?.getPlayerState?.();
        if (state !== 1) return;
        const sec = playerRef.current?.getCurrentTime?.();
        if (typeof sec === 'number' && sec >= 0) {
          onTimeUpdate(Math.round(sec * 1000));
        }
        const dur = playerRef.current?.getDuration?.();
        if (onDurationUpdate && typeof dur === 'number' && dur > 5) {
          onDurationUpdate(Math.round(dur * 1000));
        }
      } catch {}
    }, 50);
    return () => window.clearInterval(timer);
  }, [onTimeUpdate, onDurationUpdate, isPlaying, muted]);

  useEffect(() => {
    if (!playerRef.current || !isPlayerReadyRef.current) return;
    try {
      if (isPlaying) {
        if (mutedRef.current) {
          playerRef.current.mute?.();
        } else {
          playerRef.current.unMute?.();
          playerRef.current.setVolume?.(Math.max(0, Math.min(100, Math.round(volumeRef.current))));
        }
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } catch {
      // Ignore if player not yet cued
    }
  }, [isPlaying]);

  useEffect(() => {
    if (!playerRef.current || !isPlayerReadyRef.current || !isVisible) return;
    const now = performance.now();
    if (now - lastSyncCheckRef.current < 1500) return;
    lastSyncCheckRef.current = now;

    try {
      const videoTimeMs = (playerRef.current.getCurrentTime?.() || 0) * 1000;
      const drift = Math.abs(videoTimeMs - positionMs);
      if (drift > 2500) {
        playerRef.current.seekTo?.(positionMs / 1000, true);
      }
    } catch {
      // Ignore
    }
  }, [positionMs, isVisible]);

  // Sync HTML5 Web Music Video play/pause when webVideoUrl is active
  useEffect(() => {
    const vid = webVideoRef.current;
    if (!vid || !webVideoUrl) return;
    vid.muted = Boolean(muted);
    if (isPlaying && isVisible) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [webVideoUrl, isPlaying, isVisible, muted]);

  return (
    <div
      className={`absolute inset-0 w-full h-full transition-opacity duration-300 ${
        isVisible ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none -z-10'
      }`}
    >
      {webVideoUrl && (
        <video
          ref={webVideoRef}
          src={webVideoUrl}
          playsInline
          autoPlay={isPlaying && isVisible}
          loop
          muted={Boolean(muted)}
          className="w-full h-full object-cover bg-black"
        />
      )}
      <div
        ref={containerRef}
        className={`${webVideoUrl ? 'hidden' : 'w-full h-full'} [&>iframe]:w-full [&>iframe]:h-full ${
          hasLocalBackend() ? 'bg-black' : 'bg-transparent'
        }`}
      />

      {/* Loading / Fallback State */}
      {isVisible && isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm text-white/75 text-xs tracking-widest uppercase">
          Loading video...
        </div>
      )}

      {isVisible && !webVideoUrl && errorInfo && !isLoading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-black/45 backdrop-blur-xs px-4 text-center">
          <div className="text-[11px] sm:text-xs text-white/80">{errorInfo.message}</div>
          {errorInfo.watchUrl && (
            <a
              href={errorInfo.watchUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium text-white transition-colors"
            >
              Watch on YouTube ↗
            </a>
          )}
        </div>
      )}
    </div>
  );
};
