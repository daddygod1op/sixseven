import { AudioFrame } from '../types';

export const DEFAULT_TRACK_AUDIO = 'synth://midnight-city-lights';

class AudioEngine {
  private audioElement: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private isMicActive: boolean = false;

  // Synthwave polyphonic music engine (guaranteed audible output in Electron)
  private isPlayingState: boolean = false;
  private useSynthFallback: boolean = false;
  private synthTimer: number | null = null;
  private synthStep: number = 0;
  private playbackStartPerf: number = 0;
  private playbackOffsetMs: number = 0;
  private noiseBuffer: AudioBuffer | null = null;

  private frameListeners: ((frame: AudioFrame) => void)[] = [];
  private errorListeners: (() => void)[] = [];
  private endedListeners: (() => void)[] = [];
  private animId: number | null = null;
  private bpm: number = 124;
  private volume: number = 0.85;
  private phase: number = 0;
  private lastBeatTime: number = 0;
  private eqFilters: BiquadFilterNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;
  private mediaElementSource: MediaElementAudioSourceNode | null = null;

  constructor() {
    this.initAudioElement();
    this.startLoop();
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      // 8-band DJ Equalizer chain (60, 170, 350, 1k, 3k, 6k, 10k, 14k Hz)
      const freqs = [60, 170, 350, 1000, 3000, 6000, 10000, 14000];
      this.eqFilters = freqs.map((f, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type = idx === 0 ? 'lowshelf' : idx === freqs.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = f;
        filter.Q.value = 1.1;
        filter.gain.value = 0;
        return filter;
      });

      this.compressorNode = this.ctx.createDynamicsCompressor();
      this.compressorNode.threshold.value = -14;
      this.compressorNode.ratio.value = 4;

      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.28;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.3;
      this.delayWet = this.ctx.createGain();
      this.delayWet.gain.value = 0;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      let prevNode: AudioNode = this.masterGain;
      for (const f of this.eqFilters) {
        prevNode.connect(f);
        prevNode = f;
      }
      prevNode.connect(this.compressorNode);
      this.compressorNode.connect(this.analyser);

      // Parallel delay/echo send
      this.compressorNode.connect(this.delayNode);
      this.delayNode.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      this.delayNode.connect(this.delayWet);
      this.delayWet.connect(this.analyser);

      this.analyser.connect(this.ctx.destination);

      // Pre-build noise buffer for snare/hi-hats
      const bufferSize = this.ctx.sampleRate * 0.5;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlockAudio() {
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  private initAudioElement() {
    if (typeof window === 'undefined') return;

    this.audioElement = new Audio();
    this.audioElement.volume = this.volume;
    this.audioElement.preload = 'auto';

    this.audioElement.addEventListener('ended', () => {
      if (this.audioElement && this.isPlayingState && !this.useSynthFallback) {
        if (this.endedListeners.length > 0) {
          this.endedListeners.forEach((cb) => cb());
        } else {
          this.audioElement.currentTime = 0;
          this.audioElement.play().catch(() => {
            this.startSynthEngine();
          });
        }
      }
    });

    this.audioElement.addEventListener('error', () => {
      if (this.isPlayingState && !this.useSynthFallback) {
        console.warn('[AudioEngine] Stream failed to load, handing off to YouTube fallback.');
        this.isPlayingState = false;
        this.errorListeners.forEach((cb) => cb());
      }
    });
  }

  public onPlaybackError(cb: () => void): () => void {
    this.errorListeners.push(cb);
    return () => {
      this.errorListeners = this.errorListeners.filter((fn) => fn !== cb);
    };
  }

  public onPlaybackEnded(cb: () => void): () => void {
    this.endedListeners.push(cb);
    return () => {
      this.endedListeners = this.endedListeners.filter((fn) => fn !== cb);
    };
  }

  public canPlayUrl(url: string): boolean {
    if (!url) return false;
    if (url.startsWith('synth://')) return true;
    if (!this.audioElement) return false;

    const lower = url.toLowerCase();
    // Standard Electron (without proprietary_codecs) cannot decode .m4a / .m4p / .aac
    if (lower.includes('.m4a') || lower.includes('.m4p') || lower.includes('.aac')) {
      const canPlayM4a =
        this.audioElement.canPlayType('audio/mp4; codecs="mp4a.40.2"') ||
        this.audioElement.canPlayType('audio/aac');
      if (!canPlayM4a) {
        return false;
      }
    }
    return true;
  }

  public setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.audioElement) {
      this.audioElement.volume = this.volume;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setEqBand(index: number, gainDb: number) {
    const ctx = this.ensureAudioContext();
    const filter = this.eqFilters[index];
    if (filter && ctx) {
      filter.gain.setTargetAtTime(Math.max(-12, Math.min(12, gainDb)), ctx.currentTime, 0.02);
    }
  }

  public setEffectWet(amount: number) {
    const ctx = this.ensureAudioContext();
    if (this.delayWet && ctx) {
      this.delayWet.gain.setTargetAtTime(Math.max(0, Math.min(0.7, amount)), ctx.currentTime, 0.03);
    }
  }

  public setDspEffects(fx: Record<string, boolean>) {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Compressor / Limiter dynamics
    if (this.compressorNode) {
      if (fx.Limiter) {
        this.compressorNode.threshold.setTargetAtTime(-3, now, 0.02);
        this.compressorNode.ratio.setTargetAtTime(20, now, 0.02);
      } else if (fx.Compressor) {
        this.compressorNode.threshold.setTargetAtTime(-16, now, 0.02);
        this.compressorNode.ratio.setTargetAtTime(4, now, 0.02);
      } else {
        this.compressorNode.threshold.setTargetAtTime(0, now, 0.02);
        this.compressorNode.ratio.setTargetAtTime(1, now, 0.02);
      }
    }

    // Spatial / Modulation Delay FX (Reverb, Echo, Delay, Chorus, Phaser, Flanger)
    const modActive = Boolean(fx.Chorus || fx.Phaser || fx.Flanger);
    const echoActive = Boolean(fx.Echo || fx.Delay || fx.Reverb);
    if (this.delayNode && this.delayFeedback && this.delayWet) {
      const targetTime = fx.Delay ? 0.34 : fx.Echo ? 0.24 : fx.Reverb ? 0.11 : modActive ? 0.022 : 0.28;
      const targetFeedback = fx.Echo ? 0.45 : fx.Delay ? 0.36 : fx.Reverb ? 0.55 : modActive ? 0.35 : 0.2;
      const wetCount = ['Reverb', 'Echo', 'Delay', 'Chorus', 'Phaser', 'Flanger'].filter((k) => fx[k]).length;
      const wet = echoActive || modActive ? Math.min(0.55, 0.16 + wetCount * 0.09) : 0;

      this.delayNode.delayTime.setTargetAtTime(targetTime, now, 0.03);
      this.delayFeedback.gain.setTargetAtTime(targetFeedback, now, 0.03);
      this.delayWet.gain.setTargetAtTime(wet, now, 0.03);
    }
  }

  public playTrack(url?: string, startPositionMs: number = 0) {
    this.unlockAudio();
    this.isPlayingState = true;
    this.playbackOffsetMs = startPositionMs;
    this.playbackStartPerf = performance.now();

    const targetUrl = url || DEFAULT_TRACK_AUDIO;

    if (targetUrl.startsWith('synth://')) {
      this.stopHtmlAudio();
      this.startSynthEngine();
      return;
    }

    if (!this.canPlayUrl(targetUrl)) {
      this.stopHtmlAudio();
      this.isPlayingState = false;
      this.errorListeners.forEach((cb) => cb());
      return;
    }

    this.stopSynthEngine();
    this.useSynthFallback = false;

    if (!this.audioElement) {
      this.initAudioElement();
    }
    if (!this.audioElement) {
      this.startSynthEngine();
      return;
    }

    if (this.audioElement.src !== targetUrl) {
      this.audioElement.src = targetUrl;
    }

    if (startPositionMs > 0 && Math.abs(this.audioElement.currentTime * 1000 - startPositionMs) > 1000) {
      try {
        this.audioElement.currentTime = startPositionMs / 1000;
      } catch {
        // Ignore seek before metadata loaded
      }
    }

    const promise = this.audioElement.play();
    if (promise !== undefined) {
      promise.catch((err) => {
        console.warn('[AudioEngine] HTMLAudio playback failed, handing off to YouTube fallback:', err);
        if (this.isPlayingState) {
          this.isPlayingState = false;
          this.errorListeners.forEach((cb) => cb());
        }
      });
    }
  }

  private stopHtmlAudio() {
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }
  }

  public pause() {
    if (this.isPlayingState) {
      this.playbackOffsetMs = this.getCurrentTimeMs();
    }
    this.isPlayingState = false;
    this.stopHtmlAudio();
    this.stopSynthEngine();
  }

  public resetPlayback() {
    this.isPlayingState = false;
    this.useSynthFallback = false;
    this.playbackOffsetMs = 0;
    this.playbackStartPerf = performance.now();
    this.stopHtmlAudio();
    this.stopSynthEngine();
    if (this.audioElement) {
      try {
        this.audioElement.currentTime = 0;
        this.audioElement.removeAttribute('src');
        this.audioElement.load();
      } catch {
        // Ignore
      }
    }
  }

  public seek(positionMs: number) {
    this.playbackOffsetMs = positionMs;
    this.playbackStartPerf = performance.now();
    if (this.audioElement && !this.useSynthFallback) {
      try {
        this.audioElement.currentTime = positionMs / 1000;
      } catch {
        // Ignore
      }
    }
  }

  public isPlaying(): boolean {
    if (this.useSynthFallback) return this.isPlayingState;
    return this.isPlayingState || Boolean(this.audioElement && !this.audioElement.paused && !this.audioElement.ended);
  }

  public getCurrentTimeMs(): number {
    if (!this.useSynthFallback && this.audioElement && this.audioElement.currentTime > 0) {
      return Math.round(this.audioElement.currentTime * 1000);
    }
    if (this.isPlayingState) {
      return Math.round(this.playbackOffsetMs + (performance.now() - this.playbackStartPerf));
    }
    return Math.round(this.playbackOffsetMs);
  }

  // --- Polyphonic Synthwave Engine (124 BPM, Am - F - C - G) ---
  private startSynthEngine() {
    this.useSynthFallback = true;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }

    const stepMs = (60 / this.bpm / 4) * 1000; // 16th note (~121ms)
    this.triggerSynthStep();
    this.synthTimer = window.setInterval(() => {
      if (this.isPlayingState && this.useSynthFallback) {
        this.triggerSynthStep();
      }
    }, stepMs);
  }

