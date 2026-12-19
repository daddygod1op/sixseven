import React, { useEffect, useRef, useState } from 'react';
import { AudioFrame } from '../types';

interface AudioVisualizerProps {
  frame?: AudioFrame;
  accentColor?: string;
  isPlaying?: boolean;
}

export const AudioVisualizerSuite: React.FC<AudioVisualizerProps> = ({
  frame,
  accentColor = '#6366f1',
  isPlaying = true,
}) => {
  const [mode, setMode] = useState<'spectrum' | 'waveform' | 'equalizer' | 'pulse'>('spectrum');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // Interpolated smoothed bars
  const smoothBarsRef = useRef<number[]>(new Array(64).fill(0.1));
  const phaseRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      phaseRef.current += 0.03;

      const rawSpectrum = frame?.spectrum || [];
      const smoothBars = smoothBarsRef.current;

      // Update smoothed bars with organic physics
      for (let i = 0; i < 64; i++) {
        let target = rawSpectrum[i] ?? 0;
        
        // If not playing or target is tiny, add an elegant resting harmonic wave
        if (!isPlaying || target < 0.05) {
          const wave = (Math.sin(phaseRef.current * 2 + i * 0.18) + 1) * 0.5;
          const bassBoost = i < 12 ? Math.sin(phaseRef.current * 4) * 0.12 : 0;
          target = Math.max(0.04, wave * 0.18 + bassBoost);
        }

        // Smooth interpolation
        if (target > smoothBars[i]) {
          smoothBars[i] += (target - smoothBars[i]) * 0.35; // fast attack
        } else {
          smoothBars[i] += (target - smoothBars[i]) * 0.12; // smooth decay
        }
      }

      const w = canvas.width;
      const h = canvas.height;

      if (mode === 'spectrum') {
        const barCount = 48;
        const totalGap = (barCount - 1) * 3;
        const barWidth = Math.max(3, (w - totalGap) / barCount);

        for (let i = 0; i < barCount; i++) {
          const val = Math.min(1.0, smoothBars[i] || 0.05);
          const barHeight = Math.max(4, val * (h - 18));
          const x = i * (barWidth + 3);
          const y = h - 10 - barHeight;

          // Gradient bar
          const grad = ctx.createLinearGradient(0, y, 0, h - 10);
          grad.addColorStop(0, accentColor);
          grad.addColorStop(0.6, '#a855f7');
          grad.addColorStop(1, '#ec4899');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, [3, 3, 0, 0]);
          ctx.fill();

          // Subtle floor reflection
          const refGrad = ctx.createLinearGradient(0, h - 10, 0, h);
          refGrad.addColorStop(0, 'rgba(168, 85, 247, 0.25)');
          refGrad.addColorStop(1, 'transparent');
          ctx.fillStyle = refGrad;
          ctx.fillRect(x, h - 10, barWidth, Math.min(8, barHeight * 0.25));
        }
      } else if (mode === 'waveform') {
        ctx.beginPath();
        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, accentColor);
        grad.addColorStop(0.5, '#ec4899');
        grad.addColorStop(1, '#06b6d4');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = 12;

        const slice = w / 48;
        for (let i = 0; i < 48; i++) {
          const val = (smoothBars[i] - 0.2) * 1.5;
          const y = h / 2 + val * (h / 2.5);
          const x = i * slice;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (mode === 'equalizer') {
        const bands = 16;
        const bandWidth = (w - (bands - 1) * 8) / bands;
        const segments = 10;
        const segHeight = (h - 20) / segments;

        for (let b = 0; b < bands; b++) {
          const slice = smoothBars.slice(b * 3, (b + 1) * 3);
          const avg = slice.reduce((acc, v) => acc + v, 0) / (slice.length || 1);
          const activeSegments = Math.round(avg * segments);
          const x = b * (bandWidth + 8);

          for (let s = 0; s < segments; s++) {
            const y = h - 12 - (s + 1) * segHeight;
            const isLit = s <= activeSegments;

            ctx.fillStyle = isLit
              ? s > 7
                ? '#f43f5e'
                : s > 4
                ? '#f59e0b'
                : accentColor
              : 'rgba(255, 255, 255, 0.05)';

            ctx.beginPath();
            ctx.roundRect(x, y, bandWidth, segHeight - 2, 2);
            ctx.fill();
          }
        }
      } else if (mode === 'pulse') {
        const cx = w / 2;
        const cy = h / 2;
        const energy = frame?.bassIntensity || 0.4;
        const baseR = 25 + energy * 25;

        for (let ring = 1; ring <= 3; ring++) {
          const r = baseR * ring * 0.55;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = ring === 1 ? accentColor : `rgba(236, 72, 153, ${0.4 / ring})`;
          ctx.lineWidth = 2.5;
          ctx.shadowColor = accentColor;
          ctx.shadowBlur = ring === 1 ? 15 : 5;
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [mode, frame, accentColor, isPlaying]);

  return (
    <div className="bg-[#0b0d13]/70 backdrop-blur-2xl border border-white/[0.08] rounded-3xl p-5 shadow-2xl space-y-4">
      {/* Visualizer Top Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 p-1 bg-white/[0.04] border border-white/[0.06] rounded-xl">
          {(['spectrum', 'waveform', 'equalizer', 'pulse'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold tracking-wide capitalize transition-all ${
                mode === m
                  ? 'bg-white/10 text-white shadow-sm shadow-white/5 border border-white/15'
                  : 'text-white/40 hover:text-white/80'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Live Audio Metrics */}
        <div className="flex items-center gap-3 text-xs font-mono">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] text-white/60">
            <span className={`w-1.5 h-1.5 rounded-full ${frame?.isBeat ? 'bg-rose-400 animate-ping' : 'bg-emerald-400'}`} />
            <span>{frame?.bpm || 124} BPM</span>
          </div>
          <div className="px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] text-white/50 text-[11px]">
            60 FPS DSP
          </div>
        </div>
      </div>

      {/* Canvas */}
      <div className="relative w-full h-32 rounded-2xl overflow-hidden bg-black/40 border border-white/[0.04] flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={600}
          height={128}
          className="w-full h-full block"
        />
      </div>
    </div>
  );
};
