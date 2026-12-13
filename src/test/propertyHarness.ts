import assert from 'node:assert/strict';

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
