import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleCodestyle: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full font-mono text-slate-500">
        // awaiting vocal stream...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  const lineNum = Math.floor(currentLine.startTimeMs / 1000) + 1;

  return (
    <div className="flex items-center justify-center h-full w-full px-8 font-mono select-none">
      <div className="w-full max-w-3xl bg-slate-950/80 backdrop-blur-md border border-slate-800/80 rounded-xl p-6 shadow-2xl">
        <div className="flex items-center gap-2 pb-4 mb-4 border-b border-slate-800/60 text-xs text-slate-500">
          <div className="flex gap-1.5">
            <span className="w-3 h-3 rounded-full bg-rose-500/80 inline-block" />
            <span className="w-3 h-3 rounded-full bg-amber-500/80 inline-block" />
            <span className="w-3 h-3 rounded-full bg-emerald-500/80 inline-block" />
          </div>
          <span className="ml-2 font-mono text-slate-400">aurasync://lyrics.ts</span>
          <span className="ml-auto text-emerald-400 font-bold">● LIVE_SYNC</span>
        </div>

        <div className="flex items-start gap-4">
          <div className="text-slate-600 select-none text-right font-mono" style={{ fontSize: `${config.fontSize * 0.8}px` }}>
            <div>{lineNum}</div>
          </div>

          <div className="flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="text-purple-400 font-semibold" style={{ fontSize: `${config.fontSize * 0.85}px` }}>
              const
            </span>
            <span className="text-sky-300 font-medium" style={{ fontSize: `${config.fontSize * 0.85}px` }}>
              currentVocal
            </span>
            <span className="text-slate-400" style={{ fontSize: `${config.fontSize * 0.85}px` }}>
              =
            </span>
            <span className="text-amber-300" style={{ fontSize: `${config.fontSize * 0.85}px` }}>
              `
            </span>

            {words.map((w, idx) => {
              const isPassed = currentTimeMs >= w.endTimeMs;
              const isActive = currentTimeMs >= w.startTimeMs && currentTimeMs < w.endTimeMs;

              return (
                <span
                  key={idx}
                  className="transition-all duration-150 inline-block"
                  style={{
                    fontSize: `${config.fontSize * (isActive ? 1.15 : 0.95)}px`,
                    fontWeight: isActive ? 700 : 400,
                    color: isActive
                      ? config.highlightColor
                      : isPassed
                      ? '#38bdf8'
                      : '#64748b',
                    backgroundColor: isActive ? 'rgba(234, 179, 8, 0.15)' : 'transparent',
                    padding: isActive ? '2px 6px' : '0px',
                    borderRadius: '4px',
                    textShadow: isActive ? `0 0 16px ${config.highlightColor}` : 'none',
                  }}
                >
                  {w.word}
                </span>
              );
            })}

            <span className="text-amber-300" style={{ fontSize: `${config.fontSize * 0.85}px` }}>
              `;
            </span>
            <span className="inline-block w-2.5 h-5 bg-amber-400 animate-pulse ml-1" />
          </div>
        </div>
      </div>
    </div>
  );
};
