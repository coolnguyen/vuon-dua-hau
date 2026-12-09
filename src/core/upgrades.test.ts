import { ARCADE_COLLECTION_VERSION, computeArcadeMasterySummary } from './progression';
import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeAudio, getSharedAudioContext } from './audio';
import {
  exportProgressBackup,
  getDailySpotlightPair,
  importProgressBackup,
  isValidPlayableGameId,
} from './backup';
import { ensureReadableTextHex, getContrastRatio, getContrastTextHex, getRelativeLuminance, MEDAL_TIERS } from './progression';
import { PACK30_GAMES } from '../games/pack30/catalog';
import { soundEngine } from '../games/lantern/audio';
import { loadRecord } from '../games/lantern/storage';
import { suikaSoundEngine } from '../games/suika/audio';
import { loadSuikaRecord } from '../games/suika/storage';
import { stoneSoundEngine } from '../games/stones/audio';
import { koiSoundEngine } from '../games/koi/audio';
import { kiteSoundEngine } from '../games/kite/audio';
import { slingshotSoundEngine } from '../games/slingshot/audio';
import { bridgeSoundEngine } from '../games/bridge/audio';
import { labyrinthSoundEngine } from '../games/labyrinth/audio';
import { gearsSoundEngine } from '../games/gears/audio';
import { fireworksSoundEngine } from '../games/fireworks/audio';
import { JuiceSystem, MAX_JUICE_PARTICLES } from './juice';
import { normalizeViText } from './storage';
import {
  BRIDGE_Y,
  createBridgeWorld,
  stepBridgeWorld,
} from '../games/bridge/physics';
import {
  createFireworksWorld,
  launchMortarShell,
  stepFireworksWorld,
} from '../games/fireworks/physics';
import { createGearsWorld, stepGearsWorld } from '../games/gears/physics';
import { createKoiWorld, getKoiBall, predictKoiShot } from '../games/koi/physics';
import { createLabyrinthWorld, stepLabyrinthWorld } from '../games/labyrinth/physics';
import {
  createSlingshotWorld,
  GROUND_Y,
  stepSlingshotWorld,
} from '../games/slingshot/physics';
import {
  computeFeverState,
  evaluateRunOutcome,
  getMedalTier,
  getNextMedalInfo,
} from './progression';
import { createGameRng } from './rng';
import { parryBladeGame, stepOrbitSpring } from '../games/pack30/actionPack';
import { findRuneMatches, lightningHarvesterGame } from '../games/pack30/expansionPackA';
import { arcanaSpireGame, goldenBakeryGame, simulateIceSlide } from '../games/pack30/expansionPackB';
import { countPrismMatches, stepArrowArc } from '../games/pack30/expansionPackC';
import { isNotchAligned } from '../games/pack30/expansionPackD';
import { countMirrorMatches } from '../games/pack30/expansionPackE';
import { stepGliderLift } from '../games/pack30/expansionPackF';
import { traceSunBeam } from '../games/pack30/puzzlePack';
import { computeBallisticPos, pointToSegmentDist, resonanceTowersGame } from '../games/pack30/strategyPack';
import { computeForgeStrike, computeMonsterStep, oneStepDungeonGame } from '../games/pack30/roguelikePack';
import { gravityRooftopsGame } from '../games/pack30/rhythmPack';
import { stepClayPhysics } from '../games/pack30/simPack';

test('normalizeViText strips Vietnamese diacritics and đ/Đ reliably', () => {
  assert.equal(normalizeViText('Vườn Dưa Hấu'), 'vuon dua hau');
  assert.equal(normalizeViText('Đèn Lồng Rừng Tre'), 'den long rung tre');
  assert.equal(normalizeViText('  Nhịp Kiếm   Phản Đòn  '), 'nhip kiem phan don');
  assert.equal(normalizeViText('Gương Khúc Xạ Nhật Quang'), 'guong khuc xa nhat quang');
});

test('JuiceSystem pools particles up to MAX_JUICE_PARTICLES and decays trauma² shake cleanly', () => {
  const juice = new JuiceSystem(false);
  for (let i = 0; i < 40; i++) {
    juice.burst(100, 100, '#FFD166', 20);
  }
  assert.equal(juice.particleCount, MAX_JUICE_PARTICLES);

  juice.addShake(18);
  assert.ok(juice.trauma > 0.99);
  const initialMag = juice.shakeMag;
  for (let i = 0; i < 60; i++) juice.tick(1 / 60);
  assert.ok(juice.shakeMag < initialMag);
  assert.equal(juice.particleCount, 0);

  const reduced = new JuiceSystem(true);
  reduced.addShake(18);
  assert.ok(reduced.shakeMag < initialMag * 0.25);
});

