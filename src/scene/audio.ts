// Zero-dependency procedural Web Audio synthesizer for tactile networking cues.

class NetworkAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(on: boolean): void {
    this.enabled = on;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.06,
    freqEnd?: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playHop(): void {
    this.tone(420, 0.14, 'triangle', 0.045, 640);
  }

  public playBoost(): void {
    this.tone(240, 0.24, 'sawtooth', 0.025, 580);
    this.tone(480, 0.18, 'sine', 0.035, 760, 0.03);
  }

  public playShield(): void {
    this.tone(520, 0.18, 'sine', 0.045, 780);
    this.tone(780, 0.22, 'triangle', 0.03, 1040, 0.05);
  }

  public playPing(): void {
    this.tone(880, 0.26, 'sine', 0.05, 880);
    this.tone(1320, 0.28, 'sine', 0.03, 1320, 0.09);
  }

  public playAllow(): void {
    this.tone(523.25, 0.16, 'triangle', 0.05, 659.25);
    this.tone(783.99, 0.22, 'sine', 0.04, 783.99, 0.07);
  }

  public playDrop(): void {
    this.tone(190, 0.22, 'sawtooth', 0.04, 85);
    this.tone(120, 0.18, 'square', 0.02, 70, 0.04);
  }

  public playDnsLookup(): void {
    this.tone(659.25, 0.1, 'sine', 0.04);
    this.tone(783.99, 0.1, 'sine', 0.04, undefined, 0.07);
    this.tone(1046.5, 0.18, 'sine', 0.045, undefined, 0.14);
  }

  public playRouteSwitch(): void {
    this.tone(330, 0.12, 'triangle', 0.04, 495);
  }

  public playSuccessChord(): void {
    this.tone(523.25, 0.35, 'triangle', 0.05);
    this.tone(659.25, 0.35, 'triangle', 0.04, undefined, 0.05);
    this.tone(783.99, 0.42, 'sine', 0.045, undefined, 0.1);
    this.tone(1046.5, 0.5, 'sine', 0.04, undefined, 0.16);
  }

  public playShard(): void {
    this.tone(740, 0.12, 'sine', 0.045, 1110);
  }

  public playHit(): void {
    this.tone(160, 0.2, 'sawtooth', 0.045, 65);
  }

  public playLinkToggle(active: boolean): void {
    if (active) {
      this.tone(392, 0.18, 'triangle', 0.045, 587.33);
    } else {
      this.tone(320, 0.25, 'sawtooth', 0.04, 110);
    }
  }

  public playPhaseChange(isReturn: boolean): void {
    if (isReturn) {
      this.tone(660, 0.14, 'triangle', 0.04, 495);
    } else {
      this.tone(440, 0.14, 'triangle', 0.04, 620);
    }
  }

  public playReturnArrival(): void {
    this.tone(587.33, 0.25, 'triangle', 0.045);
    this.tone(739.99, 0.28, 'sine', 0.04, undefined, 0.06);
    this.tone(880, 0.36, 'sine', 0.045, undefined, 0.12);
  }

  public playMissionStep(): void {
    this.tone(783.99, 0.12, 'sine', 0.045);
    this.tone(1046.5, 0.18, 'triangle', 0.04, undefined, 0.06);
  }

  public playMissionComplete(): void {
    this.tone(523.25, 0.28, 'triangle', 0.05);
    this.tone(659.25, 0.28, 'triangle', 0.045, undefined, 0.07);
    this.tone(783.99, 0.32, 'sine', 0.045, undefined, 0.14);
    this.tone(1046.5, 0.45, 'sine', 0.05, undefined, 0.21);
  }
}

export const audioEngine = new NetworkAudioEngine();
