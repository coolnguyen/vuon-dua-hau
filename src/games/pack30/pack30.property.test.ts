import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeAudio } from '../../core/audio';
import { JuiceSystem } from '../../core/juice';
import { createSeededRng } from '../../core/rng';
import { assertAllFinite, makePackInput, stepAtFps } from '../../test/propertyHarness';
import { PACK30_BY_ID, PACK30_GAMES } from './catalog';
import { stepOrbitSpring } from './actionPack';
import { traceSunBeam } from './puzzlePack';
import { computeBallisticPos, pointToSegmentDist } from './strategyPack';
import { stepClayPhysics } from './simPack';
import { simulateIceSlide } from './expansionPackB';
import { countPrismMatches, stepArrowArc } from './expansionPackC';
import { isNotchAligned } from './expansionPackD';
import { stepGliderLift } from './expansionPackF';
import { PACK_H, PACK_W } from './types';

arcadeAudio.setMuted(true);

test('All 60 Pack30 games survive adversarial dt, OOB/NaN pointer fuzzing, and post-gameover immutability', () => {
  const badDts = [0, -0.5, Number.NaN, Infinity, -Infinity, 5.0];

  for (const g of PACK30_GAMES) {
    const s = g.init(createSeededRng(1000 + g.number));
    const juice = new JuiceSystem(true);

    // 1. Adversarial dt + NaN / OOB pointer coordinates
    for (const badDt of badDts) {
      g.step(
        s,
        badDt,
        makePackInput({
          pointerX: Number.NaN,
          pointerY: Infinity,
          pointerDown: true,
          justClicked: true,
          keys: new Set(['ArrowLeft', 'ArrowRight', 'Space']),
          justPressed: new Set(['Space', 'Digit1', 'ArrowUp']),
        }),
        juice,
        arcadeAudio,
      );
      g.step(
        s,
        1 / 60,
        makePackInput({
          pointerX: -9999,
          pointerY: 9999,
          pointerDown: true,
          justClicked: true,
        }),
        juice,
        arcadeAudio,
      );
    }

    assertAllFinite(s, `${g.id}-adversarial`);
    const hud = g.getHud(s);
    assertAllFinite(hud, `${g.id}-hud-adversarial`);
    assert.ok(hud.score >= 0, `${g.id} negative score: ${hud.score}`);
    assert.ok(hud.lives >= 0, `${g.id} negative lives: ${hud.lives}`);
    assert.ok(hud.combo >= 0, `${g.id} negative combo: ${hud.combo}`);

    // 2. Post-gameover immutability
    s.over = true;
    s.overReason = 'Kết thúc kiểm thử';
    const frozenScore = s.score;
    const frozenLives = s.lives;
    for (let i = 0; i < 15; i++) {
      g.step(
        s,
        1 / 60,
        makePackInput({
          justClicked: true,
          pointerDown: true,
          keys: new Set(['Space', 'ArrowRight']),
          justPressed: new Set(['Space', 'Digit1', 'Enter']),
        }),
        juice,
        arcadeAudio,
      );
    }
    assert.equal(s.over, true, `${g.id} resurrected after s.over=true`);
    assert.equal(s.score, frozenScore, `${g.id} mutated score after gameover`);
    assert.equal(s.lives, frozenLives, `${g.id} mutated lives after gameover`);
  }
});

test('All 60 Pack30 games remain finite and bounded across 20fps, 60fps, and 240fps simulations', () => {
  for (const fps of [20, 60, 240]) {
    for (const g of PACK30_GAMES) {
      const s = g.init(createSeededRng(7000 + g.number));
      const juice = new JuiceSystem(true);
      stepAtFps(1.0, fps, (dt, idx) => {
        if (s.over) return false;
        const inp = makePackInput({
          justPressed: idx === 5 ? new Set(['Space', 'ArrowRight']) : new Set(),
          justClicked: idx === 10,
          pointerX: PACK_W * 0.55,
          pointerY: PACK_H * 0.48,
        });
        g.step(s, dt, inp, juice, arcadeAudio);
      });
      assertAllFinite(s, `${g.id}-${fps}fps`);
      const hud = g.getHud(s);
      assert.ok(Number.isFinite(hud.score) && hud.score >= 0);
      assert.ok(Number.isFinite(hud.lives) && hud.lives >= 0);
    }
  }
});