test('predictKoiShot analytically computes swept-circle orb impact and cushion bank reflection', () => {
  const world = createKoiWorld(1);
  const koi = getKoiBall(world);
  // Aim straight up at the first lotus orb directly above Koi
  const previewHit = predictKoiShot(world, -Math.PI / 2, 0.95);
  assert.equal(previewHit.hitKind, 'ball');
  assert.ok(previewHit.contactY < koi.y);
  assert.ok(previewHit.targetDirY < -0.9, 'head-on vertical strike should drive target upward');

  // Aim straight left at the wooden cushion bank
  const previewBank = predictKoiShot(world, Math.PI, 0.95);
  assert.equal(previewBank.hitKind, 'bank');
  assert.ok(previewBank.targetDirX > 0.95, 'left cushion bank should reflect rightward');
});

test('labyrinth substepped physics prevents high-speed marble from tunneling through thin interior walls', () => {
  const world = createLabyrinthWorld(1);
  // Wall 0 is at y=136..152, x=22..342. Place ball just above it moving downward at max speed.
  world.ballX = 120;
  world.ballY = 122;
  world.ballVx = 0;
  world.ballVy = 340;
  for (let i = 0; i < 15; i++) {
    stepLabyrinthWorld(world, 0.033, 0, 1);
  }
  assert.ok(world.ballY <= 136 - 11.5, `marble should stay above wall (y=${world.ballY})`);
});

test('slingshot domino transfer pushes and crushes adjacent jar on horizontal block collision', () => {
  const world = createSlingshotWorld(1);
  world.phase = 'flying';
  world.blocks = [
    {
      id: 1,
      kind: 'wood',
      x: 340,
      y: GROUND_Y - 60,
      w: 18,
      h: 60,
      vx: 220,
      vy: 0,
      hp: 2,
      maxHp: 2,
      destroyed: false,
    },
    {
      id: 2,
      kind: 'jar',
      x: 360,
      y: GROUND_Y - 30,
      w: 26,
      h: 30,
      vx: 0,
      vy: 0,
      hp: 1,
      maxHp: 1,
      destroyed: false,
    },
  ];
  let broken = 0;
  for (let i = 0; i < 10; i++) {
    const ev = stepSlingshotWorld(world, 0.016);
    broken += ev.jarBroken;
  }
  assert.ok(broken >= 1, 'sliding wood pillar should crush adjacent jar via domino impulse');
});

test('gears substepped physics resolves elastic marble-to-marble collisions', () => {
  const world = createGearsWorld();
  world.gears = []; // isolate marble-marble collision
  world.marbles = [
    { id: 1, kind: 'silver', x: 200, y: 120, vx: 120, vy: 0, radius: 11 },
    { id: 2, kind: 'gold', x: 225, y: 120, vx: -120, vy: 0, radius: 12 },
  ];
  for (let i = 0; i < 8; i++) {
    stepGearsWorld(world, 0.016, () => 0.5);
  }
  assert.ok(world.marbles[0].vx < 0, 'left marble should rebound leftward');
  assert.ok(world.marbles[1].vx > 0, 'right marble should rebound rightward');
});

test('bridge continuous swept collision catches fast-falling pearl and clinks mid-air pearls', () => {
  const world = createBridgeWorld();
  world.bridgeX = 260;
  world.bridgeTargetX = 260;
  world.pearls = [
    { id: 1, kind: 'jade', x: 260, y: BRIDGE_Y - 18, vx: 0, vy: 900, radius: 13, bounces: 0 },
  ];
  const ev = stepBridgeWorld(world, 0.033, 0, () => 0.5);
  assert.equal(ev.bounced, true);
  assert.ok(world.pearls[0].vy < 0, 'fast pearl should bounce upward cleanly');

  // Mid-air clink test
  world.pearls = [
    { id: 2, kind: 'jade', x: 200, y: 200, vx: 100, vy: 0, radius: 13, bounces: 1 },
    { id: 3, kind: 'jade', x: 224, y: 200, vx: -100, vy: 0, radius: 13, bounces: 1 },
  ];
  stepBridgeWorld(world, 0.016, 0, () => 0.5);
  assert.ok(world.pearls[0].vx < 0 && world.pearls[1].vx > 0, 'colliding pearls should bounce apart');
});

test('fireworks mortar shell follows parabolic gravity arc and detonates at target', () => {
  const world = createFireworksWorld(1, 0, 0, () => 0.5);
  world.pods = [];
  const launched = launchMortarShell(world, 180, 140);
  assert.equal(launched, true);
  const initialVy = world.shells[0].vy;
  stepFireworksWorld(world, 0.02, () => 0.5);
  assert.ok(world.shells[0].vy > initialVy, 'gravity should curve shell trajectory downward');

  let bursts = 0;
  for (let i = 0; i < 60; i++) {
    bursts += stepFireworksWorld(world, 0.02, () => 0.5).bursts;
  }
  assert.ok(bursts >= 1, 'parabolic mortar shell should detonate upon reaching apex');
});

