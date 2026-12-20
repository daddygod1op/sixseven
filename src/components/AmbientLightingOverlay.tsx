import React, { useEffect, useState } from 'react';
import { AudioFrame, LightingConfig } from '../types';

interface LightingOverlayProps {
  config: LightingConfig;
  audioFrame?: AudioFrame;
  isPreview?: boolean;
  onClose?: () => void;
}

export const AmbientLightingOverlay: React.FC<LightingOverlayProps> = ({
  config,
  audioFrame,
  isPreview = false,
  onClose,
}) => {
  const [pulsePhase, setPulsePhase] = useState(0);

  useEffect(() => {
    if (!config.enabled) return;
    if (config.mode !== 'pulse' && config.mode !== 'breathing' && config.mode !== 'wave') {
      return;
    }

    let animId: number;
    let start = performance.now();
    let lastEmit = 0;

    const loop = (time: number) => {
      animId = requestAnimationFrame(loop);
      if (time - lastEmit < 50) return;
      lastEmit = time;
      const delta = (time - start) / 1000;
      setPulsePhase((prev) => (prev + delta * config.speed) % 1000);
      start = time;
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [config.speed, config.enabled, config.mode]);

  // Keyboard shortcut: Press Escape to close overlay
  useEffect(() => {
    if (isPreview) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (onClose) onClose();
        if (window.electronAPI?.closeDesktopOverlay) {
          window.electronAPI.closeDesktopOverlay();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPreview, onClose]);

  if (!config.enabled) return null;

  // Compute dynamic glow parameters with smooth exponential curves (no pixelation)
  let dynamicBrightness = config.brightness / 100;
  let dynamicThickness = config.thickness;
  let dynamicSpread = config.spread;

  if (config.mode === 'music_sync' && audioFrame) {
    const beatBump = audioFrame.isBeat ? 0.35 : 0;
    const energy = audioFrame.bassIntensity * 0.75 + audioFrame.rmsLevel * 0.25;
    dynamicBrightness *= 0.85 + energy * 0.75 + beatBump;
    dynamicThickness += energy * 25 + (audioFrame.isBeat ? 18 : 0);
    dynamicSpread += energy * 40 + (audioFrame.isBeat ? 25 : 0);
  } else if (config.mode === 'pulse') {
    const wave = (Math.sin(pulsePhase * 2.5) + 1) / 2;
    dynamicBrightness *= 0.75 + wave * 0.5;
    dynamicSpread += wave * 20;
  } else if (config.mode === 'breathing') {
    const wave = (Math.sin(pulsePhase * 1.2) + 1) / 2;
    dynamicBrightness *= 0.7 + wave * 0.45;
    dynamicSpread += wave * 15;
  }

  dynamicBrightness = Math.min(2.2, Math.max(0.2, dynamicBrightness));

  const primary = config.primaryColor || '#6366f1';
  const secondary = config.colorMode === 'single' ? primary : config.secondaryColor || '#ec4899';

  // Base thickness & spread scaled for natural diffusion (capped on mobile to protect WebKit GPU)
  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  const glowDepth = Math.max(36, dynamicSpread);
  const rawBlurRadius = Math.max(24, Math.round(glowDepth * 0.55));
  const blurRadius = isMobileViewport ? Math.min(26, rawBlurRadius) : rawBlurRadius;
  const thicknessPx = Math.max(12, Math.round(dynamicThickness * 0.85));

  // Mode specific color gradients
  const waveAngle = Math.round((pulsePhase * 50) % 360);

  return (
    <div
      className={`select-none transition-all duration-300 ${
        isPreview
          ? 'absolute inset-0 pointer-events-none rounded-2xl overflow-hidden z-0'
          : 'fixed inset-0 z-50 pointer-events-none'
      }`}
      style={{
        opacity: Math.max(0.25, config.intensity / 100),
        filter: `brightness(${dynamicBrightness})`,
        boxShadow: !isPreview
          ? `inset 0 0 ${blurRadius}px ${thicknessPx}px ${primary}cc, inset 0 0 ${blurRadius * 2}px ${thicknessPx}px ${secondary}88`
          : undefined,
      }}
    >
      {/* TOP GLOW BAR - Soft Multi-Stage Gaussian Diffusion */}
      <div
        className="absolute top-0 inset-x-0 pointer-events-none"
        style={{
          height: `${glowDepth}px`,
          background: `linear-gradient(to bottom, ${primary}cc 0%, ${primary}44 40%, transparent 100%)`,
          filter: `blur(${blurRadius}px)`,
          transform: 'translateZ(0)',
          willChange: 'transform, opacity',
        }}
      />

      {/* BOTTOM GLOW BAR */}
      <div
        className="absolute bottom-0 inset-x-0 pointer-events-none"
        style={{
          height: `${glowDepth}px`,
          background: `linear-gradient(to top, ${secondary}cc 0%, ${secondary}44 40%, transparent 100%)`,
          filter: `blur(${blurRadius}px)`,
          transform: 'translateZ(0)',
          willChange: 'transform, opacity',
        }}
      />

      {/* LEFT GLOW BAR */}
      <div
        className="absolute inset-y-0 left-0 pointer-events-none"
        style={{
          width: `${glowDepth}px`,
          background: `linear-gradient(to right, ${primary}cc 0%, ${primary}33 40%, transparent 100%)`,
          filter: `blur(${blurRadius}px)`,
          transform: 'translateZ(0)',
          willChange: 'transform, opacity',
        }}
      />

      {/* RIGHT GLOW BAR */}
      <div
        className="absolute inset-y-0 right-0 pointer-events-none"
        style={{
          width: `${glowDepth}px`,
          background: `linear-gradient(to left, ${secondary}cc 0%, ${secondary}33 40%, transparent 100%)`,
          filter: `blur(${blurRadius}px)`,
          transform: 'translateZ(0)',
          willChange: 'transform, opacity',
        }}
      />

      {/* 4 ORGANIC CORNER DIFFUSERS (Tapers naturally, zero pixelated banding) */}
      <div
        className="absolute top-0 left-0 pointer-events-none rounded-full"
        style={{
          width: `${glowDepth * 1.5}px`,
          height: `${glowDepth * 1.5}px`,
          background: `radial-gradient(circle at 0% 0%, ${primary}ff 0%, ${primary}33 50%, transparent 75%)`,
          filter: `blur(${blurRadius * 0.9}px)`,
          transform: 'translate(-20%, -20%)',
        }}
      />
      <div
        className="absolute top-0 right-0 pointer-events-none rounded-full"
        style={{
          width: `${glowDepth * 1.5}px`,
          height: `${glowDepth * 1.5}px`,
          background: `radial-gradient(circle at 100% 0%, ${secondary}ff 0%, ${secondary}33 50%, transparent 75%)`,
          filter: `blur(${blurRadius * 0.9}px)`,
          transform: 'translate(20%, -20%)',
        }}
      />
      <div
        className="absolute bottom-0 left-0 pointer-events-none rounded-full"
        style={{
          width: `${glowDepth * 1.5}px`,
          height: `${glowDepth * 1.5}px`,
          background: `radial-gradient(circle at 0% 100%, ${primary}ff 0%, ${primary}33 50%, transparent 75%)`,
          filter: `blur(${blurRadius * 0.9}px)`,
          transform: 'translate(-20%, 20%)',
        }}
      />
      <div
        className="absolute bottom-0 right-0 pointer-events-none rounded-full"
        style={{
          width: `${glowDepth * 1.5}px`,
          height: `${glowDepth * 1.5}px`,
          background: `radial-gradient(circle at 100% 100%, ${secondary}ff 0%, ${secondary}33 50%, transparent 75%)`,
          filter: `blur(${blurRadius * 0.9}px)`,
          transform: 'translate(20%, 20%)',
        }}
      />

      {/* Subtle traveling wave glow if in wave mode */}
      {config.mode === 'wave' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `conic-gradient(from ${waveAngle}deg at 50% 50%, ${primary}88 0deg, ${secondary}88 180deg, ${primary}88 360deg)`,
            filter: `blur(${blurRadius * 1.2}px)`,
            opacity: 0.6,
          }}
        />
      )}
    </div>
  );
};