test('Exported Pack30 pure math & physics helpers satisfy analytical bounds and edge-value safety', () => {
  // 1. stepOrbitSpring: unconditionally stable at 5fps (dt=0.2) and handles NaN/dt<=0
  let r = 68;
  let vel = 0;
  for (let i = 0; i < 20; i++) {
    const next = stepOrbitSpring(r, vel, 160, 0.2);
    r = next.r;
    vel = next.vel;
  }
  assert.ok(Math.abs(r - 160) < 0.5, `Orbit spring failed to converge at 5fps: r=${r}`);
  assertAllFinite(stepOrbitSpring(Number.NaN, Infinity, 120, -1), 'orbitSpring-bad');

  // 2. traceSunBeam: handles malformed grids and OOB entryRow safely
  assert.equal(traceSunBeam([], 0, 0).solved, false);
  assert.equal(traceSunBeam([[]], -1, 0).solved, false);
  assert.equal(traceSunBeam([[]], Number.NaN, 0).solved, false);

  // 3. stepClayPhysics: handles bad inputs, clamps radius [26, 116], damps rebound
  const clay = [70, 70, 70, 70, 70];
  const clayVel = [0, 0, 0, 0, 0];
  stepClayPhysics(clay, clayVel, 2, 5000, 0.1);
  stepClayPhysics(clay, clayVel, 99, Number.NaN, -1);
  assertAllFinite({ clay, clayVel }, 'clay');
  for (const c of clay) {
    assert.ok(c >= 26 && c <= 116, `Clay radius out of bounds: ${c}`);
  }

  // 4. stepGliderLift: clamps vy [-240, 260] and guards NaN/dt<=0
  const glBad = stepGliderLift(Number.NaN, true, Infinity, -0.5);
  assertAllFinite(glBad, 'glider-bad');
  assert.ok(glBad.vy >= -240 && glBad.vy <= 260);
  const glUp = stepGliderLift(0, true, 100, 0.5);
  assert.ok(glUp.vy < 0 && glUp.vy >= -240);

  // 5. isNotchAligned wrap-around symmetry near -pi/2 (12 o'clock) and +3pi/2
  assert.equal(isNotchAligned(-Math.PI / 2 + 0.1, 0.28), true);
  assert.equal(isNotchAligned((Math.PI * 3) / 2 - 0.1, 0.28), true);
  assert.equal(isNotchAligned(Math.PI / 2, 0.28), false);

  // 6. pointToSegmentDist degenerate zero-length segment & exact perpendicular distance
  assert.equal(pointToSegmentDist(3, 4, 0, 0, 0, 0), 5);
  assert.equal(pointToSegmentDist(5, 3, 0, 0, 10, 0), 3);

  // 7. computeBallisticPos exact parabolic arc + quadratic wind drift identity
  const pos = computeBallisticPos(10, 20, 110, 20, 0.5, 1.0, 20, 0);
  assert.ok(Math.abs(pos.groundX - 65) < 1e-9);
  assert.ok(Math.abs(pos.height - 36) < 1e-9);
  assert.ok(Math.abs(pos.y - (20 - 36)) < 1e-9);

  // 8. stepArrowArc & simulateIceSlide
  assertAllFinite(stepArrowArc(0, 0, 100, -100, 1 / 60), 'arrowArc');
  const slide = simulateIceSlide(
    [
      [0, 0, 1],
      [0, 3, 0],
      [0, 0, 0],
    ],
    0,
    0,
    1,
    0,
  );
  assert.equal(slide.endX, 1);
  assert.equal(slide.fellInHole, false);
});