test('traceSunBeam accurately traces multi-bounce 4-mirror S-curve path to exit', () => {
  // Entry row 0 -> (0,1) '\' down -> (2,1) '\' right -> (2,3) '\' down -> (4,3) '\' right -> exits at row 4
  const grid = [
    [0, 2, 0, 0, 0],
    [0, 0, 0, 0, 0],
    [0, 2, 0, 2, 0],
    [0, 0, 0, 0, 0],
    [0, 0, 0, 2, 0],
  ] as (0 | 1 | 2 | 3)[][];
  const res = traceSunBeam(grid, 0, 4);
  assert.equal(res.solved, true);
  assert.equal(res.looped, false);
  assert.ok(res.path.length >= 9, '4-mirror S-curve should trace every corridor cell cleanly');
});

test('pointToSegmentDist computes exact Euclidean distance to resonance laser beam', () => {
  assert.equal(pointToSegmentDist(50, 100, 0, 100, 100, 100), 0);
  assert.equal(pointToSegmentDist(50, 112, 0, 100, 100, 100), 12);
  assert.equal(pointToSegmentDist(103, 104, 0, 100, 100, 100), 5);
});

test('computeMonsterStep uses BFS to route around occupied ally tiles', () => {
  // Monster at (0,2), player at (3,2), another monster blocking (1,2)
  const occupied = new Set<string>(['1,2']);
  const [nx, ny] = computeMonsterStep(0, 2, 3, 2, occupied, 5);
  assert.equal(Math.abs(nx - 0) + Math.abs(ny - 2), 1);
  assert.notEqual(`${nx},${ny}`, '1,2', 'monster must detour around occupied tile');
});

test('progression Fever tiers, medal milestones, and near-miss hooks work accurately', () => {
  assert.equal(computeFeverState(0).tier, 0);
  assert.equal(computeFeverState(4).multiplier, 1);
  assert.equal(computeFeverState(5).tier, 1);
  assert.equal(computeFeverState(5).multiplier, 1.5);
  assert.equal(computeFeverState(10).tier, 2);
  assert.equal(computeFeverState(10).multiplier, 2);
  assert.equal(computeFeverState(15).tier, 3);
  assert.equal(computeFeverState(18).multiplier, 3);

  assert.equal(getMedalTier(199), 'none');
  assert.equal(getMedalTier(200), 'bronze');
  assert.equal(getMedalTier(600), 'silver');
  assert.equal(getMedalTier(1400), 'gold');
  assert.equal(getMedalTier(2800), 'diamond');

  const nextSilver = getNextMedalInfo(400);
  assert.equal(nextSilver.current, 'bronze');
  assert.equal(nextSilver.next?.tier, 'silver');
  assert.equal(nextSilver.remaining, 200);
  assert.equal(nextSilver.progress, 0.5);

  const nearBest = evaluateRunOutcome(960, 1000);
  assert.equal(nearBest.isNewBest, false);
  assert.equal(nearBest.grade, 'A');
  assert.ok(nearBest.nearMissText?.includes('phá kỷ lục'));

  const newRecord = evaluateRunOutcome(1450, 1200);
  assert.equal(newRecord.isNewBest, true);
  assert.equal(newRecord.medal, 'gold');
  assert.equal(newRecord.grade, 'S');
});

test('gravityRooftopsGame awards combo and points for Star Gems and clean obstacle dodges', () => {
  const s = gravityRooftopsGame.init(createGameRng('gravity-rooftops', false));
  const juice = new JuiceSystem(false);
  // Place a gem right on the runner and an obstacle just passing behind the runner
  s.gems = [{ id: 99, x: 118, y: s.py }];
  s.obs = [{ id: 100, x: 60, top: true, w: 28, h: 40, passed: false }];
  gravityRooftopsGame.step(
    s,
    1 / 60,
    {
      keys: new Set(),
      justPressed: new Set(),
      pointerX: 0,
      pointerY: 0,
      pointerDown: false,
      justClicked: false,
    },
    juice,
    arcadeAudio,
  );
  assert.equal(s.gems.length, 0, 'runner should collect overlapping Star Gem');
  assert.equal(s.combo, 2, 'collecting gem + clean obstacle pass should build combo to 2');
  assert.ok(s.score >= 80, `expected combined gem + dodge score >= 80, got ${s.score}`);
});

test('JuiceSystem.sparkBurst emits velocity-aligned spark particles and compacts on decay', () => {
  const juice = new JuiceSystem(false);
  juice.sparkBurst(200, 180, '#FDE047', 16, 260, 120);
  assert.equal(juice.particleCount, 16);
  for (let i = 0; i < 60; i++) juice.tick(1 / 60);
  assert.equal(juice.particleCount, 0);
});

