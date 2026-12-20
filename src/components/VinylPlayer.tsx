import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward, Disc3, Mic2, Maximize2, Minimize2 } from 'lucide-react';
import { AudioFrame, LyricLine, TrackInfo } from '../types';
import { FALLBACK_COVER } from '../services/playerConnect';

interface VinylPlayerProps {
  track: TrackInfo;
  audioFrame: AudioFrame;
  primaryColor: string;
  secondaryColor: string;
  currentLine?: LyricLine | null;
  isStandby?: boolean;
  onToggleStandby?: () => void;
  onSwitchToLyrics?: () => void;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (positionMs: number) => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const VinylPlayer: React.FC<VinylPlayerProps> = ({
  track,
  audioFrame,
  primaryColor,
  secondaryColor,
  currentLine,
  isStandby = false,
  onToggleStandby,
  onSwitchToLyrics,
  onPlayPause,
  onPrev,
  onNext,
  onSeek,
}) => {
  const [angle, setAngle] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubDeltaMs, setScrubDeltaMs] = useState(0);
  const platterRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    lastAngle: number;
    startPosMs: number;
    accumulatedDeg: number;
  }>({
    active: false,
    moved: false,
    lastAngle: 0,
    startPosMs: 0,
    accumulatedDeg: 0,
  });

  // Smooth 60fps vinyl rotation when playing and not scrubbing
  useEffect(() => {
    if (!track.isPlaying || isScrubbing) return;
    let rafId: number;
    let lastTime = performance.now();

    const spin = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      // 33.3 RPM ≈ 200 deg/sec -> subtle classy 72 deg/sec visual spin
      setAngle((prev) => (prev + (dt / 1000) * 72) % 360000);
      rafId = requestAnimationFrame(spin);
    };

    rafId = requestAnimationFrame(spin);
    return () => cancelAnimationFrame(rafId);
  }, [track.isPlaying, isScrubbing]);

  const getPointerAngle = (clientX: number, clientY: number): number => {
    if (!platterRef.current) return 0;
    const rect = platterRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const startAngle = getPointerAngle(e.clientX, e.clientY);
    dragStateRef.current = {
      active: true,
      moved: false,
      lastAngle: startAngle,
      startPosMs: track.positionMs,
      accumulatedDeg: 0,
    };
    setIsScrubbing(true);
    setScrubDeltaMs(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active) return;

    const currentAngle = getPointerAngle(e.clientX, e.clientY);
    let delta = currentAngle - st.lastAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    if (Math.abs(delta) > 0.6) {
      st.moved = true;
    }

    st.lastAngle = currentAngle;
    st.accumulatedDeg += delta;
    setAngle((prev) => prev + delta);

    // 1 full rotation (360 deg) = 15 seconds scrub
    const deltaMs = Math.round((st.accumulatedDeg / 360) * 15000);
    setScrubDeltaMs(deltaMs);
  };

  const handlePointerUp = () => {
    const st = dragStateRef.current;
    if (!st.active) return;
    st.active = false;
    setIsScrubbing(false);

    if (st.moved && Math.abs(scrubDeltaMs) > 250) {
      const target = Math.max(0, Math.min(track.durationMs, st.startPosMs + scrubDeltaMs));
      onSeek(target);
    } else if (!st.moved) {
      onPlayPause();
    }
    setScrubDeltaMs(0);
  };

  const beatScale = track.isPlaying ? 1 + audioFrame.bassIntensity * 0.045 : 1;
  const coverSrc = track.coverUrl || FALLBACK_COVER;

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col justify-between select-none ${
        isStandby ? 'min-h-screen p-5 sm:p-8' : 'min-h-[420px] sm:min-h-[460px] rounded-3xl p-4 sm:p-7'
      }`}
      style={{
        background: `radial-gradient(circle at 25% 20%, ${primaryColor}52 0%, transparent 55%), radial-gradient(circle at 80% 85%, ${secondaryColor}45 0%, transparent 58%), linear-gradient(145deg, color-mix(in srgb, ${primaryColor} 22%, #070810) 0%, #06070d 55%, color-mix(in srgb, ${secondaryColor} 18%, #070810) 100%)`,
      }}
    >
      {/* Blurred Cover Art Atmosphere */}
      <img
        src={coverSrc}
        alt=""
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).src = FALLBACK_COVER;
        }}
        className="absolute inset-0 w-full h-full object-cover opacity-20 blur-3xl scale-125 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/45 pointer-events-none" />

      {/* Top Bar */}
      <div className="relative z-20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] backdrop-blur-xl border border-white/15 text-[11px] font-semibold text-white/85">
          <Disc3 className={`w-3.5 h-3.5 ${track.isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '4s' }} />
          <span>{isStandby ? 'StandBy Vinyl' : 'Interactive Vinyl'}</span>
        </div>

        <div className="flex items-center gap-2">
          {onSwitchToLyrics && (
            <button
              onClick={onSwitchToLyrics}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-xl border border-white/15 text-[11px] font-semibold text-white/85 transition-all"
            >
              <Mic2 className="w-3.5 h-3.5" />
              <span>Lyrics</span>
            </button>
          )}
          {onToggleStandby && (
            <button
              onClick={onToggleStandby}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] backdrop-blur-xl border border-white/15 text-[11px] font-semibold text-white/85 transition-all"
              title={isStandby ? 'Exit StandBy Fullscreen' : 'Enter StandBy Mode'}
            >
              {isStandby ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isStandby ? 'Exit StandBy' : 'StandBy'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Responsive Portrait (column) & Landscape/Standby (row) */}
      <div className="relative z-20 flex-1 flex flex-col landscape:flex-row md:flex-row items-center justify-center gap-6 sm:gap-10 py-4">
        {/* Vinyl Platter + Tonearm */}
        <div className="relative flex items-center justify-center shrink-0">
          {/* Beat-reactive Outer Glow */}
          <div
            className="absolute inset-0 rounded-full blur-2xl opacity-55 transition-transform duration-150 pointer-events-none"
            style={{
              background: `radial-gradient(circle, ${primaryColor}, ${secondaryColor} 65%, transparent 75%)`,
              transform: `scale(${beatScale * 1.08})`,
            }}
          />

          {/* Interactive Vinyl Disc */}
          <div
            ref={platterRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`relative rounded-full cursor-grab active:cursor-grabbing touch-none shadow-[0_24px_70px_rgba(0,0,0,0.85)] border border-white/15 flex items-center justify-center ${
              isStandby
                ? 'w-56 h-56 sm:w-72 sm:h-72 lg:w-80 lg:h-80'
                : 'w-52 h-52 sm:w-64 sm:h-64'
            }`}
            style={{
              transform: `rotate(${angle}deg)`,
              background: `
                radial-gradient(circle at center, rgba(255,255,255,0.08) 0%, transparent 45%),
                repeating-radial-gradient(circle at center, #0d0e14 0px, #0d0e14 2px, #171923 3px, #0c0d12 4px)
              `,
            }}
            title="Tap to Play/Pause • Drag to Scratch/Seek"
          >
            {/* Glossy Light Reflection */}
            <div
              className="absolute inset-0 rounded-full pointer-events-none opacity-35"
              style={{
                background:
                  'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.22) 35deg, transparent 75deg, transparent 180deg, rgba(255,255,255,0.16) 215deg, transparent 255deg)',
              }}
            />

            {/* Center Album Art Label */}
            <div className="relative w-[42%] h-[42%] rounded-full overflow-hidden border-2 border-white/25 shadow-inner pointer-events-none">
              <img
                src={coverSrc}
                alt={track.title}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_COVER;
                }}
                className="w-full h-full object-cover"
              />
              {/* Center Spindle Hole */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-3.5 h-3.5 rounded-full bg-slate-900 border-2 border-white/70 shadow" />
              </div>
            </div>
          </div>

          {/* Interactive Tonearm */}
          <button
            type="button"
            onClick={onPlayPause}
            aria-label={track.isPlaying ? 'Lift tonearm and pause' : 'Drop tonearm and play'}
            className="absolute -top-2 -right-3 sm:-right-5 w-16 h-32 pointer-events-auto cursor-pointer group focus:outline-none"
          >
            {/* Pivot Base */}
            <div className="absolute top-1 right-2 w-7 h-7 rounded-full bg-gradient-to-br from-slate-200 to-slate-500 border border-white/40 shadow-lg" />
            {/* Arm */}
            <div
              className="absolute top-4 right-5 w-1.5 h-24 origin-top rounded-full bg-gradient-to-b from-slate-200 via-slate-300 to-slate-500 shadow-md transition-transform duration-500 ease-out"
              style={{
                transform: track.isPlaying ? 'rotate(24deg)' : 'rotate(-6deg)',
              }}
            >
              {/* Headshell */}
              <div
                className="absolute -bottom-2 -left-1 w-3.5 h-5 rounded-sm border border-white/30 shadow"
                style={{ background: primaryColor }}
              />
            </div>
          </button>

          {/* Scrubbing HUD */}
          {isScrubbing && scrubDeltaMs !== 0 && (
            <div className="absolute -bottom-3 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/20 text-xs font-mono text-white shadow-xl">
              {scrubDeltaMs > 0 ? '+' : ''}
              {(scrubDeltaMs / 1000).toFixed(1)}s → {formatTime(Math.max(0, Math.min(track.durationMs, track.positionMs + scrubDeltaMs)))}
            </div>
          )}
        </div>

        {/* Track Info, Live Lyric Ticker & Controls */}
        <div className="w-full max-w-sm flex flex-col items-center md:items-start landscape:items-start text-center md:text-left landscape:text-left space-y-4">
          <div className="w-full">
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/50 mb-1">
              {track.isPlaying ? 'Now Spinning' : 'Paused • Tap Vinyl to Spin'}
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight truncate">
              {track.title}
            </h3>
            <p className="text-sm text-white/70 truncate">{track.artist}</p>
          </div>

          {/* Subtle Current Lyric Line */}
          {currentLine && currentLine.text && (
            <div
              className="w-full px-3.5 py-2 rounded-2xl bg-white/[0.06] backdrop-blur-xl border border-white/10 text-xs sm:text-sm font-medium text-white/90 italic truncate"
              style={{ borderColor: `${primaryColor}55` }}
            >
              {currentLine.text === '♪' ? '♪ Instrumental...' : `“${currentLine.text}”`}
            </div>
          )}

          {/* Seek Bar */}
          <div className="w-full space-y-1">
            <input
              type="range"
              min={0}
              max={Math.max(1000, track.durationMs)}
              value={Math.min(track.positionMs, track.durationMs)}
              onChange={(e) => onSeek(parseInt(e.target.value, 10))}
              className="w-full h-1.5 rounded-lg cursor-pointer bg-white/15"
              style={{ accentColor: primaryColor }}
            />
            <div className="flex justify-between text-[11px] font-mono text-white/50">
              <span>{formatTime(track.positionMs)}</span>
              <span>{formatTime(track.durationMs)}</span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center gap-4">
            <button
              onClick={onPrev}
              className="w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.18] border border-white/20 flex items-center justify-center text-white transition-all active:scale-95"
              title="Previous"
            >
              <SkipBack className="w-4 h-4 fill-white" />
            </button>
            <button
              onClick={onPlayPause}
              className="w-13 h-13 rounded-full border border-white/30 flex items-center justify-center text-white shadow-xl transition-all hover:scale-105 active:scale-95"
              style={{
                background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
              }}
              title={track.isPlaying ? 'Pause' : 'Play'}
            >
              {track.isPlaying ? (
                <Pause className="w-5 h-5 fill-white" />
              ) : (
                <Play className="w-5 h-5 fill-white ml-0.5" />
              )}
            </button>
            <button
              onClick={onNext}
              className="w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.18] border border-white/20 flex items-center justify-center text-white transition-all active:scale-95"
              title="Next"
            >
              <SkipForward className="w-4 h-4 fill-white" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Gesture Hint */}
      <div className="relative z-20 text-center text-[10px] font-mono text-white/40">
        Tap vinyl or tonearm to play/pause • Drag platter to scratch & seek
      </div>
    </div>
  );
};
