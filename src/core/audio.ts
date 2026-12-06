let sharedAudioCtx: AudioContext | null = null;

/**
 * Shared singleton AudioContext across all 70 games (10 Physics Originals + 60 Pack30).
 * Prevents hitting browser hardware AudioContext limits (~6 per tab) and catches
 * sandboxed / autoplay-blocked DOMExceptions safely.
 */
export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      sharedAudioCtx = new AC();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function safeAudioFreq(v: number, fallback = 440): number {
  return Number.isFinite(v) ? Math.min(20000, Math.max(20, v)) : fallback;
}

export function safeAudioGain(v: number, min = 0.0001, max = 1): number {
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
}

export function safeScaleIndex(v: number, len: number): number {
  if (len <= 0) return 0;
  return Number.isFinite(v) ? Math.min(len - 1, Math.max(0, Math.floor(v))) : 0;
}

class ProceduralArcadeAudio {
  private muted = false;

  setMuted(m: boolean): void {
    this.muted = m;
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    return getSharedAudioContext();
  }

  playScore(combo = 1): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const scale = [
      440, 493.88, 554.37, 659.25, 739.99, 880, 987.77, 1108.73, 1318.51, 1479.98,
    ];
    const safeCombo = Number.isFinite(combo) ? Math.floor(combo) : 1;
    const idx = safeScaleIndex(safeCombo - 1, scale.length);
    const freq = safeAudioFreq(scale[idx], 440);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(safeAudioFreq(freq * 1.12, 493), now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.125, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);

    // Add harmonic octave shimmer as combo climbs
    if (safeCombo >= 3) {
      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(safeAudioFreq(freq * 2, 880), now + 0.015);
      shimmer.frequency.exponentialRampToValueAtTime(safeAudioFreq(freq * 2.08, 915), now + 0.14);
      sGain.gain.setValueAtTime(0.001, now + 0.015);
      sGain.gain.linearRampToValueAtTime(0.055, now + 0.03);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      shimmer.connect(sGain);
      sGain.connect(ctx.destination);
      shimmer.start(now + 0.015);
      shimmer.stop(now + 0.17);
    }
  }

  playTap(pitch = 320): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const safePitch = safeAudioFreq(pitch, 320);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(safePitch, now);
    osc.frequency.exponentialRampToValueAtTime(safeAudioFreq(safePitch * 0.65, 208), now + 0.055);
    gain.gain.setValueAtTime(0.095, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.072);
  }

  playParry(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crisp metallic transient click
    const click = ctx.createOscillator();
    const cGain = ctx.createGain();
    click.type = 'square';
    click.frequency.setValueAtTime(2200, now);
    click.frequency.exponentialRampToValueAtTime(780, now + 0.032);
    cGain.gain.setValueAtTime(0.075, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    click.connect(cGain);
    cGain.connect(ctx.destination);
    click.start(now);
    click.stop(now + 0.042);

    // Resonant steel ring
    [760, 1140, 1520].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.014);
      osc.frequency.exponentialRampToValueAtTime(f * 1.24, now + 0.16);
      gain.gain.setValueAtTime(idx === 2 ? 0.055 : 0.1, now + idx * 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.014 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.014);
      osc.stop(now + 0.2);
    });
  }

  playHurt(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sub-bass impact thump
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.2);
    subGain.gain.setValueAtTime(0.18, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.23);

    // Crisp downward crunch
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.21);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playFever(tier = 1): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const mult = tier >= 3 ? 1.25 : tier === 2 ? 1.12 : 1;
    const notes = [523.25, 659.25, 783.99, 1046.5].map((n) => n * mult);
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.048);
      g.gain.setValueAtTime(0.001, now + i * 0.048);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.048 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.048 + 0.24);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.048);
      osc.stop(now + i * 0.048 + 0.25);
    });
  }

  playNewBest(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880, 1174.66, 1479.98];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.065);
      g.gain.setValueAtTime(0.001, now + i * 0.065);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.065 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.3);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.31);
    });
  }

  playFanfare(): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.075);
      g.gain.setValueAtTime(0.11, now + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.25);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.26);
    });
  }
}

export const arcadeAudio = new ProceduralArcadeAudio();