test('parryBladeGame handles 2-hit Shuriken clash and Space Moonlight Iaido Burst', () => {
  const s = parryBladeGame.init(createGameRng('parry-blade', false));
  const juice = new JuiceSystem(false);
  const emptyInput = {
    keys: new Set<string>(),
    justPressed: new Set<string>(),
    pointerX: 0,
    pointerY: 0,
    pointerDown: false,
    justClicked: false,
  };

  // Place a 2-hit Shuriken directly inside the parry ring from the Right (dir=1)
  s.darts = [
    {
      id: 77,
      dir: 1,
      dist: 62,
      speed: 140,
      gold: false,
      kind: 'shuriken',
      hitsLeft: 2,
      reflected: false,
      spin: 0,
    },
  ];
  parryBladeGame.step(
    s,
    1 / 60,
    { ...emptyInput, justPressed: new Set(['ArrowRight']) },
    juice,
    arcadeAudio,
  );
  assert.equal(s.darts[0].hitsLeft, 1, 'first Shuriken clash should decrement hitsLeft to 1');
  assert.equal(s.darts[0].reflected, false, 'Shuriken should bounce back for second clash before reflecting');
  assert.ok(s.darts[0].dist >= 150, 'Shuriken should be knocked outward on first clash');

  // Test Moonlight Iaido Burst ([Space]) when Focus == 100
  s.focus = 100;
  s.darts.push({
    id: 78,
    dir: 0,
    dist: 140,
    speed: 130,
    gold: false,
    kind: 'kunai',
    hitsLeft: 1,
    reflected: false,
    spin: 0,
  });
  parryBladeGame.step(
    s,
    1 / 60,
    { ...emptyInput, justPressed: new Set(['Space']) },
    juice,
    arcadeAudio,
  );
  assert.equal(s.focus, 0, 'Iaido Burst should consume Focus meter');
  assert.ok(s.darts.every((d) => d.reflected), 'Iaido Burst should reflect all incoming darts');
  assert.ok(s.score >= 280, `Iaido Burst should award big bonus score, got ${s.score}`);
});

test('resonanceTowersGame builds a Lv1 tower and upgrades it to Lv2 on second click', () => {
  const s = resonanceTowersGame.init(createGameRng('resonance-towers', false));
  const juice = new JuiceSystem(false);
  s.gold = 100;
  const slot0 = s.slots[0];
  const clickSlot = {
    keys: new Set<string>(),
    justPressed: new Set<string>(),
    pointerX: slot0.x,
    pointerY: slot0.y,
    pointerDown: false,
    justClicked: true,
  };

  resonanceTowersGame.step(s, 1 / 60, clickSlot, juice, arcadeAudio);
  assert.equal(s.towers.length, 1);
  assert.equal(s.towers[0].level, 1);
  assert.equal(s.gold, 65);

  resonanceTowersGame.step(s, 1 / 60, clickSlot, juice, arcadeAudio);
  assert.equal(s.towers[0].level, 2, 'clicking existing Lv1 tower with >=45g should upgrade to Lv2');
  assert.equal(s.gold, 20);
});

test('oneStepDungeonGame alternating spike traps impale chasing Boss Knights on odd turns', () => {
  const s = oneStepDungeonGame.init(createGameRng('one-step-dungeon', false));
  const juice = new JuiceSystem(false);
  s.px = 2;
  s.py = 3;
  s.vpx = 2;
  s.vpy = 3;
  s.turnCount = 0; // Next move -> turnCount = 1 -> trapsActive = true
  s.items = [];
  s.traps = [{ x: 2, y: 1 }];
  // Place a Boss Knight stronger than hero at (2, 0), 1 step above the trap, chasing hero at (2, 2)
  s.monsters = [{ x: 2, y: 0, vx: 2, vy: 0, atk: 9, kind: 'knight' }];

  oneStepDungeonGame.step(
    s,
    1 / 60,
    {
      keys: new Set<string>(),
      justPressed: new Set<string>(['ArrowUp']),
      pointerX: 0,
      pointerY: 0,
      pointerDown: false,
      justClicked: false,
    },
    juice,
    arcadeAudio,
  );
  assert.equal(s.turnCount, 1);
  assert.equal(s.monsters.length, 0, 'Boss Knight stepping onto raised spike trap should be impaled');
  assert.ok(s.score >= 145, `impaling monster on trap should award >=145 pts, got ${s.score}`);
});

