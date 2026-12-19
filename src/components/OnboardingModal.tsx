import React, { useState } from 'react';
import { LightingConfig, LyricsConfig } from '../types';

interface OnboardingModalProps {
  isOpen: boolean;
  onFinish: () => void;
  lightingConfig: LightingConfig;
  setLightingConfig: React.Dispatch<React.SetStateAction<LightingConfig>>;
  lyricsConfig: LyricsConfig;
  setLyricsConfig: React.Dispatch<React.SetStateAction<LyricsConfig>>;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onFinish,
  lightingConfig,
  setLightingConfig,
  lyricsConfig,
  setLyricsConfig,
}) => {
  const [step, setStep] = useState(1);
  const totalSteps = 9;

  if (!isOpen) return null;

  const isMac = navigator.userAgent.toLowerCase().includes('mac');
  const osName = isMac ? 'macOS' : 'Windows';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/85 backdrop-blur-xl animate-fadeIn select-none">
      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-8 flex flex-col justify-between min-h-[520px]">
        {/* Progress Dots */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-400">
              AuraSync Setup — Step {step} of {totalSteps}
            </span>
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5">
                {Array.from({ length: totalSteps }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-2.5 h-1.5 rounded-full transition-all ${
                      step === i + 1 ? 'w-6 bg-indigo-500' : i + 1 < step ? 'bg-indigo-700' : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>
              <button
                onClick={onFinish}
                className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center text-xs font-bold transition-colors ml-2"
                title="Skip to Studio"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Steps Content */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-3xl mb-4">
                ✨
              </div>
              <h2 className="text-2xl font-extrabold text-white">Welcome to AuraSync</h2>
              <p className="text-slate-400 text-sm leading-relaxed">
                AuraSync unifies reactive screen-edge ambient lighting with synchronized word-by-word kinetic lyrics
                into one seamless desktop experience.
              </p>
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
                🔒 <strong>Privacy first:</strong> AuraSync runs 100% locally on your machine. System audio loopback is processed on-device. Microphone access is never requested.
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white">Operating System Detected</h2>
              <p className="text-slate-400 text-sm">
                We have configured native integrations specifically for your platform.
              </p>
              <div className="p-5 rounded-2xl bg-indigo-950/30 border border-indigo-500/40 flex items-center gap-4">
                <span className="text-3xl">{isMac ? '🍎' : '🪟'}</span>
                <div>
                  <div className="text-white font-bold text-base">{osName} Integration Module</div>
                  <div className="text-xs text-indigo-300">
                    {isMac
                      ? 'CoreAudio loopback, Menu Bar integration, AppleScript bridge'
                      : 'WASAPI loopback, System Tray, Windows GSMTC Media Controls'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white">Detecting Media Players</h2>
              <p className="text-slate-400 text-sm">
                AuraSync automatically pairs with active desktop media sessions without needing login credentials.
              </p>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg">🟢</span>
                    <span className="text-emerald-400 font-bold text-xs">READY</span>
                  </div>
                  <div>
                    <div className="text-white font-bold text-xs">Spotify Desktop</div>
                    <div className="text-[10px] text-slate-400">Supported & Active</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg">🔵</span>
                    <span className="text-emerald-400 font-bold text-xs">READY</span>
                  </div>
                  <div>
                    <div className="text-white font-bold text-xs">Amazon Music</div>
                    <div className="text-[10px] text-slate-400">Supported & Active</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg">🔴</span>
                    <span className="text-emerald-400 font-bold text-xs">READY</span>
                  </div>
                  <div>
                    <div className="text-white font-bold text-xs">Apple Music</div>
                    <div className="text-[10px] text-slate-400">Supported & Ready</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white">Music Player Connection</h2>
              <p className="text-slate-400 text-sm">
                Whenever you play a song in Spotify, Apple Music, or your browser, AuraSync will detect track details,
                album artwork, and timeline automatically.
              </p>
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 text-sm font-medium">Automatic Media Session Listener</span>
                <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 font-bold">
                  ACTIVE
                </span>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white">System Permissions</h2>
              <p className="text-slate-400 text-sm">
                AuraSync requests minimal OS permissions required for transparent borderless overlays and system-tray controls.
              </p>
              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex items-center gap-2 p-3 bg-slate-950 rounded-lg">
                  <span className="text-emerald-400">✓</span>
                  <span>Transparent Screen-Edge Overlay (Always-On-Top, click-through)</span>
                </div>
                <div className="flex items-center gap-2 p-3 bg-slate-950 rounded-lg">
                  <span className="text-emerald-400">✓</span>
                  <span>Direct WASAPI Loopback Capture (Digital speaker output, zero mic)</span>
                </div>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white">Preferred Display Selection</h2>
              <p className="text-slate-400 text-sm">
                Choose which monitors to illuminate with ambient lighting:
              </p>
              <div className="flex gap-4">
                <button
                  onClick={() => setLightingConfig((c) => ({ ...c, displayTarget: 'primary' }))}
                  className={`flex-1 p-4 rounded-xl border text-left transition-all ${
                    lightingConfig.displayTarget === 'primary'
                      ? 'bg-indigo-950/40 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="font-bold text-sm">Primary Display</div>
                  <div className="text-xs opacity-75">Focus lighting on your main screen</div>
                </button>
                <button
                  onClick={() => setLightingConfig((c) => ({ ...c, displayTarget: 'all' }))}
                  className={`flex-1 p-4 rounded-xl border text-left transition-all ${
                    lightingConfig.displayTarget === 'all'
                      ? 'bg-indigo-950/40 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="font-bold text-sm">All Displays</div>
                  <div className="text-xs opacity-75">Spans across multi-monitor setups</div>
                </button>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white">Enable Features</h2>
              <p className="text-slate-400 text-sm">
                Both modules work simultaneously:
              </p>
              <div className="space-y-3">
                <label className="flex items-center justify-between p-4 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <div>
                    <div className="text-white font-bold text-sm">Ambient Edge Lighting (Lumn Engine)</div>
                    <div className="text-xs text-slate-400">Soft reactive glow around display edges</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={lightingConfig.enabled}
                    onChange={(e) => setLightingConfig((c) => ({ ...c, enabled: e.target.checked }))}
                    className="w-5 h-5 accent-indigo-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-4 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <div>
                    <div className="text-white font-bold text-sm">Intelligent Lyrics Engine (Verci Engine)</div>
                    <div className="text-xs text-slate-400">Word-by-word synchronized kinetic typography</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={lyricsConfig.enabled}
                    onChange={(e) => setLyricsConfig((c) => ({ ...c, enabled: e.target.checked }))}
                    className="w-5 h-5 accent-indigo-600 rounded"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold text-white">Live Demonstration</h2>
              <p className="text-slate-400 text-sm">
                AuraSync is now actively running in demonstration mode with our sample track.
              </p>
              <div className="p-6 rounded-2xl bg-gradient-to-r from-indigo-900/40 to-pink-900/40 border border-indigo-500/30 text-center">
                <div className="text-xs text-indigo-400 font-mono mb-2">NOW PLAYING</div>
                <div className="text-xl font-extrabold text-white">Midnight City Lights</div>
                <div className="text-xs text-slate-300 mt-1">AuraSync Ensemble — Neon Horizon</div>
                <div className="flex justify-center gap-2 mt-4 text-xs font-mono text-emerald-400">
                  <span>● DSP 60 FPS</span>
                  <span>● BEAT SYNC READY</span>
                  <span>● 13 STYLES LOADED</span>
                </div>
              </div>
            </div>
          )}

          {step === 9 && (
            <div className="space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-3xl mb-4 text-emerald-400 font-bold">
                ✓
              </div>
              <h2 className="text-2xl font-extrabold text-white">You're All Set!</h2>
              <p className="text-slate-400 text-sm">
                No account or registration required. AuraSync will run quietly in your system tray / menu bar.
                Open Spotify or Apple Music at any time and enjoy the unified experience.
              </p>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between pt-6 border-t border-slate-800">
          {step > 1 ? (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-semibold transition-colors"
            >
              Back
            </button>
          ) : (
            <div />
          )}

          {step < totalSteps ? (
            <button
              onClick={() => setStep((s) => s + 1)}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-600/30 transition-all"
            >
              Continue
            </button>
          ) : (
            <button
              onClick={onFinish}
              className="px-8 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-lg shadow-emerald-600/30 transition-all"
            >
              Start Experience
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