  private stopSynthEngine() {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    this.useSynthFallback = false;
  }

  private triggerSynthStep() {
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const step = this.synthStep % 16;
    const bar = Math.floor(this.synthStep / 16) % 4;
    this.synthStep++;

    // Chord progression roots (Hz): Am -> F -> C -> G
    const bassRoots = [110.0, 87.31, 130.81, 98.0];
    const leadScale = [
      [440.0, 523.25, 659.25, 783.99], // Am7
      [349.23, 440.0, 523.25, 659.25], // Fmaj7
      [261.63, 329.63, 392.0, 523.25], // C
      [392.0, 493.88, 587.33, 659.25], // G6
    ];
    const rootFreq = bassRoots[bar];

    // 1. Kick drum on 4-on-the-floor (steps 0, 4, 8, 12)
    if (step % 4 === 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(0.75, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // 2. Snare / Clap on steps 4 and 12
    if ((step === 4 || step === 12) && this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.18);
    }

    // 3. Crisp Hi-hat on off-beats (2, 6, 10, 14)
    if (step % 4 === 2 && this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7000;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      noise.start(now);
      noise.stop(now + 0.06);
    }

    // 4. Driving Synthwave 8th-note Bassline
    if (step % 2 === 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootFreq * (step % 4 === 2 ? 1.5 : 1), now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.18);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    // 5. Lush Warm Pad Chord at start of each bar
    if (step === 0) {
      const chord = leadScale[bar];
      chord.slice(0, 3).forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * 0.5, now);
        filter.type = 'lowpass';
        filter.frequency.value = 1200;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 1.9);
      });
    }

    // 6. Melodic Arpeggio Lead
    if (step % 2 === 0 || step === 7 || step === 15) {
      const notes = leadScale[bar];
      const noteFreq = notes[(step + bar) % notes.length];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(noteFreq, now);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  // --- Real-Time Microphone / System Audio Capture ---
  public async toggleMicrophone(): Promise<boolean> {
    if (this.isMicActive) {
      this.stopMicrophone();
      return false;
    } else {
      return await this.startMicrophone();
    }
  }

  public async startMicrophone(): Promise<boolean> {
    try {
      const ctx = this.ensureAudioContext();
      if (!ctx || !this.analyser) return false;

      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.micSource = ctx.createMediaStreamSource(this.micStream);
      this.micSource.connect(this.analyser);

      this.isMicActive = true;
      return true;
    } catch (err) {
      console.warn('[AudioEngine] Could not start microphone / system capture:', err);
      this.isMicActive = false;
      return false;
    }
  }

  public stopMicrophone() {
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    this.isMicActive = false;
  }

  public isMicrophoneActive(): boolean {
    return this.isMicActive;
  }

  public onFrame(listener: (frame: AudioFrame) => void): () => void {
    this.frameListeners.push(listener);
    return () => {
      this.frameListeners = this.frameListeners.filter((l) => l !== listener);
    };
  }

  // --- Real-time Frequency Analysis Loop (throttled to ~20 FPS, silent when idle) ---
  private startLoop() {
    const rawData = new Uint8Array(64);
    let lastEmitTime = 0;
    let wasPlaying = false;

    const tick = (now: number) => {
      this.animId = requestAnimationFrame(tick);

      const playing = this.isPlaying();
      const active = playing || this.isMicActive;

      // Avoid 60fps React re-renders when paused/idle (only emit once on transition to idle)
      if (!active) {
        if (wasPlaying) {
          wasPlaying = false;
          const idleFrame: AudioFrame = {
            spectrum: new Array(64).fill(0.05),
            bassIntensity: 0.12,
            midIntensity: 0.1,
            highIntensity: 0.06,
            isBeat: false,
            bpm: this.bpm,
            rmsLevel: 0.1,
          };
          for (const listener of this.frameListeners) {
            listener(idleFrame);
          }
        }
        return;
      }

      wasPlaying = true;
      if (now - lastEmitTime < 50) return;
      lastEmitTime = now;

      let spectrum = new Array(64).fill(0.05);
      let bass = 0.2;
      let mid = 0.2;
      let high = 0.1;
      let isBeat = false;

      if ((this.isMicActive || (playing && this.useSynthFallback)) && this.analyser) {
        // Real FFT spectrum from Web Audio AnalyserNode (either Synth Engine or Mic)
        this.analyser.getByteFrequencyData(rawData);
        let bSum = 0, mSum = 0, hSum = 0;
        for (let i = 0; i < 64; i++) {
          const val = rawData[i] / 255;
          spectrum[i] = Math.max(0.04, val);
          if (i < 8) bSum += val;
          else if (i < 32) mSum += val;
          else hSum += val;
        }
        bass = Math.min(1.0, (bSum / 8) * 1.45);
        mid = Math.min(1.0, (mSum / 24) * 1.2);
        high = Math.min(1.0, (hSum / 32) * 1.2);
        isBeat = bass > 0.62 && performance.now() - this.lastBeatTime > 260;
        if (isBeat) this.lastBeatTime = performance.now();
      } else if (playing) {
        // Active HTML5 MP3 playback: synthesize responsive harmonic spectrum
        this.phase += 0.08;
        const beatPulse = Math.pow(Math.max(0, Math.sin(this.phase * 2)), 6);
        isBeat = beatPulse > 0.65 && performance.now() - this.lastBeatTime > 260;
        if (isBeat) this.lastBeatTime = performance.now();

        for (let i = 0; i < 64; i++) {
          const freqWave = (Math.sin(this.phase * 1.5 + i * 0.22) + 1) * 0.35;
          const harmonic = i < 10 ? beatPulse * 0.65 : i < 30 ? beatPulse * 0.35 : 0;
          spectrum[i] = Math.min(1.0, Math.max(0.08, freqWave + harmonic));
        }

        bass = Math.min(1.0, 0.45 + beatPulse * 0.55);
        mid = Math.min(1.0, 0.35 + beatPulse * 0.3);
        high = Math.min(1.0, 0.25 + beatPulse * 0.2);
      } else {
        // Idle ambient breathing
        this.phase += 0.03;
        const wave = (Math.sin(this.phase) + 1) * 0.12;
        for (let i = 0; i < 64; i++) {
          spectrum[i] = Math.max(0.04, wave * (1 - i / 80));
        }
        bass = wave;
        mid = wave * 0.8;
        high = wave * 0.5;
      }

      const rms = Math.min(1.0, bass * 0.5 + mid * 0.3 + high * 0.2);

      const frame: AudioFrame = {
        spectrum,
        bassIntensity: bass,
        midIntensity: mid,
        highIntensity: high,
        isBeat,
        bpm: this.bpm,
        rmsLevel: rms,
      };

      for (const listener of this.frameListeners) {
        listener(frame);
      }
    };

    this.animId = requestAnimationFrame(tick);
  }

  public destroy() {
    this.pause();
    this.stopMicrophone();
    if (this.animId) cancelAnimationFrame(this.animId);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const audioEngine = new AudioEngine();
