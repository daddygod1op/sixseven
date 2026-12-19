import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleWeb: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 italic">
        Waiting for vocals...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  const total = words.length;
  const radius = 160;

  return (
    <div className="relative flex items-center justify-center h-full w-full select-none overflow-hidden">
      {/* Radial Web SVG Lines */}
      <svg className="absolute w-96 h-96 pointer-events-none opacity-40" viewBox="-200 -200 400 400">
        <circle cx="0" cy="0" r="60" fill="none" stroke={config.secondaryColor} strokeWidth="1" strokeDasharray="3 3" />
        <circle cx="0" cy="0" r="110" fill="none" stroke={config.secondaryColor} strokeWidth="1" strokeDasharray="4 4" />
        <circle cx="0" cy="0" r="160" fill="none" stroke={config.secondaryColor} strokeWidth="1" />

        {words.map((_, i) => {
          const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          return <line key={i} x1="0" y1="0" x2={x} y2={y} stroke={config.secondaryColor} strokeWidth="1.2" />;
        })}
      </svg>

      {/* Central Pulsing Hub */}
      <div
        className="absolute w-12 h-12 rounded-full border border-slate-700/60 flex items-center justify-center transition-all duration-300"
        style={{
          boxShadow: `0 0 30px ${config.highlightColor}44`,
          backgroundColor: '#090a0f',
        }}
      >
        <span className="w-3 h-3 rounded-full animate-ping" style={{ backgroundColor: config.highlightColor }} />
      </div>

      {/* Radial Word Nodes */}
      {words.map((w, idx) => {
        const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;

        const isPassed = currentTimeMs >= w.endTimeMs;
        const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;

        return (
          <div
            key={idx}
            className="absolute transition-all duration-300 transform -translate-x-1/2 -translate-y-1/2 text-center"
            style={{
              left: `calc(50% + ${x}px)`,
              top: `calc(50% + ${y}px)`,
              fontSize: `${config.fontSize * (isActive ? 1.25 : 0.95)}px`,
              fontWeight: isActive ? 800 : config.fontWeight,
              fontFamily: config.fontFamily,
              color: isActive
                ? config.highlightColor
                : isPassed
                ? config.textColor
                : config.secondaryColor,
              opacity: isActive ? 1 : isPassed ? 0.8 : 0.35,
              textShadow: isActive ? `0 0 25px ${config.highlightColor}` : 'none',
              transform: `translate(-50%, -50%) scale(${isActive ? 1.25 : 1})`,
            }}
          >
            <div
              className="w-2 h-2 rounded-full mx-auto mb-1 transition-all duration-300"
              style={{
                backgroundColor: isActive ? config.highlightColor : isPassed ? config.secondaryColor : '#334155',
                boxShadow: isActive ? `0 0 12px ${config.highlightColor}` : 'none',
              }}
            />
            {w.word}
          </div>
        );
      })}
    </div>
  );
};
