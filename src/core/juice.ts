let cachedReducedMotion: boolean | null = null;
let reducedMotionListenerAttached = false;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  if (!reducedMotionListenerAttached) {
    reducedMotionListenerAttached = true;
    try {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      cachedReducedMotion = mql.matches;
      const onChange = (e: MediaQueryListEvent) => {
        cachedReducedMotion = e.matches;
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onChange);
      }
    } catch {
      cachedReducedMotion = false;
    }
  }
  return cachedReducedMotion ?? false;
}
