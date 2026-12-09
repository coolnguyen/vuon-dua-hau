import type * as React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Home,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { arcadeAudio } from '../core/audio';
import { JuiceSystem } from '../core/juice';
import {
  computeFeverState,
  ensureReadableTextHex,
  ensureUiContrastHex,
  evaluateRunOutcome,
  getContrastTextHex,
  getNextMedalInfo,
  MEDAL_META_MAP,
  type RunOutcome,
} from '../core/progression';
import { createGameRng, getDailyDateKey } from '../core/rng';
import {
  loadFavoriteGames,
  loadPack30Record,
  resetPack30Record,
  savePack30Record,
  toggleFavoriteGame,
  type Pack30Record,
} from '../core/storage';
import { PACK30_GAMES } from '../games/pack30/catalog';
import {
  PACK_H,
  PACK_W,
  type Pack30BaseState,
  type Pack30GameDef,
  type Pack30HudStats,
} from '../games/pack30/types';

interface Pack30GameRunnerProps {
  game: Pack30GameDef<any>;
  initialDaily?: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
  onSelectGame?: (gameId: string, options?: { daily?: boolean }) => void;
}

type RunPhase = 'title' | 'playing' | 'paused' | 'gameover';

const FIXED_DT = 1 / 60;
const MAX_SUBSTEPS = 4;
const GAMEOVER_KEY_GUARD_MS = 350;

function hudEquals(a: Pack30HudStats, b: Pack30HudStats): boolean {
  return (
    a.score === b.score &&
    a.combo === b.combo &&
    a.lives === b.lives &&
    a.maxLives === b.maxLives &&
    a.metricLabel === b.metricLabel &&
    a.metricValue === b.metricValue &&
    a.dangerText === b.dangerText
  );
}

