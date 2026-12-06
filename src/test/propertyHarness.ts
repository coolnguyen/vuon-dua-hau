import assert from 'node:assert/strict';
import type { Pack30Input } from '../games/pack30/types';
import { PACK_H, PACK_W } from '../games/pack30/types';

/**
 * Recursively verifies that every number reachable in an object graph is finite
 * (rejects NaN, +Infinity, and -Infinity) with cycle protection.
 */
export function assertAllFinite(value: unknown, path = 'root', seen = new WeakSet<object>()): void {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `Non-finite number at ${path}: ${String(value)}`);
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertAllFinite(value[i], `${path}[${i}]`, seen);
    }
    return;
  }
  if (value instanceof Set) {
    let idx = 0;
    for (const item of value) {
      assertAllFinite(item, `${path}.set[${idx++}]`, seen);
    }
    return;
  }
  if (value instanceof Map) {
    for (const [k, v] of value.entries()) {
      assertAllFinite(k, `${path}.mapKey(${String(k)})`, seen);
      assertAllFinite(v, `${path}.map[${String(k)}]`, seen);
    }
    return;
  }
  for (const [key, prop] of Object.entries(value)) {
    if (typeof prop === 'function') continue;
    assertAllFinite(prop, `${path}.${key}`, seen);
  }
}

export function makePackInput(overrides: Partial<Pack30Input> = {}): Pack30Input {
  return {
    keys: overrides.keys ?? new Set<string>(),
    justPressed: overrides.justPressed ?? new Set<string>(),
    pointerX: overrides.pointerX ?? PACK_W / 2,
    pointerY: overrides.pointerY ?? PACK_H / 2,
    pointerDown: overrides.pointerDown ?? false,
    justClicked: overrides.justClicked ?? false,
  };
}

/**
 * Steps a callback across `totalSeconds` at the specified frame rate.
 */
export function stepAtFps(
  totalSeconds: number,
  fps: number,
  fn: (dt: number, stepIndex: number) => boolean | void,
): number {
  const dt = 1 / fps;
  const totalSteps = Math.max(1, Math.round(totalSeconds * fps));
  let executed = 0;
  for (let i = 0; i < totalSteps; i++) {
    executed++;
    if (fn(dt, i) === false) break;
  }
  return executed;
}

/**
 * Installs a lightweight in-memory `window.localStorage` mock for Node test runs
 * and returns a restore function.
 */
export function installMockLocalStorage(): {
  store: Map<string, string>;
  restore: () => void;
} {
  const store = new Map<string, string>();
  const localStorageMock = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
  };

  const g = globalThis as unknown as { window?: Record<string, unknown> };
  const hadWindow = 'window' in g && g.window !== undefined;
  const prevWindow = g.window;
  const prevStorage = prevWindow ? prevWindow.localStorage : undefined;

  if (hadWindow && prevWindow) {
    prevWindow.localStorage = localStorageMock;
  } else {
    g.window = { localStorage: localStorageMock };
  }

  return {
    store,
    restore() {
      if (hadWindow && prevWindow) {
        if (prevStorage === undefined) {
          delete prevWindow.localStorage;
        } else {
          prevWindow.localStorage = prevStorage;
        }
      } else {
        delete g.window;
      }
    },
  };
}
