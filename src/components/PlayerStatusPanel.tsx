import React, { useState } from 'react';
import { LyricsData, TrackInfo } from '../types';
import { searchOnlineTrack, SearchResultTrack, POPULAR_TRACKS } from '../services/playerConnect';
import {
  SpotifyProfile,
  getSpotifyClientId,
  getSpotifyRedirectUri,
  setSpotifyClientId,
} from '../services/spotifyAuth';

interface PlayerStatusPanelProps {
  track: TrackInfo;
  lyrics: LyricsData | null;
  timingOffsetMs: number;
  onOffsetChange: (offsetMs: number) => void;
  onResetOffset: () => void;
  onSelectPlayer?: (player: string) => void;
  onLoadTrack?: (track: SearchResultTrack) => void;
  onSendCommand?: (command: string) => void;
  spotifyConnected?: boolean;
  spotifyProfile?: SpotifyProfile | null;
  spotifyStatusMessage?: string | null;
  spotifyDeviceName?: string | null;
  onConnectSpotify?: (clientId?: string) => void;
  onDisconnectSpotify?: () => void;
  onUploadLocalAudio?: () => void;
  onSyncSpotifyNow?: () => void;
}

export const PlayerStatusPanel: React.FC<PlayerStatusPanelProps> = ({
  track,
  lyrics,
  timingOffsetMs,
  onOffsetChange,
  onResetOffset,
  onSelectPlayer,
  onLoadTrack,
  onSendCommand,
  spotifyConnected = false,
  spotifyProfile = null,
  spotifyStatusMessage = null,
  spotifyDeviceName = null,
  onConnectSpotify,
  onDisconnectSpotify,
  onUploadLocalAudio,
  onSyncSpotifyNow,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultTrack[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [desktopNotice, setDesktopNotice] = useState<string | null>(null);
  const [clientIdInput, setClientIdInput] = useState(() => getSpotifyClientId());
  const [copiedUri, setCopiedUri] = useState(false);
  const redirectUri = getSpotifyRedirectUri();

  const isDesktopApp = Boolean(typeof window !== 'undefined' && (window as any).electronAPI);
  const isPlayerRunning = Boolean(track.player && track.player !== 'None');
  const canAccessPlayer = isPlayerRunning;
  const currentSong = track.title || 'No active song';
  const lyricsFound = Boolean(lyrics && lyrics.lines.length > 0);
  const wordTimestampsAvailable = Boolean(lyrics && lyrics.isWordLevel);

  const SUPPORTED_PLAYERS = [
    {
      id: 'Web Player',
      name: 'AuraSync Web Audio',
      icon: '🌐',
      desc: 'Built-in Synth, Catalog & Local File Playback',
      desktopOnly: false,
    },
    {
      id: 'Spotify',
      name: 'Spotify Desktop',
      icon: '🟢',
      desc: isDesktopApp ? 'Win32 Process & Active Track Sync' : 'Requires AuraSync Desktop App (Windows)',
      desktopOnly: !isDesktopApp,
    },
    {
      id: 'Amazon Music',
      name: 'Amazon Music',
      icon: '🔵',
      desc: isDesktopApp ? 'Amazon Music Desktop & Web Stream' : 'Requires AuraSync Desktop App (Windows)',
      desktopOnly: !isDesktopApp,
    },
    {
      id: 'System Media',
      name: 'Windows GSMTC',
      icon: '🪟',
      desc: isDesktopApp ? 'Browser / YouTube / Tidal / Local Audio' : 'Requires AuraSync Desktop App (Windows)',
      desktopOnly: !isDesktopApp,
    },
  ];

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    const results = await searchOnlineTrack(searchQuery);
    setSearchResults(results);
    setIsSearching(false);
  };

  return (
    <div className="bg-slate-900/60 backdrop-blur-md border border-slate-800/80 rounded-2xl p-6 shadow-xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            Universal Music Player Hub & Direct Connect
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Auto-detects Spotify, Amazon Music, and Apple Music, or search and sync any song instantly.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 font-semibold">
            Active: {track.player || 'Spotify'}
          </span>
        </div>
      </div>

      {/* Supported Music Players Grid */}
      <div className="space-y-2">
        <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {isDesktopApp ? 'Connected Music Platforms' : 'Playback Sources (Web Mode)'}
        </label>
        {!isDesktopApp && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200/90">
            <strong>Web Mode:</strong> Browsers sandbox background audio and cannot read Spotify Desktop, Amazon Music, Apple Music, or Windows GSMTC. Use <strong>AuraSync Web Audio</strong> below, search the catalog, or upload a local audio file.
          </div>
        )}
        {desktopNotice && (
          <div className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-xs text-indigo-200 flex items-center justify-between gap-2">
            <span>{desktopNotice}</span>
            <button onClick={() => setDesktopNotice(null)} className="text-white/60 hover:text-white">✕</button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SUPPORTED_PLAYERS.map((p) => {
            const isActive = !p.desktopOnly && (track.player?.toLowerCase().includes(p.id.toLowerCase()) || (!isDesktopApp && p.id === 'Web Player'));

            return (
              <div
                key={p.id}
                onClick={() => {
                  if (p.desktopOnly) {
                    setDesktopNotice(`${p.name} background detection requires the AuraSync Windows Desktop app (browsers cannot access system media bridges).`);
                    return;
                  }
                  onSelectPlayer && onSelectPlayer(p.id);
                }}
                className={`p-4 rounded-xl border transition-all ${
                  p.desktopOnly
                    ? 'bg-slate-950/40 border-slate-800/50 opacity-65 cursor-not-allowed'
                    : isActive
                    ? 'bg-slate-800 border-indigo-500 shadow-lg shadow-indigo-500/20 ring-1 ring-indigo-500 cursor-pointer'
                    : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xl">{p.icon}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      p.desktopOnly
                        ? 'text-slate-400 bg-slate-800/80'
                        : isActive
                        ? 'text-emerald-400 bg-emerald-500/20'
                        : 'text-slate-500 bg-slate-900'
                    }`}
                  >
                    {p.desktopOnly ? 'DESKTOP ONLY' : isActive ? '● ACTIVE' : '○ READY'}
                  </span>
                </div>
                <div className="font-bold text-sm text-white">{p.name}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{p.desc}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mode 1: Official Spotify Web API (OAuth PKCE) */}
      <div className="bg-slate-950/85 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <span>🟢</span>
              <span>Spotify Web API Connect (OAuth PKCE)</span>
              {spotifyConnected && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  ● CONNECTED
                </span>
              )}
            </h4>
            <p className="text-xs text-slate-400 mt-1">
              Sync live track metadata, album artwork, and playback progress from your Spotify account on mobile & desktop.
            </p>
          </div>
          {spotifyConnected && onDisconnectSpotify && (
            <button
              type="button"
              onClick={onDisconnectSpotify}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-bold text-rose-300 transition-all"
            >
              Disconnect Spotify
            </button>
          )}
        </div>

        {spotifyConnected ? (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="font-bold text-white">
                Account: {spotifyProfile?.display_name || spotifyProfile?.id || 'Spotify User'}
                {spotifyProfile?.product && (
                  <span className="ml-2 text-[10px] uppercase px-2 py-0.5 rounded bg-white/10 text-emerald-300">
                    {spotifyProfile.product}
                  </span>
                )}
              </div>
              <div className="text-emerald-200/80">
                {spotifyStatusMessage ||
                  (spotifyDeviceName
                    ? `Active Device: ${spotifyDeviceName}`
                    : 'Spotify Connected — Checking playback...')}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onSyncSpotifyNow && (
                <button
                  type="button"
                  onClick={onSyncSpotifyNow}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-xs font-semibold text-emerald-200 transition-all"
                >
                  ↻ Sync Now
                </button>
              )}
              {onUploadLocalAudio && (
                <button
                  type="button"
                  onClick={onUploadLocalAudio}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-all"
                >
                  📁 Play Local Audio
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {spotifyStatusMessage && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                {spotifyStatusMessage}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-8 space-y-1">
                <label className="text-[11px] font-semibold text-slate-300 block">
                  Spotify App Client ID (from developer.spotify.com/dashboard)
                </label>
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => {
                    setClientIdInput(e.target.value);
                    setSpotifyClientId(e.target.value);
                  }}
                  placeholder="Paste your 32-character Spotify Client ID..."
                  className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="sm:col-span-4">
                <button
                  type="button"
                  onClick={() => onConnectSpotify?.(clientIdInput)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all shadow-lg shadow-emerald-600/25"
                >
                  Connect Spotify
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2">
              <span className="truncate">
                Redirect URI: <code className="text-emerald-300 select-all">{redirectUri}</code>
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(redirectUri);
                  setCopiedUri(true);
                  setTimeout(() => setCopiedUri(false), 1800);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold shrink-0"
              >
                {copiedUri ? 'Copied!' : 'Copy URI'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Direct Online Song Search & Immediate Sync */}
      <div className="bg-slate-950/80 border border-indigo-500/30 rounded-xl p-5 space-y-4">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <span>🔎</span>
            <span>Search & Sync Any Song (Spotify / Amazon Music / Global Catalog)</span>
          </h4>
          <p className="text-xs text-slate-400 mt-1">
            Search any track to instantly load real album artwork, sync word-by-word LRCLIB lyrics, and play the audio stream.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            placeholder="Type song title or artist (e.g. Blinding Lights, Flowers, Levitating)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={isSearching}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/30 disabled:opacity-50"
          >
            {isSearching ? 'Searching...' : 'Search & Load'}
          </button>
        </form>

        {/* Search Results Display */}
        {searchResults.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
            {searchResults.map((res, i) => (
              <div
                key={i}
                onClick={() => onLoadTrack && onLoadTrack(res)}
                className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/80 hover:bg-indigo-950/50 border border-slate-800 hover:border-indigo-500/60 cursor-pointer transition-all group"
              >
                <img
                  src={res.coverUrl}
                  alt={res.title}
                  className="w-10 h-10 rounded-lg object-cover shadow border border-slate-700 group-hover:scale-105 transition-transform"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-white truncate">{res.title}</div>
                  <div className="text-[11px] text-slate-400 truncate">{res.artist}</div>
                </div>
                <span className="text-xs text-indigo-400 font-bold group-hover:translate-x-1 transition-transform">
                  ▶
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Quick Popular Picks */}
        <div className="pt-2 border-t border-slate-800/80">
          <div className="text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-wider">
            Quick Test Tracks:
          </div>
          <div className="flex flex-wrap gap-2">
            {POPULAR_TRACKS.map((pop, idx) => (
              <button
                key={idx}
                onClick={() => onLoadTrack && onLoadTrack(pop)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-xs text-slate-300 hover:text-white transition-all flex items-center gap-1.5"
              >
                <span>🎵</span>
                <span className="font-semibold">{pop.title}</span>
                <span className="text-slate-500">— {pop.artist}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Windows Native Media Control Keys */}
      <div className="bg-slate-950/60 rounded-xl border border-slate-800/80 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold text-white">System Media Keyboard Dispatcher</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Commands your active Spotify Desktop or Amazon Music app via Windows hardware multimedia keys.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onSendCommand && onSendCommand('PrevTrack')}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all shadow"
            title="Send Previous Track to Spotify/Amazon Music"
          >
            ⏮ Prev
          </button>
          <button
            onClick={() => onSendCommand && onSendCommand('PlayPause')}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/30"
            title="Send Play/Pause to Spotify/Amazon Music"
          >
            ⏯ Play / Pause
          </button>
          <button
            onClick={() => onSendCommand && onSendCommand('NextTrack')}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all shadow"
            title="Send Next Track to Spotify/Amazon Music"
          >
            ⏭ Next
          </button>
        </div>
      </div>

      {/* Diagnostics Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="flex items-center gap-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800/60">
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
              isPlayerRunning
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-rose-500/20 text-rose-400'
            }`}
          >
            {isPlayerRunning ? '✓' : '✕'}
          </span>
          <div>
            <div className="text-xs font-semibold text-white">Music Player Running</div>
            <div className="text-[11px] text-slate-400">{track.player || 'Listening on Windows GSMTC'}</div>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800/60">
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
              canAccessPlayer
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-rose-500/20 text-rose-400'
            }`}
          >
            {canAccessPlayer ? '✓' : '✕'}
          </span>
          <div>
            <div className="text-xs font-semibold text-white">Application Player Access</div>
            <div className="text-[11px] text-slate-400">Granted via Native Windows Bridge</div>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800/60">
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
              lyricsFound
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-400'
            }`}
          >
            {lyricsFound ? '✓' : '!'}
          </span>
          <div>
            <div className="text-xs font-semibold text-white">Lyrics Availability</div>
            <div className="text-[11px] text-slate-400">
              {lyricsFound
                ? `${lyrics?.lines.length} lines loaded (${currentSong})`
                : 'Searching licensed providers...'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 p-3 bg-slate-950/60 rounded-xl border border-slate-800/60">
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
              wordTimestampsAvailable
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-400'
            }`}
          >
            {wordTimestampsAvailable ? '✓' : '—'}
          </span>
          <div>
            <div className="text-xs font-semibold text-white">Word-Level Timestamps</div>
            <div className="text-[11px] text-slate-400">
              {wordTimestampsAvailable ? 'Authentic Syllable Timing' : 'Line-Level Fallback Mode'}
            </div>
          </div>
        </div>
      </div>

      {/* Per-Track Timing Offset Controls */}
      <div className="p-4 bg-slate-950/80 rounded-xl border border-slate-800 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white flex items-center gap-2">
            Per-Track Timing Offset
            <span className="font-mono text-indigo-400">
              {timingOffsetMs > 0 ? `+${timingOffsetMs}ms (Earlier)` : `${timingOffsetMs}ms (Later)`}
            </span>
          </span>
          <button
            onClick={onResetOffset}
            className="text-xs text-slate-400 hover:text-white underline font-medium"
          >
            Reset Offset
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => onOffsetChange(timingOffsetMs - 200)}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg font-bold"
          >
            -200ms
          </button>
          <input
            type="range"
            min="-3000"
            max="3000"
            step="50"
            value={timingOffsetMs}
            onChange={(e) => onOffsetChange(parseInt(e.target.value))}
            className="flex-1 accent-indigo-500"
          />
          <button
            onClick={() => onOffsetChange(timingOffsetMs + 200)}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg font-bold"
          >
            +200ms
          </button>
        </div>
      </div>
    </div>
  );
};