test('findRuneMatches detects horizontal and vertical 3+ rune matches accurately', () => {
  const grid = [
    [0, 0, 0, 1, 2],
    [1, 2, 3, 1, 0],
    [2, 3, 0, 1, 2],
    [3, 1, 2, 0, 3],
    [0, 2, 3, 2, 1],
  ] as (0 | 1 | 2 | 3 | 4)[][];
  const m = findRuneMatches(grid);
  assert.ok(m.has('0,0') && m.has('0,1') && m.has('0,2'), 'should detect top-row 3-match');
  assert.ok(m.has('0,3') && m.has('1,3') && m.has('2,3'), 'should detect col-3 vertical 3-match');
  assert.equal(m.size, 6);
});

test('simulateIceSlide glides smoothly until pillar and detects falling into shattered ice hole', () => {
  const grid = [
    [0, 0, 1, 0],
    [0, 0, 0, 0],
    [0, 3, 0, 0],
    [0, 0, 0, 0],
  ] as (0 | 1 | 2 | 3)[][];
  const stopAtPillar = simulateIceSlide(grid, 0, 0, 1, 0);
  assert.equal(stopAtPillar.endX, 1);
  assert.equal(stopAtPillar.endY, 0);
  assert.equal(stopAtPillar.fellInHole, false);

  const fallInHole = simulateIceSlide(grid, 1, 0, 0, 1);
  assert.equal(fallInHole.endX, 1);
  assert.equal(fallInHole.endY, 2);
  assert.equal(fallInHole.fellInHole, true);
});

test('lightningHarvesterGame Space overload discharge converts active crimson bolts into gold bonus', () => {
  const s = lightningHarvesterGame.init(createGameRng('lightning-harvester', false));
  const juice = new JuiceSystem(false);
  s.charge = 75;
  s.bolts = [
    {
      id: 9,
      x: 200,
      kind: 'crimson',
      telegraph: 0.6,
      maxTelegraph: 1.0,
      strikeLife: 0,
      resolved: false,
      seed: 3,
    },
  ];
  lightningHarvesterGame.step(
    s,
    1 / 60,
    {
      keys: new Set(),
      justPressed: new Set(['Space']),
      pointerX: 0,
      pointerY: 0,
      pointerDown: false,
      justClicked: false,
    },
    juice,
    arcadeAudio,
  );
  assert.equal(s.charge, 25);
  assert.equal(s.bolts[0].kind, 'gold');
  assert.ok(s.score >= 195);
});

test('arcanaSpireGame resonance bonus amplifies matching element and goldenBakeryGame serves perfect Golden Crisp loaf', () => {
  const spire = arcanaSpireGame.init(createGameRng('arcana-spire', false));
  const juice = new JuiceSystem(false);
  spire.lastElem = 'fire';
  spire.enemy.hp = 20;
  spire.hand[0] = { id: 99, name: 'HỎA CẦU', elem: 'fire', value: 4, desc: '4 ST', col: '#EF4444' };
  arcanaSpireGame.step(
    spire,
    1 / 60,
    {
      keys: new Set(),
      justPressed: new Set(['Digit1']),
      pointerX: 0,
      pointerY: 0,
      pointerDown: false,
      justClicked: false,
    },
    juice,
    arcadeAudio,
  );
  assert.equal(spire.enemy.hp, 14, 'Resonance fire card should deal 4 * 1.5 = 6 damage');

  const bakery = goldenBakeryGame.init(createGameRng('golden-bakery', false));
  bakery.ovens[0].state = 'baking';
  bakery.ovens[0].prog = 0.9; // Perfect Golden Crisp zone!
  bakery.orders = [{ id: 1, pastry: 'croissant', patience: 12, maxPatience: 16 }];
  goldenBakeryGame.step(
    bakery,
    1 / 60,
    {
      keys: new Set(),
      justPressed: new Set(['Digit1']),
      pointerX: 0,
      pointerY: 0,
      pointerDown: false,
      justClicked: false,
    },
    juice,
    arcadeAudio,
  );
  assert.equal(bakery.served, 1);
  assert.ok(bakery.aromaTimer > 4, 'Perfect Golden Crisp pull should trigger Golden Aroma');
  assert.ok(bakery.score >= 240, `Expected x2 perfect score >= 240, got ${bakery.score}`);
});

test('stepOrbitSpring smoothly converges orbital radius via 2nd-order damped spring', () => {
  let r = 152;
  let vel = 0;
  for (let i = 0; i < 45; i++) {
    const next = stepOrbitSpring(r, vel, 82, 1 / 60);
    r = next.r;
    vel = next.vel;
  }
  assert.ok(Math.abs(r - 82) < 1.5, `Expected spring radius near 82, got ${r}`);
  assert.ok(Math.abs(vel) < 8, `Expected spring velocity settled, got ${vel}`);
});

