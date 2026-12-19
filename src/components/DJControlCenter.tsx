import React, { useEffect, useRef, useState } from 'react';
import { Disc3, Radio, Zap, X, RotateCcw, HelpCircle, Sparkles } from 'lucide-react';
import { AudioFrame, TrackInfo } from '../types';
import { SearchResultTrack } from '../services/playerConnect';
import { audioEngine } from '../services/audioEngine';
import { AutoMixSettings, TrackAudioFeatures, TransitionPlan } from '../services/automixEngine';

interface DJControlCenterProps {
  isOpen: boolean;
  onClose: () => void;
  track: TrackInfo;
  nextTrack?: SearchResultTrack | null;
  audioFrame: AudioFrame;
  accentColor: string;
  autoFadeEnabled: boolean;
  autoFadeSeconds: number;
  autoFadeProgress: number; // 0..1 while actively crossfading
  aiDjActive: boolean;
  onToggleAiDj: () => void;
  onToggleAutoFade: () => void;
  onChangeAutoFadeSeconds: (sec: number) => void;
  onCrossfadeChange: (ratio: number) => void; // 0..1 manual equal-power dual-deck mix
  onFadeToNext: () => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  currentFeatures?: TrackAudioFeatures;
  transitionPlan?: TransitionPlan;
  automixSettings?: AutoMixSettings;
  onUpdateAutomixSettings?: (patch: Partial<AutoMixSettings>) => void;
}

const EQ_BANDS = [
  { label: 'Sub', freq: '60Hz' },
  { label: 'Bass', freq: '170Hz' },
  { label: 'LowMid', freq: '350Hz' },
  { label: 'Mid', freq: '1kHz' },
  { label: 'HiMid', freq: '3kHz' },
  { label: 'Treble', freq: '6kHz' },
  { label: 'Pres', freq: '10kHz' },
  { label: 'Air', freq: '14kHz' },
];

const FX_LIST = ['Reverb', 'Echo', 'Delay', 'Chorus', 'Phaser', 'Flanger', 'Compressor', 'Limiter'] as const;

const RotaryKnob: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  accent?: string;
}> = ({ label, value, min = 0, max = 100, onChange, accent = '#38bdf8' }) => {
  const dragStartY = useRef<number | null>(null);
  const startVal = useRef(value);
  const pct = (value - min) / (max - min);
  const angle = -135 + pct * 270;

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragStartY.current = e.clientY;
          startVal.current = value;
        }}
        onPointerMove={(e) => {
          if (dragStartY.current === null) return;
          const delta = (dragStartY.current - e.clientY) * ((max - min) / 100);
          onChange(Math.round(Math.max(min, Math.min(max, startVal.current + delta))));
        }}
        onPointerUp={() => {
          dragStartY.current = null;
        }}
        className="w-11 h-11 rounded-full bg-gradient-to-b from-[#2b2e3b] via-[#15171e] to-[#0a0b0f] border border-white/25 shadow-[0_6px_16px_rgba(0,0,0,0.75),inset_0_1px_1px_rgba(255,255,255,0.3)] flex items-center justify-center cursor-ns-resize relative hover:border-white/40 transition-colors"
        title={`${label}: ${value}`}
      >
        <div
          className="w-full h-full rounded-full flex items-start justify-center p-1.5"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <span
            className="w-1 h-3 rounded-full"
            style={{ backgroundColor: accent, boxShadow: `0 0 10px ${accent}` }}
          />
        </div>
      </div>
      <span className="text-[9px] font-mono uppercase tracking-wider text-white/60">{label}</span>
    </div>
  );
};

