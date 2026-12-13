let sharedAudioCtx: AudioContext | null = null;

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