test('computeBallisticPos models 3D parabolic apex and quadratic crosswind drift', () => {
  const start = computeBallisticPos(280, 220, 480, 220, 0, 0.5, 16, -8);
  const mid = computeBallisticPos(280, 220, 480, 220, 0.25, 0.5, 16, -8);
  const end = computeBallisticPos(280, 220, 480, 220, 0.5, 0.5, 16, -8);
  assert.equal(start.height, 0);
  assert.ok(mid.height >= 50, `Expected parabolic apex >= 50px at midpoint, got ${mid.height}`);
  assert.equal(end.height, 0);
  assert.equal(end.groundX, 496, 'Full windX drift should apply at landing');
  assert.equal(end.groundY, 212, 'Full windY drift should apply at landing');
});

test('computeForgeStrike awards golden sweet-spot bonus inside 55°–82° window', () => {
  const coldHeavy = computeForgeStrike(40, 'heavy');
  const sweetHeavy = computeForgeStrike(68, 'heavy');
  const sweetLight = computeForgeStrike(75, 'light');
  assert.equal(coldHeavy.sweetSpot, false);
  assert.equal(sweetHeavy.sweetSpot, true);
  assert.ok(sweetHeavy.powerGain > coldHeavy.powerGain + 6);
  assert.equal(sweetLight.sweetSpot, true);
  assert.ok(sweetLight.powerGain > 11);
});

test('stepClayPhysics couples neighboring wet-clay bands and clamps safely', () => {
  const clay = [70, 70, 70, 70, 70];
  const vel = [0, 0, 0, 0, 0];
  for (let i = 0; i < 12; i++) {
    stepClayPhysics(clay, vel, 2, 1200, 1 / 60);
  }
  assert.ok(clay[2] > 76, `Active band 2 should expand noticeably, got ${clay[2]}`);
  assert.ok(clay[1] > 71 && clay[3] > 71, 'Adjacent bands 1 and 3 should couple outward smoothly');
  assert.equal(clay[0], 70, 'Non-adjacent band 0 should remain undisturbed');
});

test('JuiceSystem addZoom punch decays smoothly and starBurst/smokePuff/petalBurst compact cleanly', () => {
  const juice = new JuiceSystem(false);
  juice.addZoom(0.08);
  assert.ok(juice.zoomOffset <= 0.048 && juice.zoomOffset > 0.04, 'zoomOffset should clamp to MAX_ZOOM_OFFSET');

  juice.starBurst(120, 120, '#FEF08A', 8, 180);
  juice.smokePuff(140, 140, '#CBD5E1', 5, 50);
  juice.petalBurst(160, 160, '#FDA4AF', 7, 110);
  assert.equal(juice.particleCount, 20);

  const kinds = new Set(juice.particles.map((p) => p.kind));
  assert.ok(kinds.has('star') && kinds.has('smoke') && kinds.has('petal'));

  for (let i = 0; i < 90; i++) juice.tick(1 / 60);
  assert.equal(juice.zoomOffset, 0, 'zoomOffset should fully decay to 0');
  assert.equal(juice.particleCount, 0, 'all new particle kinds should expire and compact to 0');

  const reduced = new JuiceSystem(true);
  reduced.addZoom(0.04);
  assert.ok(reduced.zoomOffset <= 0.011, 'reducedMotion should scale camera zoom punch down to 25%');
});

test('Expansion Packs C–F pure helpers: stepArrowArc, countPrismMatches, isNotchAligned, countMirrorMatches, stepGliderLift', () => {
  // #41 stepArrowArc applies downward gravity along ballistic arc
  const arc = stepArrowArc(100, 200, 300, -180, 0.1, 320);
  assert.equal(arc.x, 130);
  assert.equal(arc.vy, -148);
  assert.ok(arc.y < 200, 'upward-launched arrow should rise initially');

  // #42 countPrismMatches detects 3-in-a-row horizontal/vertical prism crystals
  const prismGrid = [
    [1, 1, 1, 2],
    [0, 2, 3, 2],
    [3, 0, 1, 2],
    [2, 3, 0, 1],
  ];
  const prismHits = countPrismMatches(prismGrid);
  assert.ok(prismHits.length >= 6, `expected horizontal+vertical prism matches >= 6, got ${prismHits.length}`);

  // #47 isNotchAligned checks 12-o'clock (-PI/2) angular tolerance cleanly across 2*PI wrap
  assert.equal(isNotchAligned(-Math.PI / 2 + 0.1, 0.28), true);
  assert.equal(isNotchAligned((3 * Math.PI) / 2 - 0.12, 0.28), true);
  assert.equal(isNotchAligned(Math.PI / 2, 0.28), false);

  // #52 countMirrorMatches checks horizontal mirror symmetry between left & right ceramic boards
  const left = [
    [0, 1, 2],
    [3, 2, 1],
  ];
  const exactMirror = [
    [2, 1, 0],
    [1, 2, 3],
  ];
  assert.equal(countMirrorMatches(left, exactMirror), 6);
  exactMirror[0][0] = 3;
  assert.equal(countMirrorMatches(left, exactMirror), 5);

  // #57 stepGliderLift pitches upward when holding lift and dives under gravity when released
  const climbing = stepGliderLift(0, true, 0, 0.1);
  const diving = stepGliderLift(0, false, 0, 0.1);
  assert.ok(climbing.vy < 0, 'holding lift should accelerate crane upward');
  assert.ok(diving.vy > 0 && diving.speedBonus > 0, 'releasing lift should dive and build airspeed');
});

