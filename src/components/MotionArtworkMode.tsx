import React, { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Sun,
  Minimize2,
} from 'lucide-react';
import { AudioFrame, LightingConfig, TrackInfo } from '../types';
import { AmbientLightingOverlay } from './AmbientLightingOverlay';

interface MotionArtworkModeProps {
  track: TrackInfo;
  lightingConfig: LightingConfig;
  audioFrame: AudioFrame;
  volume: number;
  keepAwake: boolean;
  onVolumeChange: (val: number) => void;
  onToggleKeepAwake: () => void;
  onCommand: (cmd: string, data?: any) => void;
  onSeekDelta: (deltaMs: number) => void;
  onClose: () => void;
}

export const MotionArtworkMode: React.FC<MotionArtworkModeProps> = ({
  track,
  lightingConfig,
  audioFrame,
  volume,
  keepAwake,
  onVolumeChange,
  onToggleKeepAwake,
  onCommand,
  onSeekDelta,
  onClose,
}) => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: false,
  });

  const beatScale = track.isPlaying
    ? 1.04 + (audioFrame.isBeat ? 0.025 : audioFrame.bassIntensity * 0.02)
    : 1.0;

  return (
    <div className="fixed inset-0 z-50 bg-black overflow-hidden select-none animate-fadeIn">
      {/* Full-bleed Motion Album Artwork */}
      {track.coverUrl && (
        <div
          className="absolute inset-0 transition-transform duration-300 ease-out"
          style={{ transform: `scale(${beatScale})` }}
        >
          <img
            src={track.coverUrl}
            alt={track.album}
            className="w-full h-full object-cover animate-[pulse_12s_ease-in-out_infinite]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/15 to-black/75" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-transparent to-transparent" />
        </div>
      )}

      {/* Screen-Edge Ambient Lighting */}
      <AmbientLightingOverlay config={lightingConfig} audioFrame={audioFrame} isPreview />

      {/* Lock-Screen Style Date & Clock at Top Center */}
      <div className="relative z-20 flex flex-col items-center pt-10 pointer-events-none">
        <div className="text-lg font-semibold text-white/80 tracking-wide drop-shadow">
          {dateStr}
        </div>
        <div className="text-7xl sm:text-8xl font-bold text-white/90 tracking-tight leading-none mt-1 drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
          {timeStr}
        </div>
      </div>

      {/* Left-Side Vertical Frosted Glass Control Dock (Lumn Lock-Screen Style) */}
      <div className="absolute left-7 top-1/2 -translate-y-1/2 z-30 flex items-center gap-3">
        {/* Playback Column: -15s, Prev, Play/Pause, Next, +15s */}
        <div className="flex flex-col items-center gap-2.5 p-2 rounded-full bg-black/35 backdrop-blur-2xl border border-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2),0_12px_40px_rgba(0,0,0,0.6)]">
          <button
            onClick={() => onSeekDelta(-15000)}
            className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95 relative"
            title="Back 15 seconds"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="absolute text-[8px] font-bold mt-0.5">15</span>
          </button>

          <button
            onClick={() => onCommand('PrevTrack')}
            className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95"
            title="Previous Track"
          >
            <SkipBack className="w-4 h-4 fill-white" />
          </button>

          <button
            onClick={() => onCommand('PlayPause')}
            className="w-12 h-12 rounded-full bg-white/20 hover:bg-white/30 border border-white/30 flex items-center justify-center text-white shadow-lg transition-all hover:scale-105 active:scale-95"
            title={track.isPlaying ? 'Pause' : 'Play'}
          >
            {track.isPlaying ? (
              <Pause className="w-5 h-5 fill-white" />
            ) : (
              <Play className="w-5 h-5 fill-white ml-0.5" />
            )}
          </button>

          <button
            onClick={() => onCommand('NextTrack')}
            className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95"
            title="Next Track"
          >
            <SkipForward className="w-4 h-4 fill-white" />
          </button>

          <button
            onClick={() => onSeekDelta(15000)}
            className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95 relative"
            title="Forward 15 seconds"
          >
            <RotateCw className="w-4 h-4" />
            <span className="absolute text-[8px] font-bold mt-0.5">15</span>
          </button>
        </div>

        {/* Utility Column: Vertical Volume Slider, Keep-Awake, Minimize */}
        <div className="flex flex-col items-center gap-3 p-2.5 rounded-full bg-black/35 backdrop-blur-2xl border border-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2),0_12px_40px_rgba(0,0,0,0.6)]">
          {/* Vertical Volume Pill */}
          <div className="flex flex-col items-center gap-2 py-1">
            <div className="h-28 w-7 flex items-center justify-center">
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                onChange={(e) => onVolumeChange(parseInt(e.target.value))}
                className="w-24 -rotate-90 accent-white cursor-pointer"
                title={`Volume: ${volume}%`}
              />
            </div>
            <button
              onClick={() => onVolumeChange(volume === 0 ? 85 : 0)}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-all"
              title={volume === 0 ? 'Unmute' : 'Mute'}
            >
              {volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          <button
            onClick={onToggleKeepAwake}
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all hover:scale-105 active:scale-95 ${
              keepAwake
                ? 'bg-white text-black border-white shadow-[0_0_20px_rgba(255,255,255,0.45)]'
                : 'bg-white/[0.08] text-white/80 border-white/15 hover:bg-white/20'
            }`}
            title={keepAwake ? 'Keep Screen Awake: ON' : 'Keep Screen Awake: OFF'}
          >
            <Sun className="w-4 h-4" />
          </button>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/20 border border-white/15 flex items-center justify-center text-white transition-all hover:scale-105 active:scale-95"
            title="Exit Motion Artwork"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Song Title & Artist */}
      <div className="absolute bottom-8 inset-x-0 z-20 flex flex-col items-center text-center px-6 pointer-events-none">
        <h2 className="text-2xl font-bold text-white tracking-tight drop-shadow-lg">{track.title}</h2>
        <p className="text-sm font-medium text-white/75 mt-0.5 drop-shadow">{track.artist}</p>
      </div>
    </div>
  );
};
