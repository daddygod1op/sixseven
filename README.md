# AuraSync — Unified Ambient Lighting & Intelligent Kinetic Lyrics Desktop App

[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-blue)](#)
[![Stack](https://img.shields.io/badge/Stack-React%2019%20%7C%20TypeScript%20%7C%20Rust%20%7C%20Electron-indigo)](#)
[![Audio](https://img.shields.io/badge/DSP-WASAPI%20%2F%20CoreAudio%20Loopback-emerald)](#)

AuraSync is a production-quality, cross-platform desktop application that unifies the functionality of:
- **TryLumn** (screen-edge ambient lighting reacting to real-time music and beats, dynamic album artwork dominant color extraction, and multi-monitor overlays)
- **Verci** (real-time word-by-word synchronized kinetic typography lyrics engine, 13 visual styles, offset adjustment, and player integration)

All bundled into one original desktop application with zero microphone recording, zero screen capture, and 100% local privacy.

---

## Key Features

### Module A — Ambient Lighting (Lumn Engine)
- **Direct System Audio Loopback**: Captures hardware audio output directly via WASAPI loopback (Windows) / CoreAudio (macOS). Zero microphone permissions required.
- **Real-Time Audio DSP & Beat Detection**:
  - 64-band Fast Fourier Transform (FFT) via `rustfft`.
  - Spectral flux beat onset detector and moving-average BPM estimator running at 60 FPS.
- **Dynamic Album Artwork Color Extraction**:
  - Extracts dominant, vibrant, and secondary colors from album artwork using HTML5 Canvas pixel sampling and saturation-boosting color quantization.
- **Screen-Edge Transparent Overlay**:
  - Always-on-top, click-through, transparent borderless overlay window around your display perimeter.
  - Multi-monitor support: primary display, specific monitor, or all monitors.
- **6 Lighting Animation Modes**:
  1. *Music Sync*: Lighting pulses with audio beats and music intensity.
  2. *Static*: Smooth, calming ambient glow.
  3. *Pulse*: Rhythmic sinusoidal breathing.
  4. *Wave*: Continuous perimeter traveling gradient.
  5. *Spectrum*: Frequency-band reactive glow (bass, mids, highs).
  6. *Breathing*: Organic slow luminescent transitions.
- **Full Customization**:
  - Single-color mode, two-color gradient, auto album-art mode, manual color pickers.
  - Brightness (10-200%), intensity (10-100%), thickness (10-80px), spread (20-160px), animation speed (0.2-3.0x).

---

### Module B — Intelligent Lyrics (Verci Engine)
- **Real Word-Level Synchronisation**:
  - Connects to licensed lyrics providers (LRCLIB) supporting syllable-level `<mm:ss.xx>word` timestamps.
  - Highlights each word at the exact moment it is sung.
  - Honest fallback to line-level synchronization when word-level timestamps are unavailable (never invents fake timings).
  - Per-track timing offset adjuster from earlier to later (-3000ms to +3000ms).
- **13 Distinct Visualisation Styles**:
  - **Kinetic Typography**:
    1. *Ship*: Words drift one-by-one into 3D perspective space with depth layers.
    2. *Fisheye*: Compact vertical word stack with parabolic optical lens magnification on the active word.
    3. *Visual*: Centered lyrics with contextual semantic icons/emojis (fire, rain, stars, heart, lights) matching lyrical themes.
    4. *Fisheye Visual*: Fisheye optical magnification combined with dynamic visual iconography.
  - **Motion Scenes**:
    5. *Codestyle*: Developer dark IDE code editor with line numbers, syntax highlighting tokens, typing cursor, and word token generation.
    6. *Codestyle Visual*: Code editor style with inline semantic badge tags.
    7. *Branches*: Glowing circuit/neural line drawing itself with nodes illuminating per word.
    8. *Web*: Geometric radial spiderweb network pulsing with rhythm and illuminating word nodes.
    9. *Constellation*: Celestial star chart with shining stars and stellar lines connecting active words.
  - **Native Design**:
    10. *Native Design (Chat)*: Modern messenger bubbles with user avatars, timestamps, and typing read receipts.
    11. *Native Design (Money)*: Fintech banking statement ledger with currency transactions and verified sync badges.
    12. *Native Design (Map)*: Transit route navigation map with waypoints, turn prompts, and location pins.
    13. *Native Design (Notifications)*: Stacked frosted-glass system notification banners arriving in real time.
- **Style Preview Gallery**:
  - Dedicated preview window with built-in licensed sample track and syllable lyrics.
  - Live animated preview without needing music to be actively playing.
  - Seamless style switching during playback without stopping music.
  - Favorite style pinning with local persistence.

---

### Additional Supercharged Features
- **Smart Music Mood Engine**:
  - Automatically classifies track mood (Calm, Electronic, Rock, Lo-fi, Classical, Ambient) from audio BPM, bass intensity, and track metadata.
  - Automatically adjusts lighting atmosphere and speed.
- **Custom Visual Themes**:
  - 7 Built-in Presets: *Midnight*, *Neon*, *Minimal*, *Cyberpunk*, *Dreamy*, *Aurora*, *Retro*.
- **Audio Visualiser Suite**:
  - Waveform oscilloscope.
  - 64-band Frequency spectrum.
  - Polar circular audio visualizer.
  - 16-band Equalizer bars with LED segments.
  - Live Beat detection indicator and estimated BPM.
- **Smart Display Management**:
  - Multi-monitor detection, individual monitor preview, resolution scaling, per-monitor overlay toggles.
- **Privacy & Security**:
  - Zero microphone access.
  - Zero screen recording.
  - 100% on-device DSP processing.
  - Local database storage for history, favorites, and track offsets.
- **9-Step Professional Onboarding Wizard**:
  - OS auto-detection, player pairing, permission explanations, and live demonstration.

---

## Architecture & Technology Stack

```
┌─────────────────────────────────────────────────────────────┐
│                 AuraSync Desktop Host                       │
│                   (Electron 45 / Tauri)                     │
│  ┌───────────────────────┐       ┌───────────────────────┐  │
│  │  Main App Window      │       │  Transparent Overlay  │  │
│  │  (Dashboard & Studio) │       │  (Multi-Monitor Edges)│  │
│  └───────────────────────┘       └───────────────────────┘  │
│                             │                               │
│              IPC / WebSocket (ws://127.0.0.1:4892)          │
│                             ▼                               │
│  ┌───────────────────────────────────────────────────────┐  │
│  │         aurasync-core (Native Rust Daemon)            │  │
│  │  - WASAPI Loopback Capture (Digital Speaker Out)      │  │
│  │  - 64-band FFT Spectrum & Spectral Flux Beat DSP      │  │
│  │  - Windows GSMTC / Win32 Media Player Monitor         │  │
│  │  - 60 FPS Real-Time Broadcast                         │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## Installation & Running

### Requirements
- Node.js 18+ (tested on Node v22)
- Rust 1.80+ (stable toolchain)

### 1. Development Mode
```bash
# Install dependencies
npm install

# Build the native Rust core
cd crates/aurasync-core
cargo build --release
cd ../..

# Start the Vite development server
npm run dev

# Start Electron in a separate terminal
npm run start
```

### 2. Packaging Production Binaries & Installers
```bash
# Compiles React UI, Electron TypeScript, and packages standalone Windows app
npm run build
npm run pack

# Generate Windows NSIS Installer (.exe) and Portable Binary
npm run dist
```
The packaged application is output to `release/win-unpacked/AuraSync.exe`!

---

## Testing & Validation
See [TEST_REPORT.md](file:///d:/WEBSITES/spotify/TEST_REPORT.md) for full compliance verification.
