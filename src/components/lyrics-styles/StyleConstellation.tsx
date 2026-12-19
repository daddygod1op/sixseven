import React, { useMemo } from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleConstellation: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 italic">
        Awaiting starry vocals...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  // Generate deterministic constellation star coordinates based on word count
  const starCoords = useMemo(() => {
    return words.map((_, i) => {
      const angle = (i / words.length) * Math.PI * 1.6 - 0.8;
      const r = 100 + (i % 2 === 0 ? 40 : -30);
      return {
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r * 0.7,
      };
    });
  }, [words.length]);

  return (
    <div className="relative flex items-center justify-center h-full w-full select-none overflow-hidden">
      {/* Background Stardust Particles */}
      <div className="absolute inset-0 pointer-events-none opacity-30">
        <div className="absolute top-1/4 left-1/3 w-1 h-1 bg-white rounded-full animate-ping" />
        <div className="absolute top-2/3 right-1/4 w-1.5 h-1.5 bg-blue-300 rounded-full animate-pulse" />
        <div className="absolute top-1/2 right-1/3 w-1 h-1 bg-amber-200 rounded-full" />
      </div>

      {/* Constellation Stellar Connectors */}
      <svg className="absolute w-[600px] h-[350px] pointer-events-none" viewBox="-300 -175 600 350">
        {starCoords.map((coord, i) => {
          if (i === 0) return null;
          const prev = starCoords[i - 1];
          const isPassed = currentTimeMs >= words[i].startTimeMs;

          return (
            <line
              key={i}
              x1={prev.x}
              y1={prev.y}
              x2={coord.x}
              y2={coord.y}
              stroke={isPassed ? config.highlightColor : config.secondaryColor}
              strokeWidth={isPassed ? 2 : 1}
              strokeDasharray={isPassed ? 'none' : '4 4'}
              opacity={isPassed ? 0.9 : 0.3}
              style={{
                filter: isPassed ? `drop-shadow(0 0 6px ${config.highlightColor})` : 'none',
                transition: 'all 0.4s ease-out',
              }}
            />
          );
        })}
      </svg>

      {/* Constellation Star Words */}
      {words.map((w, idx) => {
        const coord = starCoords[idx];
        const isPassed = currentTimeMs >= w.endTimeMs;
        const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;

        return (
          <div
            key={idx}
            className="absolute transition-all duration-300 transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
            style={{
              left: `calc(50% + ${coord.x}px)`,
              top: `calc(50% + ${coord.y}px)`,
              fontSize: `${config.fontSize * (isActive ? 1.25 : 0.95)}px`,
              fontWeight: isActive ? 800 : config.fontWeight,
              fontFamily: config.fontFamily,
              color: isActive
                ? config.highlightColor
                : isPassed
                ? config.textColor
                : config.secondaryColor,
              opacity: isActive ? 1 : isPassed ? 0.85 : 0.4,
              textShadow: isActive
                ? `0 0 25px ${config.highlightColor}, 0 0 10px #ffffff`
                : 'none',
              transform: `translate(-50%, -50%) scale(${isActive ? 1.3 : 1})`,
            }}
          >
            {/* Glowing Celestial Star Point */}
            <div
              className="w-3 h-3 rounded-full mb-1 transition-all duration-300"
              style={{
                backgroundColor: isActive ? '#ffffff' : isPassed ? config.highlightColor : '#475569',
                boxShadow: isActive
                  ? `0 0 18px 4px ${config.highlightColor}, 0 0 8px #ffffff`
                  : isPassed
                  ? `0 0 8px ${config.highlightColor}`
                  : 'none',
                transform: isActive ? 'scale(1.5)' : 'scale(1)',
              }}
            />
            <span>{w.word}</span>
          </div>
        );
      })}
    </div>
  );
};