test('WCAG AA >= 4.5:1 contrast holds across all 60 PACK30_GAMES buttons, surfaces, scrims, medals, and theme polarity', () => {
  for (const g of PACK30_GAMES) {
    // 1. Theme polarity must match bgHex luminance (prevents light scrim over dark text)
    const bgLum = getRelativeLuminance(g.bgHex);
    if (g.theme === 'light') {
      assert.ok(bgLum >= 0.35, `Game ${g.id} declared theme=light on dark bgHex ${g.bgHex}`);
    } else {
      assert.ok(bgLum < 0.35, `Game ${g.id} declared theme=dark on bright bgHex ${g.bgHex}`);
    }

    // 2. Primary CTA button foreground
    const btnFg = getContrastTextHex(g.accentHex);
    assert.ok(
      getContrastRatio(g.accentHex, btnFg) >= 4.5,
      `Game ${g.id} CTA button (${g.accentHex} / ${btnFg}) < 4.5:1`,
    );

    // 3. Base textHex on surfaceHex and overlay scrim
    const scrimHex = g.theme === 'light' ? '#FAF5EB' : '#0A0E18';
    assert.ok(
      getContrastRatio(g.textHex, g.surfaceHex) >= 4.5,
      `Game ${g.id} textHex (${g.textHex}) on surfaceHex (${g.surfaceHex}) < 4.5:1`,
    );
    assert.ok(
      getContrastRatio(g.textHex, scrimHex) >= 4.5,
      `Game ${g.id} textHex (${g.textHex}) on scrim (${scrimHex}) < 4.5:1`,
    );

    // 4. ensureReadableTextHex for accentHex, mutedHex, and all 4 medal tiers on surfaceHex, bgHex, and scrimHex
    for (const bg of [g.surfaceHex, g.bgHex, scrimHex]) {
      for (const rawFg of [g.accentHex, g.mutedHex, ...MEDAL_TIERS.map((m) => m.color)]) {
        const safeFg = ensureReadableTextHex(rawFg, bg);
        const cr = getContrastRatio(safeFg, bg);
        assert.ok(
          cr >= 4.5,
          `Game ${g.id} fg ${rawFg} -> ${safeFg} on ${bg} only reached ${cr.toFixed(2)}:1`,
        );
      }
    }
  }
  const potteryFg = getContrastTextHex('#C25634');
  assert.ok(getContrastRatio('#C25634', potteryFg) >= 4.5, 'pottery-wheel #C25634 must meet >= 4.5:1');
  assert.equal(getContrastTextHex('#A3E635'), '#0B1220');
});

test('getSharedAudioContext shares 1 single AudioContext across all 11 sound engines and catches hardware errors', () => {
  assert.equal(getSharedAudioContext(), null, 'returns null safely in Node without window');

  let createdCount = 0;
  class MockOsc {
    type = 'sine';
    frequency = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
    connect() {}
    start() {}
    stop() {}
  }
  class MockGain {
    gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
    connect() {}
  }
  class MockAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    constructor() {
      createdCount++;
    }
    resume() {
      return Promise.resolve();
    }
    createOscillator() {
      return new MockOsc();
    }
    createGain() {
      return new MockGain();
    }
  }

  const prevWindow = (globalThis as any).window;
  try {
    (globalThis as any).window = { AudioContext: MockAudioContext };
    arcadeAudio.setMuted(false);
    soundEngine.setMuted(false);
    suikaSoundEngine.setMuted(false);
    stoneSoundEngine.setMuted(false);
    koiSoundEngine.setMuted(false);
    kiteSoundEngine.setMuted(false);
    slingshotSoundEngine.setMuted(false);
    bridgeSoundEngine.setMuted(false);
    labyrinthSoundEngine.setMuted(false);
    gearsSoundEngine.setMuted(false);
    fireworksSoundEngine.setMuted(false);

    arcadeAudio.playTap();
    soundEngine.playLaunch(false);
    suikaSoundEngine.playDrop(0);
    stoneSoundEngine.playRelease();
    koiSoundEngine.playDash(0.5);
    kiteSoundEngine.playBell(1);
    slingshotSoundEngine.playLaunch(false);
    bridgeSoundEngine.playBounce(false);
    labyrinthSoundEngine.playWallHit(200);
    gearsSoundEngine.playReverse();
    fireworksSoundEngine.playLaunch();

    assert.equal(createdCount, 1, 'All 11 sound engines must reuse 1 shared AudioContext');
  } finally {
    (globalThis as any).window = prevWindow;
  }
});

