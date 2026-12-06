import { getSharedAudioContext, safeAudioFreq, safeAudioGain } from '../../core/audio';
class KoiSoundEngine {
  private muted = false;

  setMuted(m: boolean): void {
    this.muted = m;
  }

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    return getSharedAudioContext();
  }

  playDash(powerRatio: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const ratio = Number.isFinite(powerRatio) ? Math.min(1, Math.max(0, powerRatio)) : 0.5;
    osc.frequency.setValueAtTime(safeAudioFreq(190 + ratio * 140, 260), now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playBallHit(speed: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const safeSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 100;
    const intensity = Math.min(1, Math.max(0.2, safeSpeed / 520));
    osc.frequency.setValueAtTime(safeAudioFreq(340 + intensity * 220, 420), now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.06);
    g.gain.setValueAtTime(safeAudioGain(0.04 + intensity * 0.1, 0.001, 0.25), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPocket(isGold: boolean): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isGold ? [523.25, 659.25, 783.99] : [440, 587.33];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  playWaveRipple(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}

export const koiSoundEngine = new KoiSoundEngine();