export function Pack30GameRunner({
  game,
  initialDaily = false,
  muted,
  onToggleMute,
  onExitToHub,
  onSelectGame,
}: Pack30GameRunnerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<Pack30BaseState | null>(null);
  const juiceRef = useRef<JuiceSystem>(new JuiceSystem());

  const keysRef = useRef<Set<string>>(new Set());
  // Map<pointerId, keyCode> so multi-touch pad controls (e.g. hold Left + tap Action) never collide
  const pointerKeysRef = useRef<Map<number, string>>(new Map());
  const canvasPointerIdRef = useRef<number | null>(null);
  const justPressedRef = useRef<Set<string>>(new Set());
  const pointerRef = useRef({
    x: PACK_W / 2,
    y: PACK_H / 2,
    down: false,
    justClicked: false,
  });

  const [phase, setPhase] = useState<RunPhase>('title');
  const phaseRef = useRef<RunPhase>('title');
  const frozenRenderRef = useRef<string>('');
  const [isDaily, setIsDaily] = useState<boolean>(() => Boolean(initialDaily));
  const isDailyRef = useRef<boolean>(Boolean(initialDaily));
  const gameOverAtRef = useRef<number>(0);

  const [record, setRecord] = useState<Pack30Record>(() => loadPack30Record(game.id));
  const [isFav, setIsFav] = useState<boolean>(() => loadFavoriteGames().includes(game.id));
  const [isNewBest, setIsNewBest] = useState(false);
  const [runOutcome, setRunOutcome] = useState<RunOutcome | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetNotice, setResetNotice] = useState('');
  const [overReason, setOverReason] = useState('');
  const feverRef = useRef({ lastScore: 0, lastTier: 0, pulsePhase: 0 });
  const [hud, setHud] = useState<Pack30HudStats>(() => {
    const initS = game.init(createGameRng(game.id, Boolean(initialDaily)));
    stateRef.current = initS;
    return game.getHud(initS);
  });
  const hudRef = useRef<Pack30HudStats>(hud);

  const setPhaseSync = useCallback((next: RunPhase) => {
    phaseRef.current = next;
    frozenRenderRef.current = '';
    if (next !== 'playing') {
      keysRef.current.clear();
      pointerKeysRef.current.clear();
      justPressedRef.current.clear();
      canvasPointerIdRef.current = null;
      pointerRef.current.down = false;
      pointerRef.current.justClicked = false;
    }
    setPhase(next);
  }, []);

  const syncHudIfChanged = useCallback((nextHud: Pack30HudStats) => {
    if (!hudEquals(hudRef.current, nextHud)) {
      hudRef.current = nextHud;
      setHud(nextHud);
    }
  }, []);

  const { prevGame, nextGame } = useMemo(() => {
    const idx = PACK30_GAMES.findIndex((g) => g.id === game.id);
    if (idx < 0) return { prevGame: null, nextGame: null };
    return {
      prevGame: PACK30_GAMES[(idx - 1 + PACK30_GAMES.length) % PACK30_GAMES.length],
      nextGame: PACK30_GAMES[(idx + 1) % PACK30_GAMES.length],
    };
  }, [game.id]);

  // Save in-progress personal best before abandoning/restarting an active run
  const persistInProgressBest = useCallback(() => {
    const s = stateRef.current;
    if (!s || s.over || phaseRef.current === 'title') return;
    if (s.score <= 0) return;
    const currentRec = loadPack30Record(game.id);
    if (s.score > currentRec.bestScore || (isDailyRef.current && s.score > currentRec.dailyBest)) {
      const updated = savePack30Record(game.id, s.score, isDailyRef.current, false);
      setRecord(updated);
    }
  }, [game.id]);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    isDailyRef.current = isDaily;
  }, [isDaily]);

  // Auto-expire destructive Reset Record confirmation after 4 seconds
  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 4000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  const startFreshRun = useCallback(
    (dailyMode: boolean) => {
      persistInProgressBest();
      const rng = createGameRng(game.id, dailyMode);
      const fresh = game.init(rng);
      stateRef.current = fresh;
      juiceRef.current.reset();
      feverRef.current = { lastScore: fresh.score, lastTier: 0, pulsePhase: 0 };
      keysRef.current.clear();
      pointerKeysRef.current.clear();
      justPressedRef.current.clear();
      canvasPointerIdRef.current = null;
      pointerRef.current.justClicked = false;
      pointerRef.current.down = false;
      gameOverAtRef.current = 0;
      setOverReason('');
      setIsNewBest(false);
      setRunOutcome(null);
      setConfirmReset(false);
      setResetNotice('');
      const nextHud = game.getHud(fresh);
      hudRef.current = nextHud;
      setHud(nextHud);
      setPhaseSync('playing');
      arcadeAudio.playTap(440);
    },
    [game, persistInProgressBest, setPhaseSync],
  );

  const handleExit = useCallback(() => {
    persistInProgressBest();
    onExitToHub();
  }, [onExitToHub, persistInProgressBest]);

  const handleSwitchGame = useCallback(
    (targetId: string) => {
      persistInProgressBest();
      onSelectGame?.(targetId);
    },
    [onSelectGame, persistInProgressBest],
  );

  // Reset when game or initialDaily prop switches (and honor ?autostart=1)
  useEffect(() => {
    const params =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const autoStart = params?.get('autostart') === '1';
    const nextDaily = Boolean(initialDaily);

    setIsDaily(nextDaily);
    isDailyRef.current = nextDaily;

    const fresh = game.init(createGameRng(game.id, nextDaily));
    stateRef.current = fresh;
    juiceRef.current.reset();
    feverRef.current = { lastScore: fresh.score, lastTier: 0, pulsePhase: 0 };
    keysRef.current.clear();
    pointerKeysRef.current.clear();
    justPressedRef.current.clear();
    canvasPointerIdRef.current = null;
    pointerRef.current.down = false;
    pointerRef.current.justClicked = false;
    gameOverAtRef.current = 0;
    setRecord(loadPack30Record(game.id));
    setIsFav(loadFavoriteGames().includes(game.id));
    const nextHud = game.getHud(fresh);
    hudRef.current = nextHud;
    setHud(nextHud);
    setOverReason('');
    setIsNewBest(false);
    setRunOutcome(null);
    setConfirmReset(false);
    setResetNotice('');
    setPhaseSync(autoStart ? 'playing' : 'title');
  }, [game, initialDaily, setPhaseSync]);

  const handleToggleFav = useCallback(() => {
    const updated = toggleFavoriteGame(game.id);
    setIsFav(updated.includes(game.id));
    arcadeAudio.playTap(520);
  }, [game.id]);

  const handleResetRecord = useCallback(() => {
    if (!confirmReset) {
      setConfirmReset(true);
      setResetNotice('');
      return;
    }
    const freshRec = resetPack30Record(game.id);
    setRecord(freshRec);
    setConfirmReset(false);
    setResetNotice('Đã xóa kỷ lục đã lưu.');
    arcadeAudio.playTap(260);
  }, [confirmReset, game.id]);

  // Keyboard bindings & global input unsticking (blur / visibilitychange / pointerup)
  useEffect(() => {
    const preventCodes = new Set([
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const targetEl = e.target as HTMLElement | null;
      const onInteractive =
        targetEl?.tagName === 'BUTTON' ||
        targetEl?.tagName === 'A' ||
        targetEl?.tagName === 'INPUT' ||
        targetEl?.tagName === 'SELECT';

      if (phaseRef.current === 'playing' && preventCodes.has(e.code) && !onInteractive) {
        e.preventDefault();
      }

      if (e.code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        onToggleMute();
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) {
          if (phaseRef.current === 'playing') {
            e.preventDefault();
            setPhaseSync('paused');
          } else if (phaseRef.current === 'paused') {
            e.preventDefault();
            setPhaseSync('playing');
          }
        }
        return;
      }

      if (phaseRef.current === 'title') {
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && !onInteractive) {
          e.preventDefault();
          startFreshRun(isDailyRef.current);
        }
        return;
      }

      if (phaseRef.current === 'paused') {
        if (e.code === 'KeyR' && !e.repeat) {
          e.preventDefault();
          startFreshRun(isDailyRef.current);
        }
        return;
      }

      if (phaseRef.current === 'gameover') {
        if (e.code === 'KeyR' && !e.repeat) {
          e.preventDefault();
          startFreshRun(isDailyRef.current);
          return;
        }
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && !onInteractive) {
          e.preventDefault();
          if (performance.now() - gameOverAtRef.current >= GAMEOVER_KEY_GUARD_MS) {
            startFreshRun(isDailyRef.current);
          }
          return;
        }
        return;
      }

      // Playing phase
      if (e.code === 'KeyR' && !e.repeat && !onInteractive) {
        e.preventDefault();
        startFreshRun(isDailyRef.current);
        return;
      }

      if (!e.repeat) {
        justPressedRef.current.add(e.code);
      }
      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const releaseAllInputs = () => {
      keysRef.current.clear();
      pointerKeysRef.current.clear();
      justPressedRef.current.clear();
      canvasPointerIdRef.current = null;
      pointerRef.current.down = false;
      pointerRef.current.justClicked = false;
    };

    const onGlobalPointerEnd = (e: PointerEvent) => {
      if (canvasPointerIdRef.current === e.pointerId) {
        canvasPointerIdRef.current = null;
        pointerRef.current.down = false;
      }
      const heldCode = pointerKeysRef.current.get(e.pointerId);
      if (heldCode) {
        pointerKeysRef.current.delete(e.pointerId);
        // Only release key if no other finger is holding the same key code
        let stillHeld = false;
        for (const v of pointerKeysRef.current.values()) {
          if (v === heldCode) {
            stillHeld = true;
            break;
          }
        }
        if (!stillHeld) keysRef.current.delete(heldCode);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        releaseAllInputs();
        if (phaseRef.current === 'playing') {
          setPhaseSync('paused');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAllInputs);
    window.addEventListener('pointerup', onGlobalPointerEnd);
    window.addEventListener('pointercancel', onGlobalPointerEnd);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAllInputs);
      window.removeEventListener('pointerup', onGlobalPointerEnd);
      window.removeEventListener('pointercancel', onGlobalPointerEnd);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [onToggleMute, setPhaseSync, startFreshRun]);

  // Fixed-timestep 60Hz Accumulator Canvas Loop (frame-rate independent on 30Hz/60Hz/120Hz/240Hz)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(PACK_W * dpr));
    const pixelH = Math.max(1, Math.round(PACK_H * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    const scaleX = pixelW / PACK_W;
    const scaleY = pixelH / PACK_H;

    let rafId = 0;
    let lastTs = performance.now();
    let accumulator = 0;
    let hudTimer = 0;
    frozenRenderRef.current = '';

    const frame = (now: number) => {
      const measuredDt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      const rawDt = Math.abs(measuredDt - FIXED_DT) < 0.0005 ? FIXED_DT : measuredDt;
      lastTs = now;

      const s = stateRef.current;
      const juice = juiceRef.current;
      const curPhase = phaseRef.current;

      // Skip redundant GPU repaints once paused/gameover static frame is already rendered
      if ((curPhase === 'paused' || curPhase === 'gameover') && frozenRenderRef.current === curPhase) {
        rafId = requestAnimationFrame(frame);
        return;
      }

      if (s && curPhase === 'playing') {
        accumulator = Math.min(accumulator + rawDt, FIXED_DT * MAX_SUBSTEPS);
        let steps = 0;

        while (accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
          accumulator -= FIXED_DT;
          steps++;

          const effDt = juice.tick(FIXED_DT);
          if (effDt > 0 && !s.over) {
            game.step(
              s,
              effDt,
              {
                keys: keysRef.current,
                justPressed: justPressedRef.current,
                pointerX: pointerRef.current.x,
                pointerY: pointerRef.current.y,
                pointerDown: pointerRef.current.down,
                justClicked: pointerRef.current.justClicked,
              },
              juice,
              arcadeAudio,
            );
            justPressedRef.current.clear();
            pointerRef.current.justClicked = false;

            // Universal Fever / Flow State escalation & bonus scoring
            const fever = computeFeverState(s.combo);
            const fState = feverRef.current;
            if (s.score > fState.lastScore && fever.tier > 0) {
              const rawDelta = s.score - fState.lastScore;
              const bonus = Math.round(rawDelta * (fever.multiplier - 1));
              if (bonus > 0) s.score += bonus;
            }
            fState.lastScore = s.score;

            if (fever.tier > fState.lastTier) {
              juice.ring(PACK_W / 2, PACK_H / 2, fever.color, 185);
              juice.starBurst(PACK_W / 2, PACK_H / 2, fever.color, 16, 250);
              juice.addZoom(0.026);
              juice.popup(PACK_W / 2, 54, fever.label, fever.color);
              juice.addFlash(fever.color, 0.13);
              arcadeAudio.playFever(fever.tier);
            }
            fState.lastTier = fever.tier;
            fState.pulsePhase += FIXED_DT * (3.2 + fever.tier * 1.4);
          }
          if (s.over) break;
        }

        if (s.over && phaseRef.current === 'playing') {
          const prevBest = loadPack30Record(game.id).bestScore;
          const outcome = evaluateRunOutcome(s.score, prevBest);
          const updated = savePack30Record(game.id, s.score, isDailyRef.current, true);
          gameOverAtRef.current = performance.now();
          setRecord(updated);
          setIsNewBest(outcome.isNewBest);
          setRunOutcome(outcome);
          setOverReason(s.overReason || 'Trò chơi kết thúc!');
          syncHudIfChanged(game.getHud(s));
          setPhaseSync('gameover');
          if (outcome.isNewBest) {
            arcadeAudio.playNewBest();
          }
        } else {
          hudTimer += rawDt;
          if (hudTimer >= 0.08) {
            hudTimer = 0;
            syncHudIfChanged(game.getHud(s));
          }
        }
      } else {
        accumulator = 0;
        // Keep ambient scene effects gently alive on the Title screen (paused when reduced motion)
        if (s && curPhase === 'title') {
          s.elapsed += rawDt * 0.78;
        }
      }

      // Render HiDPI scene with damped quadratic-trauma shake + elastic punch-zoom + luminous Fever frame
      ctx.save();
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      if (juice.zoomOffset > 0.0004) {
        const z = 1 + juice.zoomOffset;
        ctx.translate(PACK_W * 0.5, PACK_H * 0.5);
        ctx.scale(z, z);
        ctx.translate(-PACK_W * 0.5, -PACK_H * 0.5);
      }
      ctx.translate(juice.shakeX, juice.shakeY);
      if (s) {
        game.render(ctx, s, juice);
        if (!s.over && feverRef.current.lastTier > 0) {
          const fever = computeFeverState(s.combo);
          if (fever.tier > 0) {
            const pulse = 0.5 + 0.5 * Math.sin(feverRef.current.pulsePhase);
            ctx.save();
            ctx.strokeStyle = fever.color;
            ctx.globalAlpha = 0.14 + pulse * 0.16;
            ctx.lineWidth = 10 + fever.tier * 2;
            ctx.strokeRect(5, 5, PACK_W - 10, PACK_H - 10);

            ctx.globalAlpha = 0.36 + pulse * 0.3;
            ctx.lineWidth = 2.6 + fever.tier * 0.8;
            ctx.strokeRect(3, 3, PACK_W - 6, PACK_H - 6);

            const perim = (PACK_W + PACK_H) * 2;
            ctx.globalCompositeOperation = 'lighter';
            for (let c = 0; c < 2; c++) {
              const dist =
                (((feverRef.current.pulsePhase * 120 + c * (perim * 0.5)) % perim) + perim) % perim;
              let cx = 4;
              let cy = 4;
              if (dist < PACK_W) {
                cx = dist;
                cy = 4;
              } else if (dist < PACK_W + PACK_H) {
                cx = PACK_W - 4;
                cy = dist - PACK_W;
              } else if (dist < PACK_W * 2 + PACK_H) {
                cx = PACK_W - (dist - PACK_W - PACK_H);
                cy = PACK_H - 4;
              } else {
                cx = 4;
                cy = PACK_H - (dist - PACK_W * 2 - PACK_H);
              }
              const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, 24);
              cg.addColorStop(0, '#FFFFFF');
              cg.addColorStop(0.35, fever.color);
              cg.addColorStop(1, 'rgba(0,0,0,0)');
              ctx.globalAlpha = 0.72;
              ctx.fillStyle = cg;
              ctx.beginPath();
              ctx.arc(cx, cy, 24, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }
      juice.render(ctx, PACK_W, PACK_H);
      ctx.restore();

      if (phaseRef.current === 'paused' || phaseRef.current === 'gameover') {
        frozenRenderRef.current = phaseRef.current;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [game, setPhaseSync, syncHudIfChanged]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: PACK_W / 2, y: PACK_H / 2 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: PACK_W / 2, y: PACK_H / 2 };
    }
    const rawX = ((clientX - rect.left) / rect.width) * PACK_W;
    const rawY = ((clientY - rect.top) / rect.height) * PACK_H;
    return {
      x: Math.max(0, Math.min(PACK_W, rawX)),
      y: Math.max(0, Math.min(PACK_H, rawY)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvasPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointerId
    }
    const pt = toCanvasCoords(e.clientX, e.clientY);
    pointerRef.current.x = pt.x;
    pointerRef.current.y = pt.y;
    pointerRef.current.down = true;
    pointerRef.current.justClicked = true;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (canvasPointerIdRef.current !== null && e.pointerId !== canvasPointerIdRef.current) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    pointerRef.current.x = pt.x;
    pointerRef.current.y = pt.y;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (canvasPointerIdRef.current === e.pointerId) {
      canvasPointerIdRef.current = null;
      pointerRef.current.down = false;
    }
  };

  const releasePointerKey = (pointerId: number) => {
    const code = pointerKeysRef.current.get(pointerId);
    if (!code) return;
    pointerKeysRef.current.delete(pointerId);
    let stillHeld = false;
    for (const v of pointerKeysRef.current.values()) {
      if (v === code) {
        stillHeld = true;
        break;
      }
    }
    if (!stillHeld) keysRef.current.delete(code);
  };

  const holdKey = (code: string) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (phaseRef.current !== 'playing') return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events
      }
      pointerKeysRef.current.set(e.pointerId, code);
      justPressedRef.current.add(code);
      keysRef.current.add(code);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      releasePointerKey(e.pointerId);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      releasePointerKey(e.pointerId);
    },
  });

  // Memoize static per-game WCAG AA & 1.4.11 color calculations
  const palette = useMemo(() => {
    const isLight = game.theme === 'light';
    const accentTextHex = getContrastTextHex(game.accentHex);
    const scrimSolidHex = isLight ? '#FAF5EB' : '#0A0E18';
    const overlayScrim = isLight ? 'rgba(250, 245, 235, 0.90)' : 'rgba(10, 14, 24, 0.86)';
    return {
      isLight,
      accentTextHex,
      scrimSolidHex,
      overlayScrim,
      bgMutedText: ensureReadableTextHex(game.mutedHex, game.bgHex),
      surfaceAccentText: ensureReadableTextHex(game.accentHex, game.surfaceHex),
      surfaceMutedText: ensureReadableTextHex(game.mutedHex, game.surfaceHex),
      scrimAccentText: ensureReadableTextHex(game.accentHex, scrimSolidHex),
      scrimMutedText: ensureReadableTextHex(game.mutedHex, scrimSolidHex),
      uiBorderSurface: ensureUiContrastHex(game.borderHex, game.surfaceHex, 3.0),
      uiBorderBg: ensureUiContrastHex(game.borderHex, game.bgHex, 3.0),
      heartColor: ensureUiContrastHex('#E11D48', game.surfaceHex, 3.2),
      starActiveColor: ensureUiContrastHex('#F5AA33', game.surfaceHex, 3.2),
      dangerResetColor: ensureReadableTextHex('#EF4444', game.surfaceHex),
    };
  }, [game]);

  const todayKey = getDailyDateKey();
  const catalogCode = String(game.number + 10).padStart(2, '0');
  const liveFever = computeFeverState(hud.combo);
  const liveFeverText = ensureReadableTextHex(liveFever.color, game.surfaceHex);
  const nextMedal = getNextMedalInfo(hud.score);
  const nextMedalRawColor = nextMedal.next ? nextMedal.next.color : MEDAL_META_MAP.diamond.color;
  const nextMedalText = ensureReadableTextHex(nextMedalRawColor, game.surfaceHex);
  const nextMedalBarColor = ensureUiContrastHex(nextMedalRawColor, game.surfaceHex, 3.1);
  const blurIfPointerClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail > 0) e.currentTarget.blur();
  };

  return (
    <div
      className="h-dvh w-full overflow-y-auto overflow-x-hidden flex flex-col justify-between safe-px safe-pt safe-pb sm:px-5 sm:py-3.5"
      style={{ backgroundColor: game.bgHex, color: game.textHex }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-[1240px] mx-auto flex items-center justify-between gap-2 shrink-0 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            data-testid="exit-hub-btn"
            onClick={(e) => {
              blurIfPointerClick(e);
              handleExit();
            }}
            className="touch-target min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold transition-opacity hover:opacity-90 active:scale-[0.98] cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: game.surfaceHex,
              borderColor: palette.uiBorderBg,
              color: game.textHex,
            }}
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Kho trò chơi</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-lg font-extrabold tracking-tight truncate">
              #{catalogCode} · {game.title}
            </h1>
            <p className="text-[11px] font-semibold truncate" style={{ color: palette.bgMutedText }}>
              {game.categoryLabel} · Độ khó: {game.difficulty}
              {isDaily ? ` · Thử thách ngày ${todayKey}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onSelectGame && prevGame && nextGame && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                aria-label={`Trò trước: ${prevGame.title}`}
                title={`Trò trước: ${prevGame.title}`}
                data-testid="prev-game-btn"
                onClick={(e) => {
                  blurIfPointerClick(e);
                  handleSwitchGame(prevGame.id);
                }}
                className="min-h-[40px] px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs font-bold cursor-pointer transition-opacity hover:opacity-90 active:scale-[0.98] whitespace-nowrap"
                style={{
                  backgroundColor: game.surfaceHex,
                  borderColor: palette.uiBorderBg,
                  color: game.textHex,
                }}
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Trước</span>
              </button>
              <button
                type="button"
                aria-label={`Trò tiếp: ${nextGame.title}`}
                title={`Trò tiếp: ${nextGame.title}`}
                data-testid="next-game-btn"
                onClick={(e) => {
                  blurIfPointerClick(e);
                  handleSwitchGame(nextGame.id);
                }}
                className="min-h-[40px] px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs font-bold cursor-pointer transition-opacity hover:opacity-90 active:scale-[0.98] whitespace-nowrap"
                style={{
                  backgroundColor: game.surfaceHex,
                  borderColor: palette.uiBorderBg,
                  color: game.textHex,
                }}
              >
                <span className="hidden md:inline">Tiếp</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label={isFav ? `Bỏ yêu thích ${game.title}` : `Yêu thích ${game.title}`}
            aria-pressed={isFav}
            data-testid="runner-fav-btn"
            onClick={(e) => {
              blurIfPointerClick(e);
              handleToggleFav();
            }}
            className="touch-target min-h-[40px] px-2.5 inline-flex items-center justify-center rounded-xl border text-xs font-bold cursor-pointer active:scale-[0.97]"
            style={{
              backgroundColor: game.surfaceHex,
              borderColor: palette.uiBorderBg,
              color: game.textHex,
            }}
          >
            <Star
              className="w-4 h-4"
              style={
                isFav
                  ? { color: palette.starActiveColor, fill: palette.starActiveColor }
                  : undefined
              }
              aria-hidden="true"
            />
          </button>

          {phase === 'playing' && (
            <button
              type="button"
              aria-label="Tạm dừng"
              onClick={(e) => {
                blurIfPointerClick(e);
                setPhaseSync('paused');
              }}
              className="touch-target min-h-[40px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap active:scale-[0.97]"
              style={{
                backgroundColor: game.surfaceHex,
                borderColor: palette.uiBorderBg,
                color: game.textHex,
              }}
            >
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Dừng [P]</span>
            </button>
          )}
          <button
            type="button"
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            aria-pressed={!muted}
            onClick={(e) => {
              blurIfPointerClick(e);
              onToggleMute();
            }}
            className="touch-target min-h-[40px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer active:scale-[0.97]"
            style={{
              backgroundColor: game.surfaceHex,
              borderColor: palette.uiBorderBg,
              color: game.textHex,
            }}
          >
            {muted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Main 3-Column Desktop Layout (strict max-w-[1240px] + height-safe canvas sizing) */}
      <main className="w-full max-w-[1240px] mx-auto my-auto grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)_232px] gap-3.5 items-center">
        {/* Left Panel: Rules, Twist & Controls (Desktop) */}
        <aside
          className="hidden lg:flex flex-col gap-3 rounded-2xl border p-4"
          style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
        >
          <div>
            <div
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: palette.surfaceAccentText }}
            >
              Luật chơi 5 giây
            </div>
            <p className="mt-1 text-xs leading-relaxed font-medium" style={{ color: game.textHex }}>
              {game.rule5s}
            </p>
          </div>

          <div className="pt-2.5 border-t" style={{ borderColor: game.borderHex }}>
            <div
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: palette.surfaceAccentText }}
            >
              Điểm độc đáo (Twist)
            </div>
            <p className="mt-1 text-xs leading-relaxed font-medium" style={{ color: palette.surfaceMutedText }}>
              {game.twist}
            </p>
          </div>

          <div className="pt-2.5 border-t" style={{ borderColor: game.borderHex }}>
            <div
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: palette.surfaceAccentText }}
            >
              Điều khiển
            </div>
            <p
              className="mt-1 text-xs leading-relaxed font-semibold"
              style={{ color: game.textHex }}
            >
              {game.controlsPc}
            </p>
            <p className="mt-1 text-[11px]" style={{ color: palette.surfaceMutedText }}>
              Phím [R] chơi lại ngay · [P] tạm dừng · [M] âm thanh
            </p>
          </div>
        </aside>

        {/* Center Canvas Stage */}
        <section className="flex flex-col items-center justify-center min-w-0 w-full">
          {/* Compact Mobile HUD Strip */}
          <div
            className="w-full max-w-[660px] flex lg:hidden items-center justify-between gap-2 px-3 py-2 mb-2 rounded-xl border text-xs font-bold"
            style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
          >
            <span className="tabular-nums shrink-0">Điểm: {hud.score.toLocaleString('vi-VN')}</span>
            <span className="tabular-nums truncate" style={{ color: palette.surfaceAccentText }}>
              {hud.metricValue}
            </span>
            <span
              className="inline-flex items-center gap-0.5 shrink-0"
              style={{ color: palette.heartColor }}
              role="img"
              aria-label={`Mạng sống: ${hud.lives} trên ${hud.maxLives}`}
            >
              {Array.from({ length: Math.max(0, hud.maxLives) }).map((_, i) => (
                <Heart
                  key={i}
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${i < hud.lives ? 'fill-current' : 'opacity-25'}`}
                />
              ))}
            </span>
          </div>

          {/* Safe Responsive Canvas Wrapper (height-constrained for mobile landscape & desktop) */}
          <div
            className="relative rounded-2xl overflow-hidden border select-none"
            style={{
              width: 'min(100%, 660px, calc((100dvh - 188px) * 560 / 440))',
              maxWidth: '100%',
              aspectRatio: `${PACK_W} / ${PACK_H}`,
              borderColor: palette.uiBorderBg,
              backgroundColor: game.bgHex,
              boxShadow: palette.isLight
                ? '0 20px 44px -16px rgba(45, 32, 18, 0.24)'
                : '0 24px 56px -16px rgba(0, 0, 0, 0.72)',
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="game-touch-surface block w-full h-full cursor-crosshair"
            />

            {/* Danger Indicator */}
            {phase === 'playing' && hud.dangerText && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#C81E1E] text-white text-[11px] font-extrabold tracking-wide shadow-md"
              >
                {hud.dangerText}
              </div>
            )}

            {/* Start / Title Overlay */}
            {phase === 'title' && (
              <div
                className="arcade-overlay-enter absolute inset-0 overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-5 text-center"
                style={{ backgroundColor: palette.overlayScrim }}
              >
                <div
                  className="w-full max-w-[440px] rounded-2xl border px-4 py-4 sm:px-5 sm:py-5 my-auto shadow-xl"
                  style={{
                    backgroundColor: game.surfaceHex,
                    borderColor: palette.uiBorderSurface,
                  }}
                >
                  <div
                    className="text-[11px] font-extrabold uppercase tracking-wider"
                    style={{ color: palette.surfaceAccentText }}
                  >
                    Trò #{catalogCode} · {game.categoryLabel} · {game.difficulty}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight mt-1">
                    {game.title}
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm font-semibold leading-relaxed">
                    {game.rule5s}
                  </p>
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: palette.surfaceMutedText }}
                  >
                    {game.twist}
                  </p>

                  {/* Daily Seed Mode Selector */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      aria-pressed={!isDaily}
                      onClick={() => setIsDaily(false)}
                      className="min-h-[38px] px-3 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap transition-opacity active:scale-[0.98]"
                      style={{
                        backgroundColor: !isDaily ? game.accentHex : game.bgHex,
                        borderColor: palette.uiBorderSurface,
                        color: !isDaily ? palette.accentTextHex : game.textHex,
                      }}
                    >
                      Chơi tự do
                    </button>
                    <button
                      type="button"
                      aria-pressed={isDaily}
                      onClick={() => setIsDaily(true)}
                      className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap transition-opacity active:scale-[0.98]"
                      style={{
                        backgroundColor: isDaily ? game.accentHex : game.bgHex,
                        borderColor: palette.uiBorderSurface,
                        color: isDaily ? palette.accentTextHex : game.textHex,
                      }}
                    >
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Thử thách hôm nay ({todayKey})</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    data-start="true"
                    onClick={(e) => {
                      blurIfPointerClick(e);
                      startFreshRun(isDaily);
                    }}
                    className="mt-3.5 min-h-[46px] px-7 inline-flex items-center gap-2 rounded-xl font-extrabold text-sm shadow-lg transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: game.accentHex, color: palette.accentTextHex }}
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>Bắt đầu chơi [Space]</span>
                  </button>
                </div>
              </div>
            )}

            {/* Pause Overlay (Scrollable + Quick Rules + Mobile Prev/Next + Reset Record) */}
            {phase === 'paused' && (
              <div
                className="arcade-overlay-enter absolute inset-0 overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-5 text-center"
                style={{ backgroundColor: palette.overlayScrim }}
              >
                <div
                  className="w-full max-w-[420px] rounded-2xl border px-4 py-4 sm:px-5 sm:py-5 my-auto shadow-xl"
                  style={{
                    backgroundColor: game.surfaceHex,
                    borderColor: palette.uiBorderSurface,
                  }}
                >
                  <h2 className="font-display text-2xl font-extrabold">Đang tạm dừng</h2>
                  <div
                    className="mt-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs space-y-1"
                    style={{
                      backgroundColor: game.bgHex,
                      borderColor: game.borderHex,
                    }}
                  >
                    <div className="font-bold" style={{ color: game.textHex }}>
                      {game.rule5s}
                    </div>
                    <div className="text-[11px]" style={{ color: palette.bgMutedText }}>
                      Điều khiển: {game.controlsMobile || game.controlsPc}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        blurIfPointerClick(e);
                        setPhaseSync('playing');
                      }}
                      className="min-h-[44px] px-5 inline-flex items-center gap-1.5 rounded-xl font-extrabold text-xs cursor-pointer whitespace-nowrap active:scale-[0.97]"
                      style={{ backgroundColor: game.accentHex, color: palette.accentTextHex }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>Tiếp tục [P]</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        blurIfPointerClick(e);
                        startFreshRun(isDaily);
                      }}
                      className="min-h-[44px] px-4 inline-flex items-center gap-1.5 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap active:scale-[0.97]"
                      style={{
                        backgroundColor: game.bgHex,
                        borderColor: palette.uiBorderSurface,
                        color: game.textHex,
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chơi lại [R]</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        blurIfPointerClick(e);
                        handleExit();
                      }}
                      className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap active:scale-[0.97]"
                      style={{
                        backgroundColor: game.bgHex,
                        borderColor: palette.uiBorderSurface,
                        color: game.textHex,
                      }}
                    >
                      <Home className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Về kho</span>
                    </button>
                  </div>

                  {/* Mobile-accessible Prev/Next & Reset Record controls */}
                  <div
                    className="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-center gap-2 lg:hidden"
                    style={{ borderColor: game.borderHex }}
                  >
                    {onSelectGame && prevGame && (
                      <button
                        type="button"
                        onClick={(e) => {
                          blurIfPointerClick(e);
                          handleSwitchGame(prevGame.id);
                        }}
                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-xl border text-[11px] font-bold cursor-pointer"
                        style={{ borderColor: palette.uiBorderSurface, color: game.textHex }}
                      >
                        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Trò trước</span>
                      </button>
                    )}
                    {onSelectGame && nextGame && (
                      <button
                        type="button"
                        onClick={(e) => {
                          blurIfPointerClick(e);
                          handleSwitchGame(nextGame.id);
                        }}
                        className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-xl border text-[11px] font-bold cursor-pointer"
                        style={{ borderColor: palette.uiBorderSurface, color: game.textHex }}
                      >
                        <span>Trò tiếp</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        blurIfPointerClick(e);
                        handleResetRecord();
                      }}
                      className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-xl border text-[11px] font-bold cursor-pointer"
                      style={{
                        borderColor: confirmReset ? '#EF4444' : palette.uiBorderSurface,
                        color: confirmReset ? palette.dangerResetColor : palette.surfaceMutedText,
                      }}
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>{confirmReset ? 'Xác nhận xóa?' : 'Xóa kỷ lục'}</span>
                    </button>
                    {confirmReset && (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        aria-label="Hủy xóa kỷ lục"
                        className="min-h-[38px] px-2 inline-flex items-center rounded-xl border text-[11px] font-bold cursor-pointer"
                        style={{ borderColor: palette.uiBorderSurface, color: game.textHex }}
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Game Over Overlay (Rank Grade, Earned Medal, Near-Miss Hook & Instant Restart) */}
            {phase === 'gameover' && (
              <div
                className="arcade-overlay-enter absolute inset-0 overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-5 text-center"
                style={{ backgroundColor: palette.overlayScrim }}
              >
                <div
                  className="w-full max-w-[440px] rounded-2xl border px-4 py-4 sm:px-5 sm:py-5 my-auto shadow-xl"
                  style={{
                    backgroundColor: game.surfaceHex,
                    borderColor: palette.uiBorderSurface,
                  }}
                >
                  <div
                    className="text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
                    style={{
                      color: ensureReadableTextHex(
                        isNewBest ? '#F59E0B' : '#F43F5E',
                        game.surfaceHex,
                      ),
                    }}
                  >
                    {isNewBest && <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{isNewBest ? 'Kỷ lục cá nhân mới!' : 'Kết thúc lượt chơi'}</span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-0.5">
                    <h2 className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums">
                      {hud.score.toLocaleString('vi-VN')} điểm
                    </h2>
                    {runOutcome && (
                      <span
                        className="font-display text-xl sm:text-2xl font-extrabold tracking-tight"
                        style={{
                          color: ensureReadableTextHex(
                            runOutcome.grade === 'S+'
                              ? '#38BDF8'
                              : runOutcome.grade === 'S'
                                ? '#F59E0B'
                                : runOutcome.grade === 'A'
                                  ? '#22C55E'
                                  : game.accentHex,
                            game.surfaceHex,
                          ),
                        }}
                      >
                        Hạng {runOutcome.grade}
                      </span>
                    )}
                  </div>

                  <p
                    className="mt-1 text-xs sm:text-sm font-semibold"
                    style={{ color: palette.surfaceMutedText }}
                  >
                    {overReason}
                  </p>

                  {runOutcome && runOutcome.medal !== 'none' && (
                    <div
                      className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-extrabold"
                      style={{
                        color: ensureReadableTextHex(
                          MEDAL_META_MAP[runOutcome.medal].color,
                          game.surfaceHex,
                        ),
                      }}
                    >
                      <Award className="w-4 h-4" aria-hidden="true" />
                      <span>Đạt Huy chương {MEDAL_META_MAP[runOutcome.medal].label}</span>
                    </div>
                  )}

                  {runOutcome?.nearMissText && (
                    <p
                      className="mt-1.5 text-xs font-extrabold"
                      style={{
                        color: ensureReadableTextHex(
                          palette.isLight ? '#B45309' : '#FBBF24',
                          game.surfaceHex,
                        ),
                      }}
                    >
                      {runOutcome.nearMissText}
                    </p>
                  )}

                  <div
                    className="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-bold tabular-nums"
                    style={{ borderColor: game.borderHex }}
                  >
                    <span>Kỷ lục: {record.bestScore.toLocaleString('vi-VN')}</span>
                    <span>
                      {hud.metricLabel}:{' '}
                      <strong style={{ color: palette.surfaceAccentText }}>{hud.metricValue}</strong>
                    </span>
                    {isDaily && <span>Hôm nay: {record.dailyBest.toLocaleString('vi-VN')}</span>}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      data-restart="true"
                      onClick={(e) => {
                        blurIfPointerClick(e);
                        startFreshRun(isDaily);
                      }}
                      className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl font-extrabold text-sm cursor-pointer whitespace-nowrap transition-transform active:scale-95"
                      style={{ backgroundColor: game.accentHex, color: palette.accentTextHex }}
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Chơi lại ngay [R]</span>
                    </button>
                    {onSelectGame && nextGame && (
                      <button
                        type="button"
                        onClick={(e) => {
                          blurIfPointerClick(e);
                          handleSwitchGame(nextGame.id);
                        }}
                        className="min-h-[44px] px-3.5 inline-flex items-center gap-1 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap active:scale-95"
                        style={{
                          backgroundColor: game.bgHex,
                          borderColor: palette.uiBorderSurface,
                          color: game.textHex,
                        }}
                      >
                        <span>Trò tiếp</span>
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        blurIfPointerClick(e);
                        handleExit();
                      }}
                      className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap active:scale-95"
                      style={{
                        backgroundColor: game.bgHex,
                        borderColor: palette.uiBorderSurface,
                        color: game.textHex,
                      }}
                    >
                      <Home className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Về kho</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Adaptive Multi-Touch Mobile Controls */}
          <div className="w-full max-w-[560px] mt-2.5 lg:hidden">
            {game.mobilePad === 'dpad' && (
              <div className="flex items-center justify-center gap-3">
                <div className="grid grid-cols-3 gap-2 w-[216px]">
                  <div />
                  <button
                    type="button"
                    aria-label="Lên"
                    {...holdKey('ArrowUp')}
                    className="game-touch-surface min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer transition-transform duration-75 active:scale-95"
                    style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                  >
                    <ArrowUp className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label="Trái"
                    {...holdKey('ArrowLeft')}
                    className="game-touch-surface min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer transition-transform duration-75 active:scale-95"
                    style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                  >
                    <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Xuống"
                    {...holdKey('ArrowDown')}
                    className="game-touch-surface min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer transition-transform duration-75 active:scale-95"
                    style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                  >
                    <ArrowDown className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Phải"
                    {...holdKey('ArrowRight')}
                    className="game-touch-surface min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer transition-transform duration-75 active:scale-95"
                    style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                  >
                    <ArrowRight className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
                {game.actionLabel && (
                  <button
                    type="button"
                    {...holdKey('Space')}
                    className="game-touch-surface min-h-[58px] min-w-[88px] px-4 rounded-xl font-extrabold text-xs cursor-pointer transition-transform duration-75 active:scale-95"
                    style={{ backgroundColor: game.accentHex, color: palette.accentTextHex }}
                  >
                    {game.actionLabel}
                  </button>
                )}
              </div>
            )}

            {game.mobilePad === 'lr-action' && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  {...holdKey('ArrowLeft')}
                  className="game-touch-surface min-h-[48px] rounded-xl border flex items-center justify-center font-bold text-xs cursor-pointer transition-transform duration-75 active:scale-95"
                  style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                >
                  <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Trái
                </button>
                <button
                  type="button"
                  {...holdKey('Space')}
                  className="game-touch-surface min-h-[48px] rounded-xl font-extrabold text-xs cursor-pointer transition-transform duration-75 active:scale-95"
                  style={{ backgroundColor: game.accentHex, color: palette.accentTextHex }}
                >
                  {game.actionLabel || 'Kỹ năng'}
                </button>
                <button
                  type="button"
                  {...holdKey('ArrowRight')}
                  className="game-touch-surface min-h-[48px] rounded-xl border flex items-center justify-center font-bold text-xs cursor-pointer transition-transform duration-75 active:scale-95"
                  style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                >
                  Phải <ArrowRight className="w-4 h-4 ml-1" aria-hidden="true" />
                </button>
              </div>
            )}

            {game.mobilePad === 'action2' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  {...holdKey('ArrowLeft')}
                  className="game-touch-surface min-h-[48px] rounded-xl border font-extrabold text-xs cursor-pointer transition-transform duration-75 active:scale-95"
                  style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                >
                  {game.actionLabel || 'Trái / Đổi'}
                </button>
                <button
                  type="button"
                  {...holdKey('ArrowRight')}
                  className="game-touch-surface min-h-[48px] rounded-xl font-extrabold text-xs cursor-pointer transition-transform duration-75 active:scale-95"
                  style={{ backgroundColor: game.accentHex, color: palette.accentTextHex }}
                >
                  {game.secondaryLabel || 'Phải / Kích'}
                </button>
              </div>
            )}

            {game.mobilePad === 'lanes4' && (
              <div className="grid grid-cols-4 gap-2">
                {(['Digit1', 'Digit2', 'Digit3', 'Digit4'] as const).map((code, idx) => (
                  <button
                    key={code}
                    type="button"
                    aria-label={`Làn ${idx + 1}`}
                    {...holdKey(code)}
                    className="game-touch-surface min-h-[48px] rounded-xl border font-extrabold text-sm cursor-pointer transition-transform duration-75 active:scale-95"
                    style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            {game.mobilePad === 'lanes5' && (
              <div className="grid grid-cols-5 gap-1.5">
                {(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'] as const).map((code, idx) => (
                  <button
                    key={code}
                    type="button"
                    aria-label={`Ô ${idx + 1}`}
                    {...holdKey(code)}
                    className="game-touch-surface min-h-[48px] rounded-xl border font-extrabold text-sm cursor-pointer transition-transform duration-75 active:scale-95"
                    style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            {game.mobilePad === 'tap-only' && (
              <p className="text-center text-[11px] font-semibold" style={{ color: palette.bgMutedText }}>
                {game.controlsMobile}
              </p>
            )}
          </div>
        </section>

        {/* Right Panel: Live HUD, Records & Reset (Desktop) */}
        <aside
          className="hidden lg:flex flex-col gap-3 rounded-2xl border p-4"
          style={{ backgroundColor: game.surfaceHex, borderColor: palette.uiBorderBg }}
        >
          <div>
            <div
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: palette.surfaceMutedText }}
            >
              Điểm hiện tại
            </div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            {liveFever.tier > 0 ? (
              <div
                className="text-xs font-extrabold mt-0.5 tabular-nums inline-flex items-center gap-1"
                style={{ color: liveFeverText }}
              >
                <Flame className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>{liveFever.label}</span>
              </div>
            ) : (
              hud.combo > 1 && (
                <div
                  className="text-xs font-extrabold mt-0.5 tabular-nums"
                  style={{ color: palette.surfaceAccentText }}
                >
                  Chuỗi ×{hud.combo}
                </div>
              )
            )}

            {/* Next Medal Milestone Bar (GPU transform scaleX + accessible progressbar) */}
            <div className="mt-2.5">
              <div className="flex items-center justify-between text-[10px] font-bold tabular-nums">
                <span className="inline-flex items-center gap-1" style={{ color: palette.surfaceMutedText }}>
                  <Award
                    className="w-3 h-3"
                    style={{ color: nextMedalText }}
                    aria-hidden="true"
                  />
                  {nextMedal.next ? `Mốc ${nextMedal.next.label}` : 'Đỉnh Kim Cương'}
                </span>
                <span style={{ color: nextMedalText }}>
                  {nextMedal.next ? nextMedal.next.minScore.toLocaleString('vi-VN') : 'MAX'}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Tiến độ huy chương tiếp theo"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(nextMedal.progress * 100)}
                className="mt-1 h-2 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: game.bgHex, border: `1px solid ${palette.uiBorderSurface}` }}
              >
                <div
                  className="h-full w-full rounded-full origin-left transition-transform duration-150"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, nextMedal.progress))})`,
                    backgroundColor: nextMedalBarColor,
                  }}
                />
              </div>
            </div>
          </div>

          <div
            className="pt-2.5 border-t flex items-center justify-between"
            style={{ borderColor: game.borderHex }}
          >
            <span className="text-xs font-bold" style={{ color: palette.surfaceMutedText }}>
              Mạng sống
            </span>
            <span
              className="inline-flex items-center gap-1"
              style={{ color: palette.heartColor }}
              role="img"
              aria-label={`Mạng sống: ${hud.lives} trên ${hud.maxLives}`}
            >
              {Array.from({ length: Math.max(0, hud.maxLives) }).map((_, i) => (
                <Heart
                  key={i}
                  aria-hidden="true"
                  className={`w-4 h-4 ${i < hud.lives ? 'fill-current' : 'opacity-20'}`}
                />
              ))}
            </span>
          </div>

          <div
            className="pt-2.5 border-t flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"
            style={{ borderColor: game.borderHex }}
          >
            <span className="text-xs font-bold whitespace-nowrap" style={{ color: palette.surfaceMutedText }}>
              {hud.metricLabel}
            </span>
            <span
              className="text-xs font-extrabold tabular-nums whitespace-nowrap ml-auto"
              style={{ color: palette.surfaceAccentText }}
            >
              {hud.metricValue}
            </span>
          </div>

          <div className="pt-2.5 border-t space-y-1.5" style={{ borderColor: game.borderHex }}>
            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1 font-bold"
                style={{ color: palette.surfaceMutedText }}
              >
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" /> Kỷ lục
              </span>
              <span className="font-extrabold tabular-nums">
                {record.bestScore.toLocaleString('vi-VN')}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1 font-bold"
                style={{ color: palette.surfaceMutedText }}
              >
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Hôm nay
              </span>
              <span className="font-extrabold tabular-nums">
                {record.dailyBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <div
            className="pt-2.5 border-t flex flex-col gap-2"
            style={{ borderColor: game.borderHex }}
          >
            <button
              type="button"
              onClick={(e) => {
                blurIfPointerClick(e);
                startFreshRun(isDaily);
              }}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl font-extrabold text-xs cursor-pointer whitespace-nowrap transition-transform active:scale-[0.98]"
              style={{ backgroundColor: game.accentHex, color: palette.accentTextHex }}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chơi lại [R]</span>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  blurIfPointerClick(e);
                  handleResetRecord();
                }}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors"
                style={{
                  borderColor: confirmReset ? '#EF4444' : palette.uiBorderSurface,
                  color: confirmReset ? palette.dangerResetColor : palette.surfaceMutedText,
                }}
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>{confirmReset ? 'Bấm lần nữa để xóa' : 'Xóa kỷ lục đã lưu'}</span>
              </button>
              {confirmReset && (
                <button
                  type="button"
                  aria-label="Hủy xóa kỷ lục"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[38px] px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer"
                  style={{ borderColor: palette.uiBorderSurface, color: game.textHex }}
                >
                  Hủy
                </button>
              )}
            </div>
            <div aria-live="polite" className="sr-only">
              {resetNotice}
            </div>
          </div>
        </aside>
      </main>

      <footer
        className="w-full max-w-[1240px] mx-auto text-center text-[11px] font-medium pt-2 shrink-0"
        style={{ color: palette.bgMutedText }}
      >
        Chơi 100% offline · Tự động lưu kỷ lục · Hỗ trợ Thử thách mỗi ngày ({todayKey})
      </footer>
    </div>
  );
}
