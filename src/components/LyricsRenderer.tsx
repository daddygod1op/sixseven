import React from 'react';
import { LyricLine, LyricsConfig } from '../types';
import { StyleShip } from './lyrics-styles/StyleShip';
import { StyleFisheye } from './lyrics-styles/StyleFisheye';
import { StyleVisual } from './lyrics-styles/StyleVisual';
import { StyleFisheyeVisual } from './lyrics-styles/StyleFisheyeVisual';
import { StyleCodestyle } from './lyrics-styles/StyleCodestyle';
import { StyleCodestyleVisual } from './lyrics-styles/StyleCodestyleVisual';
import { StyleBranches } from './lyrics-styles/StyleBranches';
import { StyleWeb } from './lyrics-styles/StyleWeb';
import { StyleConstellation } from './lyrics-styles/StyleConstellation';
import { StyleNativeChat } from './lyrics-styles/StyleNativeChat';
import { StyleNativeMoney } from './lyrics-styles/StyleNativeMoney';
import { StyleNativeMap } from './lyrics-styles/StyleNativeMap';
import { StyleNativeNotifications } from './lyrics-styles/StyleNativeNotifications';

interface LyricsRendererProps {
  prevLine?: LyricLine | null;
  currentLine: LyricLine | null;
  nextLine?: LyricLine | null;
  allLines?: LyricLine[];
  currentLineIndex?: number;
  isUnsynced?: boolean;
  isExpanded?: boolean;
  onSeekToTime?: (ms: number) => void;
  currentTimeMs: number;
  config: LyricsConfig;
}

export const LyricsRenderer: React.FC<LyricsRendererProps> = ({
  prevLine,
  currentLine,
  nextLine,
  allLines,
  currentLineIndex,
  isUnsynced,
  isExpanded,
  onSeekToTime,
  currentTimeMs,
  config,
}) => {
  // currentTimeMs is already offset-adjusted by App.tsx (effectivePosMs) — do not add timingOffsetMs twice
  const adjustedTime = Math.max(0, currentTimeMs);

  switch (config.style) {
    case 'ship':
      return (
        <StyleShip
          prevLine={prevLine}
          currentLine={currentLine}
          nextLine={nextLine}
          allLines={allLines}
          currentLineIndex={currentLineIndex}
          isUnsynced={isUnsynced}
          isExpanded={isExpanded}
          onSeekToTime={onSeekToTime}
          currentTimeMs={adjustedTime}
          config={config}
        />
      );
    case 'fisheye':
      return <StyleFisheye currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'visual':
      return <StyleVisual currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'fisheye_visual':
      return <StyleFisheyeVisual currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'codestyle':
      return <StyleCodestyle currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'codestyle_visual':
      return <StyleCodestyleVisual currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'branches':
      return <StyleBranches currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'web':
      return <StyleWeb currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'constellation':
      return <StyleConstellation currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'native_chat':
      return <StyleNativeChat currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'native_money':
      return <StyleNativeMoney currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'native_map':
      return <StyleNativeMap currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    case 'native_notifications':
      return <StyleNativeNotifications currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
    default:
      return <StyleShip currentLine={currentLine} currentTimeMs={adjustedTime} config={config} />;
  }
};