export const DJControlCenter: React.FC<DJControlCenterProps> = ({
  isOpen,
  onClose,
  track,
  nextTrack,
  audioFrame,
  accentColor,
  autoFadeEnabled,
  autoFadeSeconds,
  autoFadeProgress,
  aiDjActive,
  onToggleAiDj,
  onToggleAutoFade,
  onChangeAutoFadeSeconds,
  onCrossfadeChange,
  onFadeToNext,
  onPlayPause,
  onNext,
  onPrev,
  currentFeatures,
  transitionPlan,
  automixSettings,
  onUpdateAutomixSettings,
}) => {
  const [deckARot, setDeckARot] = useState(0);
  const [deckBRot, setDeckBRot] = useState(120);
  const [deckAFader, setDeckAFader] = useState(85);
  const [deckBFader, setDeckBFader] = useState(78);
  const [crossfader, setCrossfader] = useState(0);
  const [gainA, setGainA] = useState(68);
  const [trimA, setTrimA] = useState(52);
  const [gainB, setGainB] = useState(64);
  const [trimB, setTrimB] = useState(50);
  const [cueA, setCueA] = useState(false);
  const [cueB, setCueB] = useState(false);
  const [eqGains, setEqGains] = useState<number[]>(new Array(8).fill(0));
  const [activeFx, setActiveFx] = useState<Record<string, boolean>>({ Compressor: true });
  const [showAutoMixDebug, setShowAutoMixDebug] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(() =>
    localStorage.getItem('aurasync_dj_help_seen') ? null : 0
  );
  const [waveTick, setWaveTick] = useState(0);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Smooth 60 FPS turntable rotation & waveform scrolling
  useEffect(() => {
    if (!isOpen) return;
    let rafId: number;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (track.isPlaying) {
        const degPerSec = (Math.max(80, audioFrame.bpm) / 60) * 115;
        setDeckARot((r) => (r + degPerSec * dt) % 360);
        setDeckBRot((r) => (r + degPerSec * 0.92 * dt) % 360);
        setWaveTick((t) => t + dt * 60);
      } else {
        setWaveTick((t) => t + dt * 8);
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, track.isPlaying, audioFrame.bpm]);

  // Real-time Pioneer-style scrolling dual waveform canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Beatgrid vertical lines
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    const gridSpacing = 36;
    const offset = (waveTick * 2.2) % gridSpacing;
    for (let x = w - offset; x > 0; x -= gridSpacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Center playhead
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    // Waveform bars
    const bars = 96;
    const barW = w / bars;
    const spec = audioFrame.spectrum || [];
    for (let i = 0; i < bars; i++) {
      const specIdx = Math.floor(((i + Math.floor(waveTick * 0.4)) % bars) * (spec.length / bars));
      const energy = spec[specIdx] ?? 0.25;
      const amp = track.isPlaying ? Math.max(0.12, energy) : 0.1 + Math.sin(waveTick * 0.05 + i * 0.2) * 0.06;
      const barH = amp * (h * 0.84);
      const x = i * barW;
      const y = (h - barH) / 2;

      const grad = ctx.createLinearGradient(x, y, x, y + barH);
      grad.addColorStop(0, accentColor);
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, '#ec4899');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 1, y, Math.max(1.5, barW - 2), barH);
    }
  }, [isOpen, waveTick, audioFrame, track.isPlaying, accentColor]);

  // Sync crossfader slider visually when Auto-Fade is actively transitioning, and reset cleanly when finished
  const prevFadeRef = useRef(0);
  useEffect(() => {
    if (autoFadeProgress > 0) {
      setCrossfader(Math.round(autoFadeProgress * 100));
    } else if (prevFadeRef.current > 0) {
      setCrossfader(0);
    }
    prevFadeRef.current = autoFadeProgress;
  }, [autoFadeProgress]);

  if (!isOpen) return null;

  const handleEqChange = (idx: number, val: number) => {
    setEqGains((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
    audioEngine.setEqBand(idx, val);
  };

  const toggleFx = (fx: string) => {
    setActiveFx((prev) => {
      const next = { ...prev, [fx]: !prev[fx] };
      audioEngine.setDspEffects(next);
      return next;
    });
  };

  const vuLevelL = Math.min(12, Math.round((audioFrame.bassIntensity * 0.65 + audioFrame.rmsLevel * 0.35) * 12));
  const vuLevelR = Math.min(12, Math.round((audioFrame.midIntensity * 0.55 + audioFrame.highIntensity * 0.45) * 12));

  const renderJogDeck = (
    name: string,
    deckTitle: string,
    deckArtist: string,
    deckCoverUrl: string | undefined,
    isDeckSpinning: boolean,
    rot: number,
    cue: boolean,
    onCue: () => void,
    onNudge: () => void,
    onMainBtn: () => void,
    mainBtnLabel: string,
    ringColor: string
  ) => (
    <div className="p-4 rounded-3xl bg-white/[0.04] border border-white/[0.12] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_16px_40px_rgba(0,0,0,0.5)] flex flex-col items-center gap-3.5">
      <div className="w-full flex items-center justify-between text-[11px] font-mono">
        <span className="font-bold text-white tracking-wider">{name}</span>
        <span className="px-2 py-0.5 rounded bg-black/50 border border-white/10 text-cyan-300">
          {audioFrame.bpm.toFixed(1)} BPM
        </span>
      </div>

      {/* Deck Track Info */}
      <div className="w-full text-center px-2">
        <div className="text-xs font-semibold text-white truncate">{deckTitle}</div>
        <div className="text-[10px] text-white/50 truncate">{deckArtist}</div>
      </div>

      {/* Pioneer CDJ-3000 Jog Wheel */}
      <div
        onClick={onNudge}
        className="relative w-40 h-40 rounded-full p-2 cursor-pointer active:scale-[0.98] transition-transform"
        style={{
          background: 'radial-gradient(circle, #181a22 55%, #2c3140 85%, #0e1015 100%)',
          boxShadow: isDeckSpinning
            ? `0 0 ${audioFrame.isBeat ? 36 : 18}px ${ringColor}66, 0 18px 40px rgba(0,0,0,0.85), inset 0 1px 2px rgba(255,255,255,0.25)`
            : '0 18px 40px rgba(0,0,0,0.85), inset 0 1px 2px rgba(255,255,255,0.2)',
        }}
      >
        {/* Glowing LED Platter Ring */}
        <div
          className="absolute inset-1 rounded-full border-2 transition-opacity duration-150 pointer-events-none"
          style={{
            borderColor: ringColor,
            opacity: isDeckSpinning ? (audioFrame.isBeat ? 1 : 0.6) : 0.25,
          }}
        />

        {/* Rotating Vinyl Platter */}
        <div
          className="w-full h-full rounded-full bg-gradient-to-br from-[#0e0f14] via-[#050608] to-[#13151d] border border-white/15 flex items-center justify-center relative"
          style={{ transform: `rotate(${rot}deg)` }}
        >
          <div className="absolute inset-3 rounded-full border border-white/[0.08]" />
          <div className="absolute inset-6 rounded-full border border-white/[0.06]" />
          <div className="absolute inset-9 rounded-full border border-white/[0.05]" />
          {/* Slipmat position marker */}
          <div
            className="absolute top-2.5 w-1.5 h-4 rounded-full"
            style={{ backgroundColor: ringColor, boxShadow: `0 0 10px ${ringColor}` }}
          />
          {deckCoverUrl ? (
            <img
              src={deckCoverUrl}
              alt={deckTitle}
              className="w-16 h-16 rounded-full object-cover border-2 border-white/30 shadow-lg"
            />
          ) : (
            <Disc3 className="w-14 h-14 text-white/40" />
          )}
          <div className="w-3 h-3 rounded-full bg-gradient-to-b from-white to-slate-400 absolute shadow" />
        </div>
      </div>

      {/* Illuminated Pioneer Transport Rings */}
      <div className="flex items-center gap-3 w-full justify-center">
        <button
          onClick={onCue}
          className={`w-11 h-11 rounded-full border-2 font-mono text-[10px] font-bold transition-all ${
            cue
              ? 'border-amber-400 bg-amber-500/25 text-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.5)]'
              : 'border-amber-500/40 bg-black/50 text-amber-300/70 hover:border-amber-400'
          }`}
        >
          CUE
        </button>
        <button
          onClick={onMainBtn}
          className={`px-3 h-11 rounded-full border-2 font-mono text-[10px] font-bold transition-all ${
            isDeckSpinning
              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.55)]'
              : 'border-emerald-500/40 bg-black/50 text-emerald-300/70 hover:border-emerald-400'
          }`}
        >
          {mainBtnLabel}
        </button>
      </div>
    </div>
  );

  const TOUR_STEPS = [
    {
      title: '1. Auto-Fade & Session Header',
      body: 'Turn Auto-Fade ON to automatically crossfade into the next song like Spotify or Apple Music. Pick 4s, 6s, 8s, or 12s for how long the smooth fade lasts before the track ends.',
    },
    {
      title: '2. Live Scrolling Beatgrid Waveform',
      body: 'Displays real-time 60 FPS frequency bars synced to your track BPM. The center red playhead marks the live beat so you can time your mixes visually.',
    },
    {
      title: '3. Deck 1 (Master) & CUE / PLAY',
      body: 'Shows your currently playing song spinning at its live BPM. Press CUE to toggle your cue point marker, PLAY/PAUSE for transport, or click the platter to skip back.',
    },
    {
      title: '4. Pro Mixer, Channel Faders & Crossfader (Fade Slider)',
      body: 'Drag Gain/Trim knobs up or down to adjust levels, use CH 1 / CH 2 faders for volume, and slide the Crossfader right toward Deck 2 to smoothly duck Deck 1—push past 92% (or click FADE TO DECK 2) to transition.',
    },
    {
      title: '5. Deck 2 (Up Next) & FADE IN',
      body: 'Previews the exact upcoming song on Deck 2. Press CUE to arm Deck 2, or press FADE IN to smoothly fade out Deck 1 over 1.3 seconds and start playing Deck 2.',
    },
    {
      title: '6. 8-Band Parametric EQ & DSP Effects Rack',
      body: 'Shape Sub Bass (60Hz) through Air (14kHz) from -12dB to +12dB, and toggle live audio effects (Reverb, Echo, Delay, Chorus, Compressor, Limiter). Use Reset anytime to flatten.',
    },
  ];

  const getSpotlightClass = (stepIndex: number) => {
    if (tourStep === null) return 'transition-all duration-300';
    if (tourStep === stepIndex) {
      return 'relative z-30 ring-2 ring-indigo-400/85 shadow-[0_0_45px_rgba(99,102,241,0.38)] rounded-3xl transition-all duration-300';
    }
    return 'opacity-25 blur-[6px] pointer-events-none scale-[0.99] transition-all duration-300';
  };

  const finishTour = () => {
    localStorage.setItem('aurasync_dj_help_seen', 'true');
    setTourStep(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-2xl flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-fadeIn select-none"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl rounded-[28px] bg-[#11131a]/80 backdrop-blur-3xl border border-white/[0.16] shadow-[0_32px_100px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.2)] p-6 space-y-5 max-h-[92vh] overflow-y-auto relative"
      >
        {/* Top Bar */}
        <div className={`flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.1] pb-4 p-2 ${getSpotlightClass(0)}`}>
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-mono flex items-center gap-1.5">
              <Radio className="w-3 h-3 animate-pulse" /> {track.isPlaying ? 'ON AIR • 60 FPS' : 'STANDBY'}
            </span>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                DJ Control Center — {track.title}
              </h2>
              <p className="text-[11px] text-white/50">{track.artist} • Pioneer / Denon DSP Engine</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* AI DJ Beat-Aligned Bass-Swap Automix */}
            <button
              onClick={onToggleAiDj}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                aiDjActive
                  ? 'bg-gradient-to-r from-indigo-500/35 to-pink-500/35 border-pink-400/60 text-white shadow-[0_0_20px_rgba(236,72,153,0.4)] animate-pulse'
                  : 'bg-white/[0.06] border-white/15 text-white/80 hover:bg-white/[0.14] hover:text-white'
              }`}
              title="AI DJ: Waits for the next beat, cuts clashing bass, and smoothly automixes Deck 1 into Deck 2"
            >
              <Sparkles className="w-3.5 h-3.5 text-pink-300" />
              <span>{aiDjActive ? 'AI DJ: Mixing' : 'AI DJ Mix'}</span>
            </button>

            {/* Spotify / Apple Music Auto-Fade (Auto-Mix) */}
            <div className="flex items-center gap-1 bg-white/[0.06] border border-white/15 rounded-full p-1">
              <button
                onClick={onToggleAutoFade}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  autoFadeEnabled
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 shadow-[0_0_14px_rgba(16,185,129,0.3)]'
                    : 'text-white/60 hover:text-white'
                }`}
                title="Automatically crossfade into Deck 2 before the current track ends"
              >
                {autoFadeEnabled ? 'Auto-Fade: ON' : 'Auto-Fade: OFF'}
              </button>
              {[4, 6, 8, 12].map((sec) => (
                <button
                  key={sec}
                  onClick={() => onChangeAutoFadeSeconds(sec)}
                  className={`px-2 py-1 rounded-full text-[10px] font-mono transition-colors ${
                    autoFadeSeconds === sec
                      ? 'bg-white/20 text-white'
                      : 'text-white/45 hover:text-white/80'
                  }`}
                  title={`Crossfade duration: ${sec} seconds`}
                >
                  {sec}s
                </button>
              ))}
            </div>

            {transitionPlan && (
              <button
                onClick={() => setShowAutoMixDebug((d) => !d)}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-mono border transition-colors ${
                  showAutoMixDebug
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-white/[0.06] border-white/15 text-white/75 hover:text-white'
                }`}
                title="AutoMix DSP Inspector & Settings"
              >
                DSP {Math.round(transitionPlan.scoreBreakdown.totalScore * 100)}%
              </button>
            )}
            <button
              onClick={() => setTourStep(0)}
              className="px-3 py-1.5 rounded-full bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-xs text-indigo-200 flex items-center gap-1.5 transition-colors"
              title="Start Interactive DJ Spotlight Tour"
            >
              <HelpCircle className="w-3.5 h-3.5" /> Help
            </button>
            <button
              onClick={() => {
                const zeros = new Array(8).fill(0);
                setEqGains(zeros);
                zeros.forEach((_, i) => audioEngine.setEqBand(i, 0));
                setActiveFx({ Compressor: true });
                audioEngine.setEffectWet(0);
              }}
              className="px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/15 text-xs text-white/80 flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-colors"
              title="Close DJ Studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Floating Interactive Spotlight Tour Card */}
        {tourStep !== null && (
          <div className="sticky top-2 z-40 p-4 rounded-2xl bg-[#161926]/95 border border-indigo-400/50 backdrop-blur-3xl shadow-[0_20px_60px_rgba(0,0,0,0.85)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
                <HelpCircle className="w-4 h-4" />
                <span>{TOUR_STEPS[tourStep].title}</span>
                <span className="text-[10px] font-mono text-white/45">
                  ({tourStep + 1} / {TOUR_STEPS.length})
                </span>
              </div>
              <p className="text-xs text-white/80 leading-relaxed">{TOUR_STEPS[tourStep].body}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={finishTour}
                className="px-3 py-1.5 rounded-full text-xs text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              >
                Skip
              </button>
              {tourStep > 0 && (
                <button
                  onClick={() => setTourStep((s) => (s !== null ? Math.max(0, s - 1) : 0))}
                  className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
                >
                  Back
                </button>
              )}
              {tourStep < TOUR_STEPS.length - 1 ? (
                <button
                  onClick={() => setTourStep((s) => (s !== null ? Math.min(TOUR_STEPS.length - 1, s + 1) : 0))}
                  className="px-4 py-1.5 rounded-full bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white shadow-lg shadow-indigo-500/30 transition-colors"
                >
                  Next →
                </button>
              ) : (
                <button
                  onClick={finishTour}
                  className="px-4 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-xs font-semibold text-white shadow-lg shadow-emerald-500/30 transition-colors"
                >
                  Finish Tour
                </button>
              )}
            </div>
          </div>
        )}

        {/* AutoMix DSP Settings & Compatibility Debug Drawer */}
        {showAutoMixDebug && currentFeatures && transitionPlan && automixSettings && onUpdateAutomixSettings && (
          <div className="p-4 rounded-2xl bg-[#10131a]/90 border border-emerald-400/35 text-xs space-y-2.5 animate-fadeIn">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="font-mono text-emerald-300 font-bold">
                AUTOMIX DSP: {transitionPlan.mode.toUpperCase()} • {Math.round(transitionPlan.durationMs / 1000)}s • Match {Math.round(transitionPlan.scoreBreakdown.totalScore * 100)}%
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['short', 'medium', 'long'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => onUpdateAutomixSettings({ durationPreset: p })}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase ${
                      automixSettings.durationPreset === p ? 'bg-emerald-500 text-white' : 'bg-white/10 text-white/60'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => onUpdateAutomixSettings({ bassHandoff: !automixSettings.bassHandoff })}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono ${
                    automixSettings.bassHandoff ? 'bg-sky-500/30 text-sky-200 border border-sky-400/40' : 'bg-white/10 text-white/60'
                  }`}
                >
                  Bass Handoff: {automixSettings.bassHandoff ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-white/80 font-mono text-[11px]">
              <div>Out: {currentFeatures.bpm} BPM • {currentFeatures.musicalKey} ({currentFeatures.camelotCode})</div>
              <div>Tempo Δ: {transitionPlan.tempoAdjustmentPct}% (Cap ±{automixSettings.maxTempoAdjustPct}%)</div>
              <div>Outro: {(transitionPlan.outroStartMs / 1000).toFixed(1)}s → Intro: {(transitionPlan.introEntryMs / 1000).toFixed(1)}s</div>
              <div>Energy: {Math.round(currentFeatures.avgEnergy * 100)}% • Conf: {Math.round(currentFeatures.bpmConfidence * 100)}%</div>
            </div>
            {transitionPlan.fallbackReason && (
              <div className="text-[11px] text-amber-300/90 font-mono">
                Fallback: {transitionPlan.fallbackReason}
              </div>
            )}
          </div>
        )}

        {/* Live Scrolling Beatgrid & Waveform Strip */}
        <div className={`rounded-2xl bg-black/50 border border-white/10 p-2 overflow-hidden ${getSpotlightClass(1)}`}>
          <canvas ref={waveCanvasRef} width={960} height={64} className="w-full h-16 block rounded-xl" />
        </div>

        {/* Main Console: Deck A | Pro Mixer & LED VU Meters | Deck B */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className={`lg:col-span-4 ${getSpotlightClass(2)}`}>
            {renderJogDeck(
              'DECK 1 • MASTER',
              track.title,
              track.artist,
              track.coverUrl,
              track.isPlaying,
              deckARot,
              cueA,
              () => setCueA((c) => !c),
              onPrev,
              onPlayPause,
              track.isPlaying ? 'PAUSE' : 'PLAY',
              accentColor
            )}
          </div>

          {/* Center Pro Mixer */}
          <div className={`lg:col-span-4 p-4 rounded-3xl bg-white/[0.04] border border-white/[0.12] backdrop-blur-2xl flex flex-col justify-between gap-4 ${getSpotlightClass(3)}`}>
            <div className="grid grid-cols-4 gap-2">
              <RotaryKnob label="Gain 1" value={gainA} onChange={setGainA} accent={accentColor} />
              <RotaryKnob label="Trim 1" value={trimA} onChange={setTrimA} accent={accentColor} />
              <RotaryKnob label="Gain 2" value={gainB} onChange={setGainB} accent="#ec4899" />
              <RotaryKnob label="Trim 2" value={trimB} onChange={setTrimB} accent="#ec4899" />
            </div>

            {/* Channel Faders + 12-Segment LED VU Meters */}
            <div className="flex items-center justify-around gap-3 py-1">
              <div className="flex flex-col items-center">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={deckAFader}
                  onChange={(e) => {
                    const v = parseInt(e.target.value);
                    setDeckAFader(v);
                    audioEngine.setVolume(v / 100);
                  }}
                  className="w-24 -rotate-90 my-9 accent-sky-400 cursor-pointer"
                />
                <span className="text-[9px] font-mono text-white/60">CH 1</span>
              </div>

              {/* Dual 12-Segment LED VU Meter */}
              <div className="flex items-end gap-2.5 px-3 py-2.5 rounded-2xl bg-black/55 border border-white/10">
                {[vuLevelL, vuLevelR].map((lvl, ch) => (
                  <div key={ch} className="flex flex-col items-center gap-1">
                    <div className="flex flex-col-reverse gap-1">
                      {Array.from({ length: 12 }).map((_, seg) => {
                        const lit = seg < lvl;
                        const color =
                          seg >= 10 ? '#ef4444' : seg >= 7 ? '#f59e0b' : '#22c55e';
                        return (
                          <div
                            key={seg}
                            className="w-3 h-1.5 rounded-sm transition-opacity duration-75"
                            style={{
                              backgroundColor: lit ? color : 'rgba(255,255,255,0.08)',
                              boxShadow: lit ? `0 0 6px ${color}` : 'none',
                            }}
                          />
                        );
                      })}
                    </div>
                    <span className="text-[8px] font-mono text-white/45">{ch === 0 ? 'L' : 'R'}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col items-center">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={deckBFader}
                  onChange={(e) => setDeckBFader(parseInt(e.target.value))}
                  className="w-24 -rotate-90 my-9 accent-pink-400 cursor-pointer"
                />
                <span className="text-[9px] font-mono text-white/60">CH 2</span>
              </div>
            </div>

            {/* Crossfader */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-[9px] font-mono text-white/55">
                <span>DECK 1 ({100 - crossfader}%)</span>
                <button
                  onClick={() => {
                    onFadeToNext();
                  }}
                  className="px-2 py-0.5 rounded-full bg-pink-500/20 hover:bg-pink-500/35 border border-pink-400/40 text-pink-200 font-semibold transition-colors"
                  title="Crossfade into Deck 2 upcoming song now"
                >
                  FADE TO DECK 2
                </button>
                <span>DECK 2 ({crossfader}%)</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={crossfader}
                onChange={(e) => {
                  const val = parseInt(e.target.value);
                  setCrossfader(val);
                  const ratio = Math.max(0, Math.min(1, val / 100));
                  onCrossfadeChange(ratio);
                  if (val >= 94) {
                    onFadeToNext();
                  }
                }}
                className="w-full h-1.5 accent-white bg-white/15 rounded-lg cursor-pointer"
              />
            </div>
          </div>

          <div className={`lg:col-span-4 ${getSpotlightClass(4)}`}>
            {renderJogDeck(
              'DECK 2 • UP NEXT',
              nextTrack?.title || 'Loading Next Track...',
              nextTrack?.artist || 'Auto-Mix Ready',
              nextTrack?.coverUrl || track.coverUrl,
              autoFadeProgress > 0 || cueB,
              deckBRot,
              cueB,
              () => setCueB((c) => !c),
              onNext,
              () => {
                onFadeToNext();
              },
              'FADE IN',
              '#ec4899'
            )}
          </div>
        </div>

        {/* 8-Band Parametric EQ & DSP Effects Rack */}
        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${getSpotlightClass(5)}`}>
          <div className="lg:col-span-8 p-4 rounded-3xl bg-white/[0.04] border border-white/[0.1] space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-widest text-white/50">
              8-Band Parametric Equalizer (-12dB to +12dB)
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 pt-1">
              {EQ_BANDS.map((b, idx) => (
                <div key={b.label} className="flex flex-col items-center gap-1">
                  <span className="text-[9px] font-mono text-sky-300">
                    {eqGains[idx] > 0 ? `+${eqGains[idx]}` : eqGains[idx]}dB
                  </span>
                  <input
                    type="range"
                    min="-12"
                    max="12"
                    value={eqGains[idx]}
                    onChange={(e) => handleEqChange(idx, parseInt(e.target.value))}
                    className="w-16 -rotate-90 my-6 accent-sky-400 cursor-pointer"
                  />
                  <span className="text-[9px] font-semibold text-white/85">{b.label}</span>
                  <span className="text-[8px] font-mono text-white/35">{b.freq}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 p-4 rounded-3xl bg-white/[0.04] border border-white/[0.1] space-y-2.5">
            <div className="text-[10px] font-mono uppercase tracking-widest text-white/50 flex items-center gap-1.5">
              <Zap className="w-3 h-3 text-amber-400" /> DSP Effects Rack
            </div>
            <div className="grid grid-cols-2 gap-2">
              {FX_LIST.map((fx) => {
                const on = Boolean(activeFx[fx]);
                return (
                  <button
                    key={fx}
                    onClick={() => toggleFx(fx)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all text-left flex items-center justify-between ${
                      on
                        ? 'bg-sky-500/20 border-sky-400/50 text-white shadow-[0_0_14px_rgba(56,189,248,0.28)]'
                        : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    <span>{fx}</span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        on ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-white/20'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
