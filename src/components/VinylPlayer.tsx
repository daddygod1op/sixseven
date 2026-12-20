import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Mic2,
  Maximize2,
  Minimize2,
  Heart,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioFrame, LyricLine, TrackInfo } from '../types';
import { FALLBACK_COVER } from '../services/playerConnect';

interface VinylPlayerProps {
  track: TrackInfo;
  audioFrame: AudioFrame;
  primaryColor: string;
  secondaryColor: string;
  currentLine?: LyricLine | null;
  isStandby?: boolean;
  isAudioReactive?: boolean;
  isFavorite?: boolean;
  volume?: number;
  onVolumeChange?: (vol: number) => void;
  onToggleFavorite?: () => void;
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
  isAudioReactive = true,
  isFavorite = false,
  volume = 85,
  onVolumeChange,
  onToggleFavorite,
  onToggleStandby,
  onSwitchToLyrics,
  onPlayPause,
  onPrev,
  onNext,
  onSeek,
}) => {
  const labelPathId = useId().replace(/:/g, '');
  const angleRef = useRef(0);
  const [isSleeveFocused, setIsSleeveFocused] = useState(false);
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

  // Smooth 60fps vinyl rotation via direct DOM transform (0 React re-renders for mobile GPU smoothness)
  useEffect(() => {
    if (!track.isPlaying || isScrubbing) return;
    let rafId: number;
    let lastTime = performance.now();

    const spin = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;
      angleRef.current = (angleRef.current + (dt / 1000) * 68) % 360000;
      if (platterRef.current) {
        platterRef.current.style.transform = `rotate(${angleRef.current}deg)`;
      }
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

    if (Math.abs(delta) > 0.8) {
      st.moved = true;
    }

    st.lastAngle = currentAngle;
    st.accumulatedDeg += delta;
    angleRef.current += delta;
    if (platterRef.current) {
      platterRef.current.style.transform = `rotate(${angleRef.current}deg)`;
    }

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
      if (isSleeveFocused) {
        setIsSleeveFocused(false);
      } else {
        onPlayPause();
      }
    }
    setScrubDeltaMs(0);
  };

  const reactiveEnergy =
    isAudioReactive && track.isPlaying
      ? Math.min(1, audioFrame.bassIntensity * 0.7 + audioFrame.rmsLevel * 0.3)
      : track.isPlaying
      ? 0.25
      : 0.08;

  const coverSrc = track.coverUrl || FALLBACK_COVER;
  const curvedLabelText = `${(track.artist || 'ARTIST').toUpperCase()}  •  ${(track.title || 'TRACK').toUpperCase()}  •  `;

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col justify-between select-none ${
        isStandby
          ? 'h-[100dvh] overflow-y-auto px-3 py-2 sm:px-8 sm:py-5'
          : 'min-h-[420px] sm:min-h-[480px] rounded-3xl px-4 py-4 sm:px-7 sm:py-6'
      }`}
      style={{
        paddingTop: isStandby ? 'max(16px, env(safe-area-inset-top))' : undefined,
        paddingBottom: isStandby ? 'max(16px, env(safe-area-inset-bottom))' : undefined,
        background: `
          radial-gradient(circle at 24% 48%, rgba(234, 88, 12, ${0.22 + reactiveEnergy * 0.16}) 0%, transparent 48%),
          radial-gradient(circle at 75% 22%, ${primaryColor}22 0%, transparent 45%),
          linear-gradient(125deg, #241008 0%, #140905 46%, #0b0604 100%)
        `,
      }}
    >
      {/* Subtle Warm Vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 48%, rgba(0,0,0,0.58) 100%)',
        }}
      />

      {/* Top Header */}
      <div className="relative z-20 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-[#f4eadc]/85">
          <span className="font-serif italic text-sm sm:text-base text-[#f6ede0]">Vinyl Player</span>
          <span className="hidden sm:inline-block text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[#e7cfb4]/75">
            {isAudioReactive ? 'Audio-Reactive' : 'Metadata Sync'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onSwitchToLyrics && (
            <button
              type="button"
              onClick={onSwitchToLyrics}
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs font-medium text-[#f5eadc] transition-all"
            >
              <Mic2 className="w-3.5 h-3.5 text-orange-400" />
              <span>Lyrics</span>
            </button>
          )}
          {onToggleStandby && (
            <button
              type="button"
              onClick={onToggleStandby}
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs font-medium text-[#f5eadc] transition-all"
              title={isStandby ? 'Exit Fullscreen' : 'Fullscreen Vinyl'}
            >
              {isStandby ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isStandby ? 'Exit' : 'Expand'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Composition: Left Turntable + Album Sleeve, Right Editorial Controls */}
      <div className="relative z-20 flex-1 min-h-0 flex flex-col lg:flex-row landscape:flex-row items-center justify-center gap-4 sm:gap-8 lg:gap-14 py-1 sm:py-3">
        {/* LEFT: Album Sleeve + Cream Vinyl Platter + Mechanical Tonearm */}
        <div className="relative flex items-center justify-center shrink-0">
          {/* Warm Amber Ambient Halo */}
          <div
            className="absolute -inset-4 sm:-inset-6 rounded-full blur-2xl pointer-events-none transition-opacity duration-300"
            style={{
              background: `radial-gradient(circle, rgba(249,115,22,${0.2 + reactiveEnergy * 0.22}), transparent 70%)`,
              transform: `scale(${1 + reactiveEnergy * 0.06})`,
            }}
          />

          {/* Turntable Stage Box (Viewport-height-aware so landscape iPhones never clip controls!) */}
          <div
            className="relative flex items-center justify-center"
            style={{
              width: isStandby ? 'min(62vw, 56dvh, 380px)' : 'min(60vw, 48dvh, 330px)',
              height: isStandby ? 'min(58vw, 52dvh, 350px)' : 'min(56vw, 45dvh, 305px)',
            }}
          >
            {/* Album Cover Sleeve peeking out on the left — click to bring forward covering half the vinyl */}
            <button
              type="button"
              onClick={() => setIsSleeveFocused((prev) => !prev)}
              aria-label={isSleeveFocused ? 'Send album sleeve behind vinyl' : 'Bring album sleeve forward'}
              className={`absolute left-0 top-1/2 -translate-y-1/2 rounded-xl sm:rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.85)] border border-white/15 transition-all duration-500 ease-out cursor-pointer focus:outline-none ${
                isSleeveFocused ? 'z-20 translate-x-[14%] scale-105' : 'z-10 translate-x-0 scale-100 hover:scale-[1.02]'
              }`}
              style={{
                width: '62%',
                aspectRatio: '1 / 1',
              }}
            >
              <img
                src={coverSrc}
                alt={track.album}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_COVER;
                }}
                className="w-full h-full object-cover"
              />
              {/* Subtle sleeve edge lighting */}
              <div className="absolute inset-0 bg-gradient-to-r from-white/10 via-transparent to-black/40 pointer-events-none" />
            </button>

            {/* Cream/Ivory Skeuomorphic Vinyl Record */}
            <div
              ref={platterRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative ml-[18%] rounded-full cursor-grab active:cursor-grabbing touch-none flex items-center justify-center shadow-[0_22px_55px_rgba(0,0,0,0.9),0_0_0_2px_rgba(255,255,255,0.08)] transition-[z-index,filter] duration-300 ${
                isSleeveFocused ? 'z-10 brightness-90' : 'z-20 brightness-100'
              }`}
              style={{
                width: '76%',
                aspectRatio: '1 / 1',
                transform: `rotate(${angleRef.current}deg)`,
                willChange: 'transform',
                background: `
                  radial-gradient(circle at center,
                    #e6dfd3 0%,
                    #ddd4c4 38%,
                    #ece5d9 52%,
                    #d6ccb9 68%,
                    #e9e2d6 84%,
                    #cfc4b0 97%,
                    #1a1714 98.5%,
                    #0d0b09 100%
                  )
                `,
              }}
              title="Tap to Play/Pause • Drag to Scratch/Seek"
            >
              {/* Realistic Concentric Vinyl Grooves */}
              <div
                className="absolute inset-[2.5%] rounded-full pointer-events-none opacity-65"
                style={{
                  background:
                    'repeating-radial-gradient(circle at center, rgba(60,48,36,0.16) 0px, rgba(60,48,36,0.16) 1px, transparent 1.5px, transparent 4px)',
                }}
              />

              {/* Specular Light Reflection */}
              <div
                className="absolute inset-0 rounded-full pointer-events-none opacity-45"
                style={{
                  background:
                    'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.55) 28deg, transparent 62deg, transparent 180deg, rgba(255,255,255,0.35) 208deg, transparent 242deg)',
                }}
              />

              {/* Center Dark Record Label with Curved Typography & Artwork */}
              <div className="relative w-[42%] h-[42%] rounded-full bg-[#191614] border-2 border-[#cfc4b0]/70 shadow-[inset_0_2px_10px_rgba(0,0,0,0.85)] flex items-center justify-center overflow-hidden pointer-events-none">
                {/* Subtle blurred artwork inside dark label */}
                <img
                  src={coverSrc}
                  alt=""
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = FALLBACK_COVER;
                  }}
                  className="absolute inset-0 w-full h-full object-cover opacity-25"
                />
                {/* Curved Circular Label Text */}
                <svg viewBox="0 0 120 120" className="w-full h-full relative z-10">
                  <defs>
                    <path
                      id={`label-circle-${labelPathId}`}
                      d="M 60, 60 m -41, 0 a 41,41 0 1,1 82,0 a 41,41 0 1,1 -82,0"
                    />
                  </defs>
                  <text
                    fill="#f3eadc"
                    fontSize="7.4"
                    fontWeight="700"
                    letterSpacing="1.8"
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                  >
                    <textPath href={`#label-circle-${labelPathId}`} startOffset="0%">
                      {curvedLabelText.slice(0, 44)}
                    </textPath>
                  </text>
                </svg>

                {/* Metallic Brushed Center Spindle */}
                <div className="absolute w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-gradient-to-br from-slate-100 via-slate-300 to-slate-500 border border-black/40 shadow-md z-20" />
              </div>
            </div>

            {/* Detailed Mechanical Brass/Wood Tonearm (Top-Right) */}
            <button
              type="button"
              onClick={onPlayPause}
              aria-label={track.isPlaying ? 'Pause and lift tonearm' : 'Play and drop tonearm'}
              className="absolute top-[4%] right-[2%] w-[18%] h-[62%] z-30 cursor-pointer focus:outline-none"
            >
              {/* Pivot Counterweight Base */}
              <div className="absolute top-0 right-1 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-[#2a2725] to-[#12100f] border border-white/15 shadow-[0_8px_20px_rgba(0,0,0,0.8)] flex items-center justify-center">
                <div className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-gradient-to-br from-[#45403c] to-[#1c1a18] border border-white/10" />
              </div>
              {/* Rotating Tonearm Shaft */}
              <div
                className="absolute top-4 right-5 sm:right-6 origin-top transition-transform duration-700 ease-out"
                style={{
                  height: '82%',
                  width: '6px',
                  transform: track.isPlaying ? 'rotate(20deg)' : 'rotate(-4deg)',
                }}
              >
                {/* Counterweight Top */}
                <div className="absolute -top-5 -left-1.5 w-4 h-5 rounded-sm bg-gradient-to-b from-[#3c3835] to-[#1a1816] border border-white/15 shadow" />
                {/* Brass/Wood Arm Tube */}
                <div className="w-full h-full rounded-full bg-gradient-to-r from-[#f0d394] via-[#d2a858] to-[#9b7430] shadow-[2px_4px_12px_rgba(0,0,0,0.75)]" />
                {/* Headshell & Cartridge */}
                <div className="absolute -bottom-3 -left-1.5 w-4 h-6 rounded-sm bg-gradient-to-b from-[#2a2826] to-[#0f0e0d] border border-white/15 shadow-lg">
                  <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-full bg-[#e6c47a]" />
                </div>
              </div>
            </button>

            {/* Live Scrubbing Indicator */}
            {isScrubbing && scrubDeltaMs !== 0 && (
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full bg-black/85 border border-orange-400/40 text-xs font-mono text-[#f7ede0] shadow-xl">
                {scrubDeltaMs > 0 ? '+' : ''}
                {(scrubDeltaMs / 1000).toFixed(1)}s •{' '}
                {formatTime(Math.max(0, Math.min(track.durationMs, track.positionMs + scrubDeltaMs)))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Editorial Track Info, Progress & Glass Capsule Controls */}
        <div className="w-full max-w-sm flex flex-col items-center lg:items-start landscape:items-start text-center lg:text-left landscape:text-left space-y-2.5 sm:space-y-4">
          <div className="w-full space-y-1">
            <div className="flex items-center justify-center lg:justify-start landscape:justify-start gap-2 text-[10px] font-mono uppercase tracking-[0.22em] text-[#d5c3ae]/65">
              <span>{track.isPlaying ? 'Now Playing' : 'Paused'}</span>
              <span>•</span>
              <span>{track.player}</span>
            </div>

            <div className="flex items-center justify-center lg:justify-start landscape:justify-start gap-2.5">
              <h2
                className="text-2xl sm:text-3xl font-bold text-[#faf3e8] tracking-tight truncate"
                style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", serif' }}
              >
                {track.title}
              </h2>
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  className={`min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-full flex items-center justify-center transition-all shrink-0 ${
                    isFavorite ? 'text-orange-400' : 'text-[#d5c3ae]/50 hover:text-[#faf3e8]'
                  }`}
                  aria-label="Toggle Favorite"
                >
                  <Heart className={`w-4 h-4 ${isFavorite ? 'fill-orange-400' : ''}`} />
                </button>
              )}
            </div>

            <p className="text-sm italic text-[#d8c4ae]/80 truncate">
              {track.artist}
              {track.album ? ` — ${track.album}` : ''}
            </p>
          </div>

          {/* Subtle Lyric Line Preview */}
          {currentLine && currentLine.text && (
            <div className="w-full px-3.5 py-2 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-xs text-[#efe3d3]/85 italic truncate">
              {currentLine.text === '♪' ? '♪ Instrumental...' : `“${currentLine.text}”`}
            </div>
          )}

          {/* Warm Orange Progress Slider */}
          <div className="w-full space-y-1.5">
            <input
              type="range"
              min={0}
              max={Math.max(1000, track.durationMs)}
              value={Math.min(track.positionMs, track.durationMs)}
              onChange={(e) => onSeek(parseInt(e.target.value, 10))}
              className="w-full h-1.5 rounded-lg cursor-pointer bg-white/15 accent-orange-500"
              aria-label="Track progress"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#d5c3ae]/65">
              <span>{formatTime(track.positionMs)}</span>
              <span>{formatTime(track.durationMs)}</span>
            </div>
          </div>

          {/* Glass Pill Transport Capsule (44px+ touch targets) */}
          <div className="inline-flex items-center justify-center gap-4 px-5 py-2 rounded-full bg-white/[0.06] backdrop-blur-xl border border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_36px_rgba(0,0,0,0.45)]">
            <button
              type="button"
              onClick={onPrev}
              className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-[#f7ede0] transition-all active:scale-95"
              aria-label="Previous track"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={onPlayPause}
              className="min-w-[48px] min-h-[48px] rounded-full bg-gradient-to-br from-orange-500/30 to-amber-700/30 hover:from-orange-500/45 hover:to-amber-600/45 border border-orange-300/30 flex items-center justify-center text-[#fff8ee] shadow-lg transition-all active:scale-95"
              aria-label={track.isPlaying ? 'Pause' : 'Play'}
            >
              {track.isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-[#f7ede0] transition-all active:scale-95"
              aria-label="Next track"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          {/* Volume Control */}
          {onVolumeChange && (
            <div className="w-full flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onVolumeChange(volume === 0 ? 85 : 0)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#d5c3ae]/70 hover:text-white"
                aria-label={volume === 0 ? 'Unmute' : 'Mute'}
              >
                {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => onVolumeChange(parseInt(e.target.value, 10))}
                className="flex-1 h-1 bg-white/15 rounded-lg cursor-pointer accent-orange-500"
                aria-label="Volume"
              />
              <span className="text-[10px] font-mono text-[#d5c3ae]/55 w-8 text-right">{volume}%</span>
            </div>
          )}
        </div>
      </div>

      {/* Subtle Gesture Hint (Hidden on short landscape screens to keep transport controls visible) */}
      <div className="relative z-20 text-center text-[10px] font-mono text-[#d5c3ae]/40 landscape:hidden lg:landscape:block">
        Tap vinyl or tonearm to play/pause • Drag platter to scratch & seek
      </div>
    </div>
  );
};
