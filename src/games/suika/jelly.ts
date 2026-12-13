import {
  BOX_BOTTOM, BOX_LEFT, BOX_RIGHT, JELLY_STIFFNESS, JELLY_DAMPING, JELLY_MAX_DEFORM,
} from './constants';
import type { FruitBody } from './physics';

// Resolve the previous deformation in the new contact frame. A compression along
// one axis is an expansion at 90 degrees, so the rotation uses twice the angle.
export function injectJellyImpulse(
  body: FruitBody,
  impulse: number,
  angle: number,
  tangentialSpeed = 0,
): void {
  if (!Number.isFinite(impulse) || !Number.isFinite(angle) || !Number.isFinite(tangentialSpeed)) return;
  const delta = 2 * (body.squashAngle - angle);
  const c = Math.cos(delta);
  const s = Math.sin(delta);
  const compression = c * body.squash - s * body.shear;
  const velocity = c * body.squashVel - s * body.shearVel;
  body.shear = s * body.squash + c * body.shear;
  body.shearVel = s * body.squashVel + c * body.shearVel;
  body.squashAngle = angle;
  body.squash = compression;
  body.squashVel = Math.max(-7, Math.min(7, velocity + impulse));
  // Glancing impacts make the top of the fruit sway after its base stops.
  const slip = Math.max(-1, Math.min(1, tangentialSpeed / 270));
  body.shearVel = Math.max(-3, Math.min(3, body.shearVel - slip * impulse * 0.42));
}

export function advanceJelly(b: FruitBody, dt: number): void {
  // Larger fruit respond more slowly. Integrate on the same clock as contacts.
  const rate = 1.16 - b.radius * 0.0046;
  const k = JELLY_STIFFNESS * rate * rate;
  const damping = JELLY_DAMPING * rate;
  const stretch = b.hasSettled ? 0 : Math.min(0.067, Math.max(0, b.vy - 100) * 0.000095);
  b.squashVel -= (k * (b.squash + stretch) + damping * b.squashVel) * dt;
  b.shearVel -= (0.76 * k * b.shear + damping * b.shearVel) * dt;
  b.squash += b.squashVel * dt;
  b.shear += b.shearVel * dt;

  const lengthSq = b.squash ** 2 + b.shear ** 2;
  if (lengthSq > JELLY_MAX_DEFORM ** 2) {
    const scale = JELLY_MAX_DEFORM / Math.sqrt(lengthSq);
    b.squash *= scale;
    b.shear *= scale;
    b.squashVel *= 0.3;
    b.shearVel *= 0.3;
  } else if (lengthSq < 1e-7 && Math.abs(b.squashVel) + Math.abs(b.shearVel) < 0.005) {
    b.squash = b.shear = b.squashVel = b.shearVel = 0;
  }
}

// Area-preserving deformation in world axes. The visual stretch never changes
// collision radii, merge distances or the danger line.
export function fruitPose(b: FruitBody, elapsed: number, reducedMotion: boolean) {
  const strength = reducedMotion ? 0.25 : 1;
  const c = Math.cos(2 * b.squashAngle);
  const s = Math.sin(2 * b.squashAngle);
  const breathing = reducedMotion || !b.hasSettled ? 0 :
    Math.sin(elapsed * 2.35 + b.breathPhase) * 0.006 * Math.max(0, 1 - Math.abs(b.squash) * 20);
  const q = (c * b.squash - s * b.shear) * strength - breathing;
  const u = (s * b.squash + c * b.shear) * strength;
  const norm = 1 / Math.sqrt(1 - q * q - u * u);
  const xx = (1 - q) * norm;
  const xy = -u * norm;
  const yy = (1 + q) * norm;
  const rx = b.radius * Math.hypot(xx, xy);
  const ry = b.radius * Math.hypot(yy, xy);

  // Anchor the compressed edge near a support, fading the offset during rebound.
  const leftGap = b.x - b.radius - BOX_LEFT;
  const rightGap = BOX_RIGHT - b.x - b.radius;
  const floorGap = BOX_BOTTOM - b.y - b.radius;
  const reach = b.radius * 0.32;
  const side = Math.max(0, 1 - leftGap / reach) - Math.max(0, 1 - rightGap / reach);
  const x = Math.max(BOX_LEFT + rx, Math.min(BOX_RIGHT - rx, b.x + (rx - b.radius) * side));
  const y = Math.min(BOX_BOTTOM - ry, b.y + (b.radius - ry) * Math.max(0, 1 - floorGap / reach));
  return { x, y, xx, xy, yy, rx, ry };
}
