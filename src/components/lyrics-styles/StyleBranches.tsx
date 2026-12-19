import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleBranches: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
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

  const activeIndex = words.findIndex(
    (w) => currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs
  );
  const progressRatio =
    words.length > 1
      ? Math.min(
          1,
          Math.max(
            0,
            (currentTimeMs - currentLine.startTimeMs) /
              (currentLine.endTimeMs - currentLine.startTimeMs || 1)
          )
        )
      : 1;

  return (
    <div className="flex flex-col items-center justify-center h-full w-full px-8 select-none">
      <div className="relative w-full max-w-4xl py-12">
        {/* Glowing Circuit Path Line */}
        <div className="relative w-full h-1 bg-slate-800 rounded-full mb-8 overflow-hidden">
          <div
            className="h-full transition-all duration-300 ease-out"
            style={{
              width: `${progressRatio * 100}%`,
              background: `linear-gradient(90deg, ${config.secondaryColor}, ${config.highlightColor})`,
              boxShadow: `0 0 15px ${config.highlightColor}`,
            }}
          />
        </div>

        {/* Word Branch Nodes */}
        <div className="flex justify-between items-start w-full relative">
          {words.map((w, idx) => {
            const isPassed = currentTimeMs >= w.endTimeMs;
            const isActive = idx === activeIndex || (currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs);

            return (
              <div key={idx} className="flex flex-col items-center relative group">
                {/* Node Dot */}
                <div
                  className="w-4 h-4 rounded-full border-2 transition-all duration-300 -mt-10 mb-4"
                  style={{
                    backgroundColor: isActive
                      ? config.highlightColor
                      : isPassed
                      ? config.secondaryColor
                      : '#0f172a',
                    borderColor: isActive
                      ? '#ffffff'
                      : isPassed
                      ? config.highlightColor
                      : '#334155',
                    transform: isActive ? 'scale(1.6)' : isPassed ? 'scale(1.1)' : 'scale(0.85)',
                    boxShadow: isActive
                      ? `0 0 20px ${config.highlightColor}, 0 0 8px #ffffff`
                      : 'none',
                  }}
                />

                {/* Word Label */}
                <span
                  className="transition-all duration-300 text-center"
                  style={{
                    fontSize: `${config.fontSize * (isActive ? 1.2 : 0.9)}px`,
                    fontWeight: isActive ? 800 : isPassed ? 600 : 400,
                    fontFamily: config.fontFamily,
                    color: isActive
                      ? config.highlightColor
                      : isPassed
                      ? config.textColor
                      : config.secondaryColor,
                    opacity: isActive ? 1 : isPassed ? 0.8 : 0.3,
                    transform: isActive ? 'translateY(-4px)' : 'translateY(0)',
                    textShadow: isActive ? `0 0 25px ${config.highlightColor}` : 'none',
                  }}
                >
                  {w.word}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
