import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Headphones, Music2, Radio, RotateCcw, Sliders, Sparkles, Video, X } from 'lucide-react';
import { AudioFrame, TrackInfo } from '../types';
import { SearchResultTrack } from '../services/playerConnect';
import { audioEngine } from '../services/audioEngine';
import { AutoMixSettings, TrackAudioFeatures, TransitionPlan } from '../services/automixEngine';

interface DjRigV9Props {
  isOpen: boolean;
  onClose: () => void;
  track: TrackInfo;
  nextTrack: SearchResultTrack;
  audioFrame: AudioFrame;
  autoFadeEnabled: boolean;
  autoFadeSeconds: number;
  autoFadeProgress: number;
  aiDjActive: boolean;
  onToggleAiDj: () => void;
  onToggleAutoFade: () => void;
  onChangeAutoFadeSeconds: (sec: number) => void;
  onCrossfadeChange: (ratio: number) => void;
  onFadeToNext: () => void;
  onPlayPause: () => void;
  onSeekToTime: (ms: number) => void;
  onOpenSearchForQueue: () => void;
  onToggleVideoMode: () => void;
  currentFeatures?: TrackAudioFeatures;
  transitionPlan?: TransitionPlan;
  automixSettings?: AutoMixSettings;
  onUpdateAutomixSettings?: (patch: Partial<AutoMixSettings>) => void;
}

const TOUR_STEPS = [
  {
    title: '1. Brushed-Metal Master Strip & Dual Waveforms',
    body: 'Top left & right channel faders with live LED VU meters control Deck A and Deck B output. The center REC button marks live mix recording, and the dual waveform tracks both decks.',
  },
  {
    title: '2. Large Scratch Turntables & Tonearms',
    body: 'Grab and drag either vinyl platter to scratch! Tonearms swing onto the vinyl during playback. Use the pitch sliders, SYNC, and - / + nudges on each side to beatmatch.',
  },
  {
    title: '3. Cue Points, Automix & Brushed Crossfader',
    body: 'Press Set to save a Cue Point and Jump (↶) to snap back to it anytime. Hit ▶ AUTOMIX for equal-power dual-deck mixing or slide the silver Crossfader between Deck A and Deck B.',
  },
  {
    title: '4. Bass/Treble Polish, Split-Cue & vjay VideoMix',
    body: 'Fine-tune Bass & Treble EQ, toggle Split-Cue headphones, or launch vjay VideoMix for synchronized music video transitions.',
  },
];