test('getDailySpotlightPair and backup export/import validate schemas, clamp bounds, and sync records', () => {
  const spotA = getDailySpotlightPair('2026-12-05');
  const spotB = getDailySpotlightPair('2026-12-05');
  assert.deepEqual(spotA, spotB);
  assert.ok(isValidPlayableGameId(spotA.physicsId));
  assert.ok(isValidPlayableGameId(spotA.pack30Id));
  assert.equal(isValidPlayableGameId('constructor'), false, 'must reject Object.prototype.constructor');
  assert.equal(isValidPlayableGameId('__proto__'), false, 'must reject __proto__');
  assert.equal(isValidPlayableGameId('toString'), false, 'must reject Object.prototype.toString');

  assert.equal(importProgressBackup('').ok, false);
  assert.equal(importProgressBackup('{bad json').ok, false);
  assert.equal(importProgressBackup('[]').ok, false);
  assert.equal(importProgressBackup('{"schema":"wrong"}').ok, false);

  const store = new Map<string, string>();
  const prevWindow = (globalThis as any).window;
  try {
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => {
          store.set(k, String(v));
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };

    const payload = {
      schema: 'kvvl_backup_v1',
      exportedAt: '2026-12-05',
      muted: true,
      favorites: ['suika', 'parry-blade', 'non-existent-game', 'constructor', '__proto__', 'toString', 'suika'],
      recents: ['lantern', 'unknown-id', 'pottery-wheel'],
      originals: {
        lantern: { bestScore: 1850, bestStage: 99, totalLanternsLit: 42, bestShotCombo: 7, gamesPlayed: 4 },
        suika: { bestScore: 3200, bestTier: 999, gamesPlayed: 5, watermelonsCreated: 2 },
      },
      pack30: {
        'parry-blade': { bestScore: 2450, dailyBest: 900, dailyDate: '2026-12-05', plays: 6 },
        'fake-game': { bestScore: 99999, dailyBest: 0, dailyDate: '2026-12-05', plays: 1 },
        constructor: { bestScore: 88888, dailyBest: 0, dailyDate: '2026-12-05', plays: 1 },
      },
    };

    const res = importProgressBackup(JSON.stringify(payload));
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.favoritesCount, 2, 'deduplicates and strips invalid game IDs');
      assert.equal(res.muted, true);
    }

    const suikaRec = loadSuikaRecord();
    assert.equal(suikaRec.bestScore, 3200);
    assert.equal(suikaRec.bestTier, 10, 'clamps suika.bestTier safely within FRUITS bounds [0..10]');

    const lanternRec = loadRecord();
    assert.equal(lanternRec.bestStage, 5, 'clamps lantern.bestStage within STAGES bounds [1..5]');
    assert.equal(store.has('kvvl_p30_rec_v1_fake-game'), false, 'ignores unknown Pack30 IDs');
    assert.equal(store.has('kvvl_p30_rec_v1_constructor'), false, 'ignores Object.prototype keys');

    // Array values in originals must be safely ignored without wiping existing records
    const arrRes = importProgressBackup(
      JSON.stringify({ schema: 'kvvl_backup_v1', originals: { suika: [], lantern: [] } }),
    );
    assert.equal(arrRes.ok, true);
    assert.equal(loadSuikaRecord().bestScore, 3200, 'array originals.suika must not wipe bestScore');
    assert.equal(loadRecord().bestScore, 1850, 'array originals.lantern must not wipe bestScore');

    const exported = exportProgressBackup();
    assert.equal(exported.schema, 'kvvl_backup_v1');
    assert.deepEqual(exported.favorites, ['suika', 'parry-blade']);
    assert.equal(exported.pack30['parry-blade']?.bestScore, 2450);
  } finally {
    (globalThis as any).window = prevWindow;
  }
});


test('computeArcadeMasterySummary aggregates 70-game medal tiers & identifies closest next medal target', () => {
  const summary = computeArcadeMasterySummary([
    { id: 'suika', bestScore: 3400 },
    { id: 'bridge', bestScore: 490 },
    { id: 'koi', bestScore: 0 },
  ]);
  assert.equal(summary.version, ARCADE_COLLECTION_VERSION);
  assert.equal(summary.totalGames, 3);
  assert.ok(summary.medaledCount >= 1);
  assert.ok(summary.nextClosestGameId !== null);
});
