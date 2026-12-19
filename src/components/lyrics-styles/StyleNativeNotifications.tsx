import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleNativeNotifications: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 italic">
        No notifications...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  return (
    <div className="flex items-center justify-center h-full w-full px-6 select-none font-sans">
      <div className="w-full max-w-xl bg-slate-900/90 backdrop-blur-2xl border border-slate-700/60 rounded-3xl p-5 shadow-2xl transition-all duration-300">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-rose-500 flex items-center justify-center text-white text-xs font-bold shadow-md">
              🎵
            </div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">NOW SINGING</span>
          </div>
          <span className="text-xs text-slate-400">now</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {words.map((w, idx) => {
            const isPassed = currentTimeMs >= w.endTimeMs;
            const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;

            return (
              <span
                key={idx}
                className="transition-all duration-150 inline-block"
                style={{
                  fontSize: `${config.fontSize * (isActive ? 1.15 : 1)}px`,
                  fontWeight: isActive ? 700 : config.fontWeight,
                  fontFamily: config.fontFamily,
                  color: isActive
                    ? config.highlightColor
                    : isPassed
                    ? config.textColor
                    : config.secondaryColor,
                  backgroundColor: isActive ? 'rgba(244, 63, 94, 0.2)' : 'transparent',
                  padding: isActive ? '1px 6px' : '0px',
                  borderRadius: '4px',
                  textShadow: isActive ? `0 0 16px ${config.highlightColor}` : 'none',
                }}
              >
                {w.word}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
