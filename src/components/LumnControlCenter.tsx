import React, { useState } from 'react';
import { Monitor, Check, X } from 'lucide-react';
import { LightingConfig, LyricsConfig } from '../types';

interface LumnControlCenterProps {
  isOpen: boolean;
  onClose: () => void;
  lightingConfig: LightingConfig;
  setLightingConfig: React.Dispatch<React.SetStateAction<LightingConfig>>;
  lyricsConfig: LyricsConfig;
  setLyricsConfig: React.Dispatch<React.SetStateAction<LyricsConfig>>;
  keepAwake: boolean;
  setKeepAwake: (val: boolean) => void;
  onOpenMotionArt: () => void;
  displays: any[];
}

export const LumnControlCenter: React.FC<LumnControlCenterProps> = ({
  isOpen,
  onClose,
  lightingConfig,
  setLightingConfig,
  lyricsConfig,
  setLyricsConfig,
  keepAwake,
  setKeepAwake,
  onOpenMotionArt,
  displays,
}) => {
  const [showInDock, setShowInDock] = useState(true);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isOverride = lightingConfig.colorMode !== 'auto';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end p-6 pointer-events-auto bg-black/30 backdrop-blur-sm animate-fadeIn">
      <div className="w-[340px] max-h-[88vh] overflow-y-auto rounded-3xl bg-[#1c1d22]/85 backdrop-blur-3xl border border-white/15 shadow-[0_30px_90px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.2)] p-5 text-white space-y-5 select-none">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <div className="text-sm font-bold tracking-tight">AuraSync Lumn Center</div>
            <div className="text-[10px] text-white/45 font-mono">UPDATE 3 STUDIO</div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Gradient & Animation Dropdowns */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/85">Gradient</span>
            <select
              value={lightingConfig.colorMode === 'single' ? 'single' : 'gradient'}
              onChange={(e) =>
                setLightingConfig((c) => ({
                  ...c,
                  colorMode: e.target.value as 'single' | 'gradient',
                }))
              }
              className="bg-white/10 border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none cursor-pointer"
            >
              <option value="gradient" className="bg-slate-900">2 Colors</option>
              <option value="single" className="bg-slate-900">1 Color</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/85">Animation</span>
            <select
              value={lightingConfig.mode}
              onChange={(e) =>
                setLightingConfig((c) => ({ ...c, mode: e.target.value as any }))
              }
              className="bg-white/10 border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none cursor-pointer"
            >
              <option value="music_sync" className="bg-slate-900">Music Sync</option>
              <option value="breathing" className="bg-slate-900">Idle / Breathing</option>
              <option value="static" className="bg-slate-900">Static</option>
              <option value="pulse" className="bg-slate-900">Pulse</option>
              <option value="wave" className="bg-slate-900">Wave</option>
              <option value="spectrum" className="bg-slate-900">Spectrum</option>
            </select>
          </div>

          {/* Notch Compatibility */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-medium text-white/85">Notch compatibility</span>
            <button
              onClick={() =>
                setLightingConfig((c) => ({ ...c, notchCompatibility: !c.notchCompatibility }))
              }
              className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                lightingConfig.notchCompatibility ? 'bg-blue-500' : 'bg-white/20'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  lightingConfig.notchCompatibility ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Thickness, Glow & Lyric Blur Sliders */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-white/85">Thickness</span>
              <span className="text-white/45 font-mono">{lightingConfig.thickness}px</span>
            </div>
            <input
              type="range"
              min="10"
              max="80"
              value={lightingConfig.thickness}
              onChange={(e) =>
                setLightingConfig((c) => ({ ...c, thickness: parseInt(e.target.value) }))
              }
              className="w-full accent-blue-500 h-1 bg-white/15 rounded-lg cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-white/85">Glow</span>
              <span className="text-white/45 font-mono">{lightingConfig.spread}px</span>
            </div>
            <input
              type="range"
              min="20"
              max="150"
              value={lightingConfig.spread}
              onChange={(e) =>
                setLightingConfig((c) => ({ ...c, spread: parseInt(e.target.value) }))
              }
              className="w-full accent-blue-500 h-1 bg-white/15 rounded-lg cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-white/85">Lyric Blur</span>
              <span className="text-white/45 font-mono">{(lyricsConfig.wordBlur ?? 0.9).toFixed(1)}px</span>
            </div>
            <input
              type="range"
              min="0"
              max="3"
              step="0.1"
              value={lyricsConfig.wordBlur ?? 0.9}
              onChange={(e) =>
                setLyricsConfig((c) => ({ ...c, wordBlur: parseFloat(e.target.value) }))
              }
              className="w-full accent-blue-500 h-1 bg-white/15 rounded-lg cursor-pointer"
            />
          </div>
        </div>

        {/* Override Album Color & Color Wheels */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/90">Override album color</span>
            <button
              onClick={() =>
                setLightingConfig((c) => ({
                  ...c,
                  colorMode: c.colorMode === 'auto' ? 'gradient' : 'auto',
                }))
              }
              className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                isOverride ? 'bg-blue-500' : 'bg-white/20'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  isOverride ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col items-center gap-2">
              <div className="text-[11px] font-medium text-white/75">
                Primary <span className="text-white/40">{lightingConfig.primaryBrightness ?? 85}%</span>
              </div>
              <label
                className="w-16 h-16 rounded-full border-2 border-white/30 shadow-inner cursor-pointer overflow-hidden relative"
                style={{
                  background: `conic-gradient(red, yellow, lime, aqua, blue, magenta, red)`,
                }}
              >
                <input
                  type="color"
                  value={lightingConfig.primaryColor}
                  onChange={(e) =>
                    setLightingConfig((c) => ({
                      ...c,
                      colorMode: 'gradient',
                      primaryColor: e.target.value,
                    }))
                  }
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
                <span
                  className="absolute inset-3 rounded-full border border-white/50 shadow"
                  style={{ backgroundColor: lightingConfig.primaryColor }}
                />
              </label>
              <input
                type="range"
                min="10"
                max="100"
                value={lightingConfig.primaryBrightness ?? 85}
                onChange={(e) =>
                  setLightingConfig((c) => ({ ...c, primaryBrightness: parseInt(e.target.value) }))
                }
                className="w-full accent-blue-500 h-1 bg-white/15 rounded-lg cursor-pointer"
              />
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="text-[11px] font-medium text-white/75">
                Secondary <span className="text-white/40">{lightingConfig.secondaryBrightness ?? 85}%</span>
              </div>
              <label
                className="w-16 h-16 rounded-full border-2 border-white/30 shadow-inner cursor-pointer overflow-hidden relative"
                style={{
                  background: `conic-gradient(red, yellow, lime, aqua, blue, magenta, red)`,
                }}
              >
                <input
                  type="color"
                  value={lightingConfig.secondaryColor}
                  onChange={(e) =>
                    setLightingConfig((c) => ({
                      ...c,
                      colorMode: 'gradient',
                      secondaryColor: e.target.value,
                    }))
                  }
                  className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                />
                <span
                  className="absolute inset-3 rounded-full border border-white/50 shadow"
                  style={{ backgroundColor: lightingConfig.secondaryColor }}
                />
              </label>
              <input
                type="range"
                min="10"
                max="100"
                value={lightingConfig.secondaryBrightness ?? 85}
                onChange={(e) =>
                  setLightingConfig((c) => ({ ...c, secondaryBrightness: parseInt(e.target.value) }))
                }
                className="w-full accent-blue-500 h-1 bg-white/15 rounded-lg cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Display Picker */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="text-xs font-medium text-white/85">Display</div>
          <div className="space-y-1.5">
            <button
              onClick={() => setLightingConfig((c) => ({ ...c, displayTarget: 'primary' }))}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-all ${
                lightingConfig.displayTarget === 'primary'
                  ? 'bg-blue-500/15 border-blue-500/60 text-white'
                  : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2">
                <Monitor className="w-3.5 h-3.5 text-blue-400" />
                <span>Built-in Display</span>
              </span>
              {lightingConfig.displayTarget === 'primary' && <Check className="w-3.5 h-3.5 text-blue-400" />}
            </button>
            {displays.map((d) => (
              <button
                key={d.id}
                onClick={() => setLightingConfig((c) => ({ ...c, displayTarget: d.id }))}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-all ${
                  lightingConfig.displayTarget === d.id
                    ? 'bg-blue-500/15 border-blue-500/60 text-white'
                    : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Monitor className="w-3.5 h-3.5 text-blue-400" />
                  <span className="truncate">{d.label}</span>
                </span>
                {lightingConfig.displayTarget === d.id && <Check className="w-3.5 h-3.5 text-blue-400" />}
              </button>
            ))}
          </div>
        </div>

        {/* Everyday System Toggles */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/85">Lock screen player</span>
            <button
              onClick={() => {
                onClose();
                onOpenMotionArt();
              }}
              className="px-2.5 py-1 rounded-full bg-blue-500 text-[10px] font-semibold text-white hover:bg-blue-400 transition-colors"
            >
              Launch
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-white/85">Keep screen awake</div>
              <div className="text-[10px] text-white/40">While music is playing</div>
            </div>
            <button
              onClick={() => setKeepAwake(!keepAwake)}
              className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                keepAwake ? 'bg-blue-500' : 'bg-white/20'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  keepAwake ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/85">Show in Dock</span>
            <button
              onClick={() => setShowInDock(!showInDock)}
              className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                showInDock ? 'bg-blue-500' : 'bg-white/20'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  showInDock ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Version & Updates */}
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-white/45">Version 3.0</span>
            <button
              onClick={() => {
                setUpdateMsg('Up to date');
                setTimeout(() => setUpdateMsg(null), 2500);
              }}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-medium"
            >
              {updateMsg || 'Check for Updates...'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/85">Check automatically</span>
            <button
              onClick={() => setAutoUpdate(!autoUpdate)}
              className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                autoUpdate ? 'bg-blue-500' : 'bg-white/20'
              }`}
            >
              <div
                className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  autoUpdate ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <button
            onClick={() => window.electronAPI?.closeWindow?.()}
            className="w-full py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/25 border border-white/10 text-xs font-medium text-white/85 hover:text-white transition-colors mt-1"
          >
            Quit AuraSync
          </button>
        </div>
      </div>
    </div>
  );
};