test('Targeted Track-A regressions across fixed Pack30 games (#5, #14, #18, #28, #29, #37, #40, #42, #51, #52, #54, #56, #60)', () => {
  const juice = new JuiceSystem(true);

  // #5 mirror-shield: keyboard aim rotates shieldAngle and doesn't snap back when pointer is idle
  {
    const g = PACK30_BY_ID['mirror-shield'];
    const s = g.init(createSeededRng(5)) as any;
    const initialAngle = s.shieldAngle;
    g.step(s, 0.1, makePackInput({ keys: new Set(['ArrowRight']) }), juice, arcadeAudio);
    const afterKey = s.shieldAngle;
    assert.notEqual(afterKey, initialAngle, '#5 keyboard aim must rotate shieldAngle');
    // Subsequent idle frame with unchanged pointer must preserve keyboard shieldAngle
    g.step(s, 0.05, makePackInput(), juice, arcadeAudio);
    assert.ok(
      Math.abs(s.shieldAngle - afterKey) < 1e-6,
      `#5 shieldAngle snapped back after idle pointer: ${s.shieldAngle} vs ${afterKey}`,
    );
  }

  // #14 firefly-fence: collinear 3-stake triangle rejects zero-area enclosure
  {
    const g = PACK30_BY_ID['firefly-fence'];
    const s = g.init(createSeededRng(14)) as any;
    s.stakes = [
      { x: 100, y: 200 },
      { x: 200, y: 200 },
    ];
    s.moths = [{ id: 1, x: 150, y: 200, vx: 0, vy: 0 }];
    const scoreBefore = s.score;
    g.step(
      s,
      1 / 60,
      makePackInput({ justClicked: true, pointerX: 300, pointerY: 200 }),
      juice,
      arcadeAudio,
    );
    assert.equal(s.score, scoreBefore, '#14 collinear fence must not score enclosed moths');
  }

  // #18 dragon-boat: boost points preserved alongside distance score
  {
    const g = PACK30_BY_ID['dragon-boat'];
    const s = g.init(createSeededRng(18)) as any;
    s.score = 100;
    s.lastDistScore = 0;
    s.distance = 25; // yields +50 distance delta
    g.step(s, 1 / 60, makePackInput(), juice, arcadeAudio);
    assert.ok(s.score >= 150, `#18 distance update overwrote boost score: ${s.score}`);
  }

  // #28 pond-balance: RK2 midpoint stays positive/finite & balanceStreak resets on collapse
  {
    const g = PACK30_BY_ID['pond-balance'];
    const s = g.init(createSeededRng(28)) as any;
    s.balanceStreak = 8;
    s.combo = 3;
    s.algae = 0.2; // triggers ecosystem collapse (<= 1)
    s.fish = 50;
    s.cranes = 50;
    g.step(s, 1 / 60, makePackInput(), juice, arcadeAudio);
    assert.equal(s.balanceStreak, 0, '#28 balanceStreak must reset on species collapse');
    assert.equal(s.combo, 0, '#28 combo must reset on species collapse');
    assert.ok(s.algae >= 0 && s.fish >= 0 && s.cranes >= 0);
  }

  // #29 crossroad-flow: jammed road-rage car never scores +35 or increments crossed
  {
    const g = PACK30_BY_ID['crossroad-flow'];
    const s = g.init(createSeededRng(29)) as any;
    s.greenDir = 'EW';
    s.cars = [
      {
        id: 1,
        dir: 'N',
        x: 280,
        y: 265,
        speed: 95,
        wait: 7.45,
        passed: false,
        color: '#F59E0B',
      },
    ];
    s.spawnTimer = 99;
    const crossedBefore = s.crossed;
    const scoreBefore = s.score;
    g.step(s, 0.1, makePackInput(), juice, arcadeAudio);
    assert.equal(s.crossed, crossedBefore, '#29 road-rage car must not increment crossed');
    assert.equal(s.score, scoreBefore, '#29 road-rage car must not score +35');
  }

  // #37 ice-slide-crypt: sliding onto a thin-ice cell keeps resting tile intact until sliding off
  {
    const g = PACK30_BY_ID['ice-slide-crypt'];
    const s = g.init(createSeededRng(37)) as any;
    s.grid = [
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0],
      [0, 2, 2, 1, 0, 0],
    ];
    s.px = 0;
    s.py = 5;
    s.vpx = 0;
    s.vpy = 5;
    s.goalX = 5;
    s.goalY = 0;
    s.shards = [];
    g.step(s, 1 / 60, makePackInput({ justPressed: new Set(['ArrowRight']) }), juice, arcadeAudio);
    assert.equal(s.px, 2);
    assert.equal(s.grid[5][1], 3, '#37 traversed thin-ice cell must shatter into hole');
    assert.equal(s.grid[5][2], 2, '#37 resting thin-ice cell must stay intact until leaving');
  }

  // #40 golden-bakery: prog=1.0327 pulls as golden crisp (not raw dough) and >=1.05 burns
  {
    const g = PACK30_BY_ID['golden-bakery'];
    const s = g.init(createSeededRng(40)) as any;
    s.ovens[0].state = 'baking';
    s.ovens[0].prog = 1.03;
    const scoreBefore = s.score;
    const livesBefore = s.lives;
    g.step(s, 0.01, makePackInput({ justPressed: new Set(['Digit1']) }), juice, arcadeAudio);
    assert.ok(s.score > scoreBefore, '#40 prog=1.0327 must score as golden crisp');
    assert.equal(s.lives, livesBefore, '#40 prog=1.0327 must not deduct life');
  }

  // #42 prism-shift: clean initial grid across 100 seeds (0 pre-existing matches)
  {
    const g = PACK30_BY_ID['prism-shift'];
    for (let seed = 1; seed <= 100; seed++) {
      const s = g.init(createSeededRng(seed)) as any;
      assert.equal(
        countPrismMatches(s.grid).length,
        0,
        `#42 seed ${seed} started with pre-existing match`,
      );
    }
  }

  // #51 kite-duel: keyboard dash uses held direction (e.g. ArrowLeft -> vx < 0)
  {
    const g = PACK30_BY_ID['kite-duel'];
    const s = g.init(createSeededRng(51)) as any;
    s.dashCooldown = 0;
    s.vx = 0;
    s.vy = 0;
    g.step(
      s,
      1 / 60,
      makePackInput({
        keys: new Set(['ArrowLeft']),
        justPressed: new Set(['Space']),
      }),
      juice,
      arcadeAudio,
    );
    assert.ok(s.vx < -100, `#51 left keyboard dash should accelerate leftward, got vx=${s.vx}`);
  }

  // #52 mosaic-mirror: HUD reports lives === 0 when timer === 0
  {
    const g = PACK30_BY_ID['mosaic-mirror'];
    const s = g.init(createSeededRng(52)) as any;
    s.timer = 0;
    assert.equal(g.getHud(s).lives, 0, '#52 HUD lives must be 0 when timer is 0');
  }

  // #54 silk-ribbon-dance: simultaneous key + click in same lane triggers once without combo break
  {
    const g = PACK30_BY_ID['silk-ribbon-dance'];
    const s = g.init(createSeededRng(54)) as any;
    s.notes = [{ lane: 0, y: 360, hit: false, missed: false }];
    s.spawnTimer = 99;
    s.combo = 4;
    const lane0X = 110 + 0 * 112;
    g.step(
      s,
      1 / 60,
      makePackInput({
        justPressed: new Set(['KeyD']),
        justClicked: true,
        pointerX: lane0X,
        pointerY: 360,
      }),
      juice,
      arcadeAudio,
    );
    assert.equal(s.combo, 5, '#54 duplicate key+click in same lane must not trigger phantom miss');
  }

  // #56 pho-express: back customer leaving does not clear front customer's active bowl
  {
    const g = PACK30_BY_ID['pho-express'];
    const s = g.init(createSeededRng(56)) as any;
    s.orders = [
      { id: 1, name: 'Phở Tái', recipe: [0, 1, 3], patience: 15, maxPatience: 15 },
      { id: 2, name: 'Phở Gà', recipe: [0, 2, 3], patience: 0.01, maxPatience: 15 },
    ];
    s.bowl = [0, 1];
    s.spawnTimer = 99;
    g.step(s, 0.05, makePackInput(), juice, arcadeAudio);
    assert.deepEqual(s.bowl, [0, 1], '#56 back customer leaving must preserve front bowl');
  }

  // #60 phoenix-ascent: 60Hz stepping accumulates altitude score > 0 over 1 second
  {
    const g = PACK30_BY_ID['phoenix-ascent'];
    const s = g.init(createSeededRng(60)) as any;
    s.items = [];
    s.spawnTimer = 99;
    stepAtFps(1.0, 60, (dt) => {
      g.step(s, dt, makePackInput(), juice, arcadeAudio);
    });
    assert.ok(s.score >= 10, `#60 60Hz altitude score should be >= 10 after 1s, got ${s.score}`);
  }
});