function formatRemaining(posMs: number, durMs: number): string {
  const remSec = Math.max(0, Math.floor((durMs - posMs) / 1000));
  const m = Math.floor(remSec / 60);
  const s = remSec % 60;
  return `-${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export const DjRigV9: React.FC<DjRigV9Props> = ({
  isOpen,
  onClose,
  track,
  nextTrack,
  audioFrame,
  autoFadeEnabled,
  autoFadeProgress,
  aiDjActive,
  onToggleAiDj,
  onToggleAutoFade,
  onCrossfadeChange,
  onFadeToNext,
  onPlayPause,
  onSeekToTime,
  onOpenSearchForQueue,
  onToggleVideoMode,
  currentFeatures,
  transitionPlan,
  automixSettings,
  onUpdateAutomixSettings,
}) => {
  const [deckARot, setDeckARot] = useState(0);
  const [deckBRot, setDeckBRot] = useState(40);
  const [scratchA, setScratchA] = useState(false);
  const [scratchB, setScratchB] = useState(false);
  const scratchRef = useRef<{ deck: 'A' | 'B'; lastX: number } | null>(null);

  const [volA, setVolA] = useState(85);
  const [volB, setVolB] = useState(85);
  const [pitchA, setPitchA] = useState(0); // -8..+8 %
  const [pitchB, setPitchB] = useState(0);
  const [syncA, setSyncA] = useState(false);
  const [syncB, setSyncB] = useState(true);
  const [cuePointA, setCuePointA] = useState<number | null>(null);
  const [cuePointB, setCuePointB] = useState<number>(0);
  const [crossfader, setCrossfader] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [splitCue, setSplitCue] = useState(false);
  const [showToneStrip, setShowToneStrip] = useState(false);
  const [showAutoMixDebug, setShowAutoMixDebug] = useState(false);
  const [bassDb, setBassDb] = useState(0);
  const [trebleDb, setTrebleDb] = useState(0);
  const [tourStep, setTourStep] = useState<number | null>(() =>
    localStorage.getItem('aurasync_v9_dj_tour_seen') ? null : 0
  );

  const [waveTick, setWaveTick] = useState(0);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFadeRef = useRef(0);

  useEffect(() => {
    if (autoFadeProgress > 0) {
      setCrossfader(Math.round(autoFadeProgress * 100));
    } else if (prevFadeRef.current > 0) {
      setCrossfader(0);
    }
    prevFadeRef.current = autoFadeProgress;
  }, [autoFadeProgress]);

  useEffect(() => {
    if (!isOpen) return;
    let rafId: number;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const rpmDeg = (33.33 / 60) * 360; // Classic 33⅓ RPM turntable speed
      if (track.isPlaying && !scratchA) {
        setDeckARot((r) => (r + rpmDeg * (1 + pitchA / 100) * dt) % 360);
      }
      if ((autoFadeProgress > 0 || syncB) && !scratchB) {
        const activeSpeed = autoFadeProgress > 0 ? 1 + pitchB / 100 : 0.25;
        setDeckBRot((r) => (r + rpmDeg * activeSpeed * dt) % 360);
      }
      setWaveTick((t) => t + dt * (track.isPlaying ? 55 : 6));
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, track.isPlaying, scratchA, scratchB, pitchA, pitchB, autoFadeProgress, syncB]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark recessed waveform background
    ctx.fillStyle = '#0c0d11';
    ctx.fillRect(0, 0, w, h);

    // Beatgrid markers
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    const offset = (waveTick * 2) % 32;
    for (let x = -offset; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    const spec = audioFrame.spectrum || [];
    const half = w / 2;

    // Left waveform (Deck A - warm amber/white)
    for (let x = 0; x < half - 6; x += 4) {
      const idx = Math.floor(((x + Math.floor(waveTick * 0.6)) % 128) % Math.max(1, spec.length));
      const amp = track.isPlaying ? Math.max(0.1, spec[idx] ?? 0.25) : 0.08;
      const barH = amp * (h * 0.78);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.fillRect(x, (h - barH) / 2, 2, barH);
    }

    // Right waveform (Deck B - cool cyan/blue)
    for (let x = half + 6; x < w; x += 4) {
      const idx = Math.floor(((x + Math.floor(waveTick * 0.45)) % 128) % Math.max(1, spec.length));
      const amp = autoFadeProgress > 0 ? Math.max(0.14, spec[idx] ?? 0.3) : 0.14 + Math.sin(x * 0.09) * 0.08;
      const barH = amp * (h * 0.78);
      ctx.fillStyle = autoFadeProgress > 0 ? 'rgba(56, 189, 248, 0.9)' : 'rgba(148, 163, 184, 0.55)';
      ctx.fillRect(x, (h - barH) / 2, 2, barH);
    }

    // Red Cue / Playhead lines
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(half * 0.62, 0, 2, h);
    ctx.fillRect(half + half * 0.38, 0, 2, h);
  }, [isOpen, waveTick, audioFrame, track.isPlaying, autoFadeProgress]);

  if (!isOpen) return null;

  const vuL = Math.min(8, Math.round((audioFrame.bassIntensity * 0.7 + audioFrame.rmsLevel * 0.3) * 8));
  const vuR = Math.min(8, Math.round((audioFrame.midIntensity * 0.6 + audioFrame.highIntensity * 0.4) * 8));

  const getSpotlight = (idx: number) => {
    if (tourStep === null) return '';
    return tourStep === idx
      ? 'relative z-30 ring-2 ring-sky-400 shadow-[0_0_35px_rgba(56,189,248,0.4)] rounded-2xl'
      : 'opacity-25 blur-[5px] pointer-events-none transition-all duration-300';
  };

  const renderTurntable = (
    side: 'A' | 'B',
    rot: number,
    coverUrl: string | undefined,
    isSpinning: boolean,
    pitch: number,
    onPitch: (v: number) => void,
    sync: boolean,
    onToggleSync: () => void,
    bpm: number
  ) => {
    const isLeft = side === 'A';
    return (
      <div className="flex items-center justify-center gap-3 sm:gap-4 w-full">
        {/* Left-aligned Pitch/Sync Rail (when Deck A) */}
        {isLeft && (
          <div className="flex flex-col items-center gap-2.5 py-2 px-1.5 rounded-2xl bg-[#18191e] border border-white/10 shadow-inner">
            <span className="text-[10px] font-mono font-bold text-white/90">
              {(bpm * (1 + pitch / 100)).toFixed(0)} <span className="text-[8px] text-white/45">BPM</span>
            </span>
            <input
              type="range"
              min="-8"
              max="8"
              step="0.5"
              value={pitch}
              onChange={(e) => onPitch(parseFloat(e.target.value))}
              className="w-24 -rotate-90 my-9 accent-slate-200 cursor-pointer"
              title={`Pitch: ${pitch > 0 ? '+' : ''}${pitch}%`}
            />
            <button
              onClick={onToggleSync}
              className={`px-2.5 py-1 rounded text-[9px] font-bold tracking-wider border transition-colors ${
                sync
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : 'bg-[#25272e] border-white/15 text-white/75 hover:text-white'
              }`}
            >
              SYNC
            </button>
            <div className="flex gap-1">
              <button
                onClick={() => onSeekToTime(Math.max(0, track.positionMs - 2000))}
                className="w-5 h-5 rounded bg-[#25272e] border border-white/10 text-[10px] text-white/80 hover:bg-white/15"
                title="Nudge Back 2s"
              >
                -
              </button>
              <button
                onClick={() => onSeekToTime(Math.min(track.durationMs, track.positionMs + 2000))}
                className="w-5 h-5 rounded bg-[#25272e] border border-white/10 text-[10px] text-white/80 hover:bg-white/15"
                title="Nudge Forward 2s"
              >
                +
              </button>
            </div>
          </div>
        )}

        {/* Turntable Platter + Tonearm */}
        <div className="relative flex flex-col items-center">
          {/* Load Track Icon */}
          <button
            onClick={onOpenSearchForQueue}
            className="absolute -top-1 left-0 z-20 w-8 h-8 rounded-full bg-[#24262d] hover:bg-white/20 border border-white/20 flex items-center justify-center text-white/85 shadow-lg transition-colors"
            title={`Load / Queue Track for Deck ${side}`}
          >
            <Music2 className="w-3.5 h-3.5" />
          </button>

          {/* Platter Outer Strobe Rim */}
          <div
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              scratchRef.current = { deck: side, lastX: e.clientX };
              if (side === 'A') setScratchA(true);
              else setScratchB(true);
            }}
            onPointerMove={(e) => {
              if (!scratchRef.current || scratchRef.current.deck !== side) return;
              const dx = e.clientX - scratchRef.current.lastX;
              scratchRef.current.lastX = e.clientX;
              if (side === 'A') setDeckARot((r) => (r + dx * 1.4) % 360);
              else setDeckBRot((r) => (r + dx * 1.4) % 360);
            }}
            onPointerUp={() => {
              scratchRef.current = null;
              setScratchA(false);
              setScratchB(false);
            }}
            className="relative w-52 h-52 sm:w-60 sm:h-60 rounded-full p-2.5 cursor-grab active:cursor-grabbing select-none"
            style={{
              background:
                'repeating-conic-gradient(from 0deg, #94a3b8 0deg 2deg, #16181e 2deg 6deg)',
              boxShadow: '0 22px 50px rgba(0,0,0,0.85), inset 0 2px 3px rgba(255,255,255,0.25)',
            }}
          >
            {/* Red Strobe Glow Light */}
            <div
              className="absolute bottom-3 left-6 w-3 h-3 rounded-full pointer-events-none transition-opacity"
              style={{
                background: '#ef4444',
                boxShadow: '0 0 14px 4px rgba(239,68,68,0.85)',
                opacity: isSpinning ? 1 : 0.35,
              }}
            />

            {/* Rotating Vinyl Record */}
            <div
              className="w-full h-full rounded-full bg-gradient-to-br from-[#14151a] via-[#050608] to-[#1a1c22] border-4 border-[#0c0d11] flex items-center justify-center relative overflow-hidden"
              style={{ transform: `rotate(${rot}deg)` }}
            >
              <div className="absolute inset-3 rounded-full border border-white/[0.06]" />
              <div className="absolute inset-6 rounded-full border border-white/[0.05]" />
              <div className="absolute inset-9 rounded-full border border-white/[0.04]" />
              {/* Center Album Artwork Vinyl Label */}
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={`Deck ${side}`}
                  className="w-32 h-32 sm:w-36 sm:h-36 rounded-full object-cover border-2 border-black/80 shadow-xl pointer-events-none"
                />
              ) : (
                <div className="w-32 h-32 rounded-full bg-gradient-to-br from-indigo-600 to-pink-600 flex items-center justify-center text-white font-bold text-xs">
                  DECK {side}
                </div>
              )}
              {/* Spindle */}
              <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-b from-slate-100 to-slate-500 border border-black/60 absolute shadow" />
            </div>

            {/* Articulated Chrome Tonearm */}
            <div
              className="absolute -top-1 right-2 w-12 h-40 pointer-events-none origin-[72%_14%] transition-transform duration-700 ease-out z-20"
              style={{ transform: isSpinning ? 'rotate(20deg)' : 'rotate(-4deg)' }}
            >
              {/* Tonearm Gimbal Base */}
              <div className="w-9 h-9 rounded-full bg-gradient-to-b from-slate-200 to-slate-600 border border-black/60 shadow-lg mx-auto flex items-center justify-center">
                <div className="w-4 h-4 rounded-full bg-slate-800 border border-white/30" />
              </div>
              {/* Chrome Arm Shaft */}
              <div className="w-1.5 h-24 bg-gradient-to-r from-slate-100 via-slate-400 to-slate-200 mx-auto rounded-full shadow -mt-1 rotate-[6deg]" />
              {/* Headshell Cartridge */}
              <div className="w-3.5 h-6 bg-gradient-to-b from-slate-700 to-black border border-white/25 rounded-sm mx-auto -mt-1 rotate-[14deg] shadow-md" />
            </div>
          </div>
        </div>

        {/* Right-aligned Pitch/Sync Rail (when Deck B) */}
        {!isLeft && (
          <div className="flex flex-col items-center gap-2.5 py-2 px-1.5 rounded-2xl bg-[#18191e] border border-white/10 shadow-inner">
            <span className="text-[10px] font-mono font-bold text-white/90">
              {(bpm * (1 + pitch / 100)).toFixed(0)} <span className="text-[8px] text-white/45">BPM</span>
            </span>
            <input
              type="range"
              min="-8"
              max="8"
              step="0.5"
              value={pitch}
              onChange={(e) => onPitch(parseFloat(e.target.value))}
              className="w-24 -rotate-90 my-9 accent-slate-200 cursor-pointer"
              title={`Pitch: ${pitch > 0 ? '+' : ''}${pitch}%`}
            />
            <button
              onClick={onToggleSync}
              className={`px-2.5 py-1 rounded text-[9px] font-bold tracking-wider border transition-colors ${
                sync
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : 'bg-[#25272e] border-white/15 text-white/75 hover:text-white'
              }`}
            >
              SYNC
            </button>
            <div className="flex gap-1">
              <button
                onClick={onFadeToNext}
                className="w-5 h-5 rounded bg-[#25272e] border border-white/10 text-[10px] text-white/80 hover:bg-white/15"
                title="Mix Deck B"
              >
                -
              </button>
              <button
                onClick={onFadeToNext}
                className="w-5 h-5 rounded bg-[#25272e] border border-white/10 text-[10px] text-white/80 hover:bg-white/15"
                title="Mix Deck B"
              >
                +
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-2xl flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fadeIn select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl rounded-[26px] border border-white/20 shadow-[0_36px_120px_rgba(0,0,0,0.9),inset_0_1px_1px_rgba(255,255,255,0.28)] overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, #2b2e35 0%, #1c1e24 22%, #181a1f 80%, #24262d 100%)',
        }}
      >
        {/* TOP STRIP: CH1 Fader + VU | Deck A Info | REC & Settings | Deck B Info | CH2 Fader + VU */}
        <div className={`px-4 py-3 bg-gradient-to-b from-[#1e2026] to-[#111216] border-b border-black/80 ${getSpotlight(0)}`}>
          <div className="flex items-center justify-between gap-3">
            {/* CH 1 Fader + LED VU */}
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0"
                max="100"
                value={volA}
                onChange={(e) => {
                  const v = parseInt(e.target.value);
                  setVolA(v);
                  audioEngine.setVolume(v / 100);
                }}
                className="w-16 -rotate-90 my-5 accent-slate-200 cursor-pointer"
                title="Deck A Channel Volume"
              />
              <div className="flex flex-col-reverse gap-0.5">
                {Array.from({ length: 8 }).map((_, s) => (
                  <div
                    key={s}
                    className="w-2 h-1 rounded-xs"
                    style={{
                      backgroundColor:
                        s < vuL ? (s >= 7 ? '#ef4444' : s >= 5 ? '#f59e0b' : '#22c55e') : 'rgba(255,255,255,0.1)',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Deck A Track + Remaining */}
            <div className="flex-1 min-w-0 flex items-center justify-between px-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">{track.title}</div>
                <div className="text-[11px] text-white/55 truncate">{track.artist}</div>
              </div>
              <div className="text-lg font-mono font-bold text-white/90 pl-3">
                {formatRemaining(track.positionMs, track.durationMs)}
              </div>
            </div>

            {/* Center REC + Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setIsRecording((r) => !r)}
                className={`w-11 h-11 rounded-full bg-gradient-to-b from-slate-200 to-slate-500 border-2 border-black/60 shadow-lg flex items-center justify-center transition-transform active:scale-95`}
                title={isRecording ? 'Recording Mix (Click to Stop)' : 'Record Live DJ Mix'}
              >
                <span
                  className={`w-4 h-4 rounded-full ${
                    isRecording ? 'bg-red-600 animate-pulse shadow-[0_0_12px_#ef4444]' : 'bg-red-700/80'
                  }`}
                />
              </button>
              <button
                onClick={() => setTourStep(0)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/80"
                title="Start iDJ Live Spotlight Tour"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500/30 border border-white/15 flex items-center justify-center text-white"
                title="Close DJ Rig"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Deck B Remaining + Track */}
            <div className="flex-1 min-w-0 flex items-center justify-between px-2 text-right">
              <div className="text-lg font-mono font-bold text-sky-300/90 pr-3">
                {formatRemaining(0, nextTrack.durationMs || 210000)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">{nextTrack.title}</div>
                <div className="text-[11px] text-white/55 truncate">{nextTrack.artist}</div>
              </div>
            </div>

            {/* CH 2 VU + Fader */}
            <div className="flex items-center gap-2">
              <div className="flex flex-col-reverse gap-0.5">
                {Array.from({ length: 8 }).map((_, s) => (
                  <div
                    key={s}
                    className="w-2 h-1 rounded-xs"
                    style={{
                      backgroundColor:
                        s < vuR ? (s >= 7 ? '#ef4444' : s >= 5 ? '#f59e0b' : '#22c55e') : 'rgba(255,255,255,0.1)',
                    }}
                  />
                ))}
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={volB}
                onChange={(e) => setVolB(parseInt(e.target.value))}
                className="w-16 -rotate-90 my-5 accent-slate-200 cursor-pointer"
                title="Deck B Channel Volume"
              />
            </div>
          </div>

          {/* Dual Waveform Bar */}
          <div className="mt-2 rounded-xl overflow-hidden border border-white/10">
            <canvas ref={waveCanvasRef} width={960} height={44} className="w-full h-11 block" />
          </div>
        </div>

        {/* Interactive Spotlight Tour Card */}
        {tourStep !== null && (
          <div className="mx-5 mt-3 p-3.5 rounded-2xl bg-[#111522]/95 border border-sky-400/50 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-sky-300 flex items-center gap-2">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>{TOUR_STEPS[tourStep].title}</span>
                <span className="text-[10px] font-mono text-white/40">
                  ({tourStep + 1}/{TOUR_STEPS.length})
                </span>
              </div>
              <p className="text-xs text-white/80">{TOUR_STEPS[tourStep].body}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  localStorage.setItem('aurasync_v9_dj_tour_seen', 'true');
                  setTourStep(null);
                }}
                className="px-3 py-1 rounded-full text-xs text-white/60 hover:text-white"
              >
                Skip
              </button>
              {tourStep > 0 && (
                <button
                  onClick={() => setTourStep((s) => (s !== null ? s - 1 : 0))}
                  className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white"
                >
                  Back
                </button>
              )}
              {tourStep < TOUR_STEPS.length - 1 ? (
                <button
                  onClick={() => setTourStep((s) => (s !== null ? s + 1 : 0))}
                  className="px-4 py-1 rounded-full bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-white"
                >
                  Next →
                </button>
              ) : (
                <button
                  onClick={() => {
                    localStorage.setItem('aurasync_v9_dj_tour_seen', 'true');
                    setTourStep(null);
                  }}
                  className="px-4 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-white"
                >
                  Finish
                </button>
              )}
            </div>
          </div>
        )}

        {/* BRAND BADGE & BASS/TREBLE/VJAY/SPLIT-CUE STRIP */}
        <div className={`px-6 pt-3 flex flex-wrap items-center justify-between gap-3 ${getSpotlight(3)}`}>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowToneStrip((s) => !s)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 transition-colors ${
                showToneStrip
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : 'bg-white/[0.05] border-white/15 text-white/75 hover:text-white'
              }`}
              title="Polish your mix with Bass & Treble controls"
            >
              <Sliders className="w-3 h-3" /> Bass &amp; Treble
            </button>
            <button
              onClick={() => setSplitCue((s) => !s)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 transition-colors ${
                splitCue
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-white/[0.05] border-white/15 text-white/75 hover:text-white'
              }`}
              title="Headphone / Speaker Split Cue"
            >
              <Headphones className="w-3 h-3" /> {splitCue ? 'Split Cue: ON' : 'Split Cue'}
            </button>
          </div>

          <div className="text-[11px] font-mono tracking-[0.3em] uppercase text-white/35 flex items-center gap-2">
            <Radio className="w-3 h-3 text-emerald-400" />
            <span>iDJ LIVE • ALGORIDDIM ENGINE</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onClose();
                onToggleVideoMode();
              }}
              className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/[0.05] border border-white/15 text-white/80 hover:bg-white/15 flex items-center gap-1.5"
              title="vjay VideoMix: Mix music videos in Theater Mode"
            >
              <Video className="w-3 h-3 text-pink-400" /> vjay VideoMix
            </button>
            <button
              onClick={onToggleAiDj}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 transition-all ${
                aiDjActive
                  ? 'bg-pink-500/30 border-pink-400 text-white animate-pulse'
                  : 'bg-white/[0.05] border-white/15 text-white/80 hover:bg-white/15'
              }`}
            >
              <Sparkles className="w-3 h-3 text-pink-300" /> {aiDjActive ? 'AI Mixing...' : 'AI DJ Mix'}
            </button>
            {transitionPlan && (
              <button
                onClick={() => setShowAutoMixDebug((d) => !d)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-mono border transition-colors ${
                  showAutoMixDebug
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-white/[0.05] border-white/15 text-white/70 hover:text-white'
                }`}
                title="AutoMix DSP Inspector & Settings"
              >
                DSP {Math.round(transitionPlan.scoreBreakdown.totalScore * 100)}%
              </button>
            )}
          </div>
        </div>

        {/* AutoMix DSP Settings & Compatibility Debug Drawer */}
        {showAutoMixDebug && currentFeatures && transitionPlan && automixSettings && onUpdateAutomixSettings && (
          <div className="mx-6 mt-2 p-3.5 rounded-2xl bg-[#10131a]/90 border border-emerald-400/30 text-[11px] space-y-2.5 animate-fadeIn">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="font-mono text-emerald-300 font-bold">
                AUTOMIX DSP: {transitionPlan.mode.toUpperCase()} • {Math.round(transitionPlan.durationMs / 1000)}s • Match {Math.round(transitionPlan.scoreBreakdown.totalScore * 100)}%
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['short', 'medium', 'long'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => onUpdateAutomixSettings({ durationPreset: p })}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase ${
                      automixSettings.durationPreset === p ? 'bg-emerald-500 text-white' : 'bg-white/10 text-white/60'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => onUpdateAutomixSettings({ bassHandoff: !automixSettings.bassHandoff })}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                    automixSettings.bassHandoff ? 'bg-sky-500/30 text-sky-200 border border-sky-400/40' : 'bg-white/10 text-white/60'
                  }`}
                >
                  Bass Handoff: {automixSettings.bassHandoff ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-white/80 font-mono text-[10px]">
              <div>Out: {currentFeatures.bpm} BPM • {currentFeatures.musicalKey} ({currentFeatures.camelotCode})</div>
              <div>Tempo Δ: {transitionPlan.tempoAdjustmentPct}% (Cap ±{automixSettings.maxTempoAdjustPct}%)</div>
              <div>Outro: {(transitionPlan.outroStartMs / 1000).toFixed(1)}s → Intro: {(transitionPlan.introEntryMs / 1000).toFixed(1)}s</div>
              <div>Energy: {Math.round(currentFeatures.avgEnergy * 100)}% • Conf: {Math.round(currentFeatures.bpmConfidence * 100)}%</div>
            </div>
            {transitionPlan.fallbackReason && (
              <div className="text-[10px] text-amber-300/90 font-mono">
                Fallback: {transitionPlan.fallbackReason}
              </div>
            )}
          </div>
        )}

        {/* Collapsible Bass & Treble Polish Controls */}
        {showToneStrip && (
          <div className="mx-6 mt-2 p-3 rounded-2xl bg-black/35 border border-white/10 flex flex-wrap items-center justify-center gap-6 animate-fadeIn">
            <div className="flex items-center gap-2 text-xs text-white/80">
              <span className="font-mono text-[10px] text-sky-300">BASS {bassDb > 0 ? `+${bassDb}` : bassDb}dB</span>
              <input
                type="range"
                min="-12"
                max="12"
                value={bassDb}
                onChange={(e) => {
                  const v = parseInt(e.target.value);
                  setBassDb(v);
                  audioEngine.setEqBand(0, v);
                  audioEngine.setEqBand(1, v * 0.8);
                }}
                className="w-28 accent-sky-400 cursor-pointer"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-white/80">
              <span className="font-mono text-[10px] text-pink-300">TREBLE {trebleDb > 0 ? `+${trebleDb}` : trebleDb}dB</span>
              <input
                type="range"
                min="-12"
                max="12"
                value={trebleDb}
                onChange={(e) => {
                  const v = parseInt(e.target.value);
                  setTrebleDb(v);
                  audioEngine.setEqBand(6, v * 0.8);
                  audioEngine.setEqBand(7, v);
                }}
                className="w-28 accent-pink-400 cursor-pointer"
              />
            </div>
            <button
              onClick={() => {
                setBassDb(0);
                setTrebleDb(0);
                audioEngine.setEqBand(0, 0);
                audioEngine.setEqBand(1, 0);
                audioEngine.setEqBand(6, 0);
                audioEngine.setEqBand(7, 0);
              }}
              className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] text-white flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Flat
            </button>
          </div>
        )}

        {/* DUAL TURNTABLES (DECK A & DECK B) */}
        <div className={`px-4 sm:px-8 py-4 grid grid-cols-1 lg:grid-cols-2 gap-6 items-center ${getSpotlight(1)}`}>
          {renderTurntable('A', deckARot, track.coverUrl, track.isPlaying, pitchA, setPitchA, syncA, () => setSyncA((s) => !s), audioFrame.bpm)}
          {renderTurntable('B', deckBRot, nextTrack.coverUrl, autoFadeProgress > 0, pitchB, setPitchB, syncB, () => setSyncB((s) => !s), audioFrame.bpm)}
        </div>

        {/* BOTTOM TRANSPORT & BRUSHED CROSSFADER */}
        <div className={`px-6 py-4 bg-gradient-to-b from-[#1f2128] to-[#14161b] border-t border-white/10 flex flex-wrap items-center justify-between gap-4 ${getSpotlight(2)}`}>
          {/* Deck A Transport + Cue Point */}
          <div className="flex items-center gap-3">
            <button
              onClick={onPlayPause}
              className={`w-12 h-12 rounded-full border-2 flex items-center justify-center shadow-lg transition-transform active:scale-95 ${
                track.isPlaying
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.45)]'
                  : 'bg-[#2a2d36] border-white/25 text-white hover:border-emerald-400'
              }`}
              title={track.isPlaying ? 'Pause Deck A' : 'Play Deck A'}
            >
              <span className="text-xs font-bold">{track.isPlaying ? '❚❚' : '▶'}</span>
            </button>
            <div className="flex items-center bg-[#15171c] border border-white/15 rounded-xl p-1 gap-1">
              <button
                onClick={() => setCuePointA(track.positionMs)}
                className="px-2.5 py-1.5 rounded-lg bg-[#252831] hover:bg-white/15 text-[11px] font-semibold text-white/90"
                title="Set Cue Point at current position"
              >
                Set •
              </button>
              <button
                onClick={() => onSeekToTime(cuePointA ?? 0)}
                className="px-2.5 py-1.5 rounded-lg bg-[#252831] hover:bg-white/15 text-[11px] font-semibold text-amber-300"
                title="Jump to Cue Point"
              >
                ↶
              </button>
            </div>
          </div>

          {/* Center AUTOMIX + Silver Crossfader */}
          <div className="flex-1 max-w-md mx-auto flex flex-col items-center gap-2">
            <button
              onClick={onToggleAutoFade}
              className={`px-4 py-1 rounded-full text-[10px] font-bold tracking-widest border transition-all ${
                autoFadeEnabled
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                  : 'bg-[#252831] border-white/15 text-white/70 hover:text-white'
              }`}
            >
              ▶ AUTOMIX {autoFadeEnabled ? 'ON' : 'OFF'}
            </button>
            <div className="w-full flex items-center gap-3">
              <span className="text-[10px] font-mono text-white/50">A {100 - crossfader}%</span>
              <input
                type="range"
                min="0"
                max="100"
                value={crossfader}
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  setCrossfader(val);
                  onCrossfadeChange(val / 100);
                  if (val >= 94) {
                    onFadeToNext();
                  }
                }}
                className="flex-1 h-2 accent-slate-200 bg-black/60 rounded-lg cursor-pointer"
                title="Crossfader: Mix smoothly between Deck A and Deck B"
              />
              <span className="text-[10px] font-mono text-sky-300">{crossfader}% B</span>
            </div>
          </div>

          {/* Deck B Cue Point + Fade In / Play */}
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-[#15171c] border border-white/15 rounded-xl p-1 gap-1">
              <button
                onClick={() => setCuePointB(0)}
                className="px-2.5 py-1.5 rounded-lg bg-[#252831] hover:bg-white/15 text-[11px] font-semibold text-white/90"
                title="Set Deck B Cue Point"
              >
                Set •
              </button>
              <button
                onClick={() => setDeckBRot(cuePointB)}
                className="px-2.5 py-1.5 rounded-lg bg-[#252831] hover:bg-white/15 text-[11px] font-semibold text-amber-300"
                title="Cue Deck B"
              >
                ↶
              </button>
            </div>
            <button
              onClick={onFadeToNext}
              className="w-12 h-12 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.45)] transition-transform active:scale-95"
              title="Fade In & Play Deck B"
            >
              <span className="text-xs font-bold">▶</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
