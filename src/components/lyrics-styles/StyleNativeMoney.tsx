import React from 'react';
import { LyricLine, LyricsConfig } from '../../types';

interface StyleProps {
  currentLine: LyricLine | null;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const StyleNativeMoney: React.FC<StyleProps> = ({ currentLine, currentTimeMs, config }) => {
  if (!currentLine) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 italic">
        Awaiting transaction ledger...
      </div>
    );
  }

  const words = currentLine.words || currentLine.text.split(' ').map((w, idx) => ({
    word: w,
    startTimeMs: currentLine.startTimeMs + idx * 400,
    endTimeMs: currentLine.startTimeMs + (idx + 1) * 400,
  }));

  const amount = (words.length * 12.5).toFixed(2);

  return (
    <div className="flex items-center justify-center h-full w-full px-6 select-none font-sans">
      <div className="w-full max-w-xl bg-slate-900/90 backdrop-blur-xl border border-slate-800/80 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold text-lg">
              $
            </div>
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Payment Completed</div>
              <div className="text-white font-bold text-base">Vocal Harmony Settlement</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-emerald-400 font-extrabold text-lg">+${amount}</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-medium">Instant ACH</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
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
                    ? '#10b981'
                    : isPassed
                    ? config.textColor
                    : config.secondaryColor,
                  backgroundColor: isActive ? 'rgba(16, 185, 129, 0.15)' : 'transparent',
                  padding: isActive ? '1px 6px' : '0px',
                  borderRadius: '4px',
                  textShadow: isActive ? '0 0 16px rgba(16, 185, 129, 0.6)' : 'none',
                }}
              >
                {w.word}
              </span>
            );
          })}
        </div>

        <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-800/60 text-xs text-slate-500">
          <span>TXID: #AURASYNC-{Math.floor(currentLine.startTimeMs)}</span>
          <span className="text-emerald-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" /> Verified Sync
          </span>
        </div>
      </div>
    </div>
  );
};
