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
} from 'lucide-react';
import { arcadeAudio } from '../core/audio';
import { JuiceSystem } from '../core/juice';
import {
  computeFeverState,
  ensureReadableTextHex,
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
const GAMEOVER_KEY_GUARD_MS = 300;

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
  const heldTouchKeysRef = useRef<Set<string>>(new Set());
  const justPressedRef = useRef<Set<string>>(new Set());
  const pointerRef = useRef({
    x: PACK_W / 2,
    y: PACK_H / 2,
    down: false,
    justClicked: false,
  });

  const [phase, setPhase] = useState<RunPhase>('title');
  const phaseRef = useRef<RunPhase>('title');
  const [isDaily, setIsDaily] = useState<boolean>(() => Boolean(initialDaily));
  const isDailyRef = useRef<boolean>(Boolean(initialDaily));
  const gameOverAtRef = useRef<number>(0);

  const [record, setRecord] = useState<Pack30Record>(() => loadPack30Record(game.id));
  const [isFav, setIsFav] = useState<boolean>(() => loadFavoriteGames().includes(game.id));
  const [isNewBest, setIsNewBest] = useState(false);
  const [runOutcome, setRunOutcome] = useState<RunOutcome | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [overReason, setOverReason] = useState('');
  const feverRef = useRef({ lastScore: 0, lastTier: 0, pulsePhase: 0 });
  const [hud, setHud] = useState<Pack30HudStats>(() => {
    const initS = game.init(createGameRng(game.id, Boolean(initialDaily)));
    stateRef.current = initS;
    return game.getHud(initS);
  });

  const { prevGame, nextGame } = useMemo(() => {
    const idx = PACK30_GAMES.findIndex((g) => g.id === game.id);
    if (idx < 0) return { prevGame: null, nextGame: null };
    return {
      prevGame: PACK30_GAMES[(idx - 1 + PACK30_GAMES.length) % PACK30_GAMES.length],
      nextGame: PACK30_GAMES[(idx + 1) % PACK30_GAMES.length],
    };
  }, [game.id]);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    isDailyRef.current = isDaily;
  }, [isDaily]);

  const startFreshRun = useCallback(
    (dailyMode: boolean) => {
      const rng = createGameRng(game.id, dailyMode);
      const fresh = game.init(rng);
      stateRef.current = fresh;
      juiceRef.current.reset();
      feverRef.current = { lastScore: fresh.score, lastTier: 0, pulsePhase: 0 };
      keysRef.current.clear();
      heldTouchKeysRef.current.clear();
      justPressedRef.current.clear();
      pointerRef.current.justClicked = false;
      pointerRef.current.down = false;
      gameOverAtRef.current = 0;
      setOverReason('');
      setIsNewBest(false);
      setRunOutcome(null);
      setConfirmReset(false);
      setHud(game.getHud(fresh));
      setPhase('playing');
      arcadeAudio.playTap(440);
    },
    [game],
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
    heldTouchKeysRef.current.clear();
    justPressedRef.current.clear();
    pointerRef.current.down = false;
    pointerRef.current.justClicked = false;
    gameOverAtRef.current = 0;
    setRecord(loadPack30Record(game.id));
    setIsFav(loadFavoriteGames().includes(game.id));
    setHud(game.getHud(fresh));
    setOverReason('');
    setIsNewBest(false);
    setRunOutcome(null);
    setConfirmReset(false);
    setPhase(autoStart ? 'playing' : 'title');
  }, [game, initialDaily]);

  const handleToggleFav = useCallback(() => {
    const updated = toggleFavoriteGame(game.id);
    setIsFav(updated.includes(game.id));
    arcadeAudio.playTap(520);
  }, [game.id]);

  const handleResetRecord = useCallback(() => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    const freshRec = resetPack30Record(game.id);
    setRecord(freshRec);
    setConfirmReset(false);
    arcadeAudio.playTap(260);
  }, [confirmReset, game.id]);

  // Keyboard bindings & global input unsticking (blur / visibilitychange / pointerup outside canvas)
  useEffect(() => {
    const preventCodes = new Set([
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ]);
    const onKeyDown = (e: KeyboardEvent) => {
      if (preventCodes.has(e.code)) e.preventDefault();

      if (e.code === 'KeyM' && !e.repeat) {
        onToggleMute();
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) {
          if (phaseRef.current === 'playing') setPhase('paused');
          else if (phaseRef.current === 'paused') setPhase('playing');
        }
        return;
      }

      if (phaseRef.current === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
        if (!e.repeat) startFreshRun(isDailyRef.current);
        return;
      }

      if (phaseRef.current === 'gameover') {
        if (e.code === 'KeyR' && !e.repeat) {
          startFreshRun(isDailyRef.current);
          return;
        }
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
          if (performance.now() - gameOverAtRef.current >= GAMEOVER_KEY_GUARD_MS) {
            startFreshRun(isDailyRef.current);
          }
          return;
        }
      }

      if (phaseRef.current === 'playing' && e.code === 'KeyR' && !e.repeat) {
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
      heldTouchKeysRef.current.clear();
      justPressedRef.current.clear();
      pointerRef.current.down = false;
      pointerRef.current.justClicked = false;
    };

    const onGlobalPointerEnd = () => {
      pointerRef.current.down = false;
      if (heldTouchKeysRef.current.size > 0) {
        for (const k of heldTouchKeysRef.current) {
          keysRef.current.delete(k);
        }
        heldTouchKeysRef.current.clear();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        releaseAllInputs();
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
  }, [onToggleMute, startFreshRun]);

  // Fixed-timestep 60Hz Accumulator Canvas Loop (frame-rate independent on 30Hz/60Hz/120Hz/144Hz)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = PACK_W * dpr;
    canvas.height = PACK_H * dpr;

    let rafId = 0;
    let lastTs = performance.now();
    let accumulator = 0;
    let hudTimer = 0;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const s = stateRef.current;
      const juice = juiceRef.current;

      if (s && phaseRef.current === 'playing') {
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

        if (s.over) {
          const prevBest = loadPack30Record(game.id).bestScore;
          const outcome = evaluateRunOutcome(s.score, prevBest);
          const updated = savePack30Record(game.id, s.score, isDailyRef.current, true);
          pointerRef.current.down = false;
          pointerRef.current.justClicked = false;
          keysRef.current.clear();
          heldTouchKeysRef.current.clear();
          gameOverAtRef.current = performance.now();
          setRecord(updated);
          setIsNewBest(outcome.isNewBest);
          setRunOutcome(outcome);
          setOverReason(s.overReason || 'Trò chơi kết thúc!');
          setHud(game.getHud(s));
          setPhase('gameover');
          if (outcome.isNewBest) {
            arcadeAudio.playNewBest();
          }
        } else {
          hudTimer += rawDt;
          if (hudTimer >= 0.08) {
            hudTimer = 0;
            setHud(game.getHud(s));
          }
        }
      } else {
        accumulator = 0;
        // Keep ambient scene effects (waves, stars, flames, lanterns) gently alive on the Title screen
        if (s && phaseRef.current === 'title') {
          s.elapsed += rawDt * 0.78;
        }
      }

      // Render HiDPI scene with damped quadratic-trauma shake + elastic punch-zoom + luminous Fever frame
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
            // Outer warm glow perimeter
            ctx.strokeStyle = fever.color;
            ctx.globalAlpha = 0.14 + pulse * 0.16;
            ctx.lineWidth = 10 + fever.tier * 2;
            ctx.strokeRect(5, 5, PACK_W - 10, PACK_H - 10);

            // Crisp inner Fever rim
            ctx.globalAlpha = 0.36 + pulse * 0.3;
            ctx.lineWidth = 2.6 + fever.tier * 0.8;
            ctx.strokeRect(3, 3, PACK_W - 6, PACK_H - 6);

            // Two racing luminous energy comets orbiting the frame perimeter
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

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [game]);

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
    const pt = toCanvasCoords(e.clientX, e.clientY);
    pointerRef.current.x = pt.x;
    pointerRef.current.y = pt.y;
  };

  const handlePointerUp = () => {
    pointerRef.current.down = false;
  };

  const holdKey = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      if (phaseRef.current !== 'playing') return;
      justPressedRef.current.add(code);
      keysRef.current.add(code);
      heldTouchKeysRef.current.add(code);
    },
    onPointerUp: () => {
      keysRef.current.delete(code);
      heldTouchKeysRef.current.delete(code);
    },
    onPointerLeave: () => {
      keysRef.current.delete(code);
      heldTouchKeysRef.current.delete(code);
    },
    onPointerCancel: () => {
      keysRef.current.delete(code);
      heldTouchKeysRef.current.delete(code);
    },
  });

  const isLight = game.theme === 'light';
  const todayKey = getDailyDateKey();
  const catalogCode = String(game.number + 10).padStart(2, '0');
  const accentTextHex = getContrastTextHex(game.accentHex);
  const scrimSolidHex = isLight ? '#FAF5EB' : '#0A0E18';
  const overlayScrim = isLight ? 'rgba(250, 245, 235, 0.90)' : 'rgba(10, 14, 24, 0.85)';
  const bgMutedText = ensureReadableTextHex(game.mutedHex, game.bgHex);
  const surfaceAccentText = ensureReadableTextHex(game.accentHex, game.surfaceHex);
  const surfaceMutedText = ensureReadableTextHex(game.mutedHex, game.surfaceHex);
  const scrimAccentText = ensureReadableTextHex(game.accentHex, scrimSolidHex);
  const scrimMutedText = ensureReadableTextHex(game.mutedHex, scrimSolidHex);
  const liveFever = computeFeverState(hud.combo);
  const liveFeverText = ensureReadableTextHex(liveFever.color, game.surfaceHex);
  const nextMedal = getNextMedalInfo(hud.score);
  const nextMedalRawColor = nextMedal.next ? nextMedal.next.color : MEDAL_META_MAP.diamond.color;
  const nextMedalText = ensureReadableTextHex(nextMedalRawColor, game.surfaceHex);

  return (
    <div
      className="h-dvh w-screen overflow-y-auto overflow-x-hidden flex flex-col justify-between px-3 py-2.5 sm:px-5 sm:py-3.5"
      style={{ backgroundColor: game.bgHex, color: game.textHex }}
    >
      {/* Top Bar */}
      <header className="w-full max-w-[1240px] mx-auto flex items-center justify-between gap-2 shrink-0 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="exit-hub-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onExitToHub();
            }}
            className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold transition-opacity hover:opacity-90 cursor-pointer shrink-0 whitespace-nowrap"
            style={{
              backgroundColor: game.surfaceHex,
              borderColor: game.borderHex,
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
            <p className="text-[11px] font-semibold truncate" style={{ color: bgMutedText }}>
              {game.categoryLabel} · Độ khó: {game.difficulty}
              {isDaily ? ` · Thử thách ngày ${todayKey}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onSelectGame && prevGame && nextGame && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                aria-label={`Trò trước: ${prevGame.title}`}
                title={`Trò trước: ${prevGame.title}`}
                data-testid="prev-game-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectGame(prevGame.id);
                }}
                className="min-h-[38px] px-2 sm:px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs font-bold cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                style={{
                  backgroundColor: game.surfaceHex,
                  borderColor: game.borderHex,
                  color: game.textHex,
                }}
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Trước</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={`Trò tiếp: ${nextGame.title}`}
                title={`Trò tiếp: ${nextGame.title}`}
                data-testid="next-game-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectGame(nextGame.id);
                }}
                className="min-h-[38px] px-2 sm:px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs font-bold cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                style={{
                  backgroundColor: game.surfaceHex,
                  borderColor: game.borderHex,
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
            tabIndex={-1}
            aria-label={isFav ? `Bỏ yêu thích ${game.title}` : `Yêu thích ${game.title}`}
            aria-pressed={isFav}
            data-testid="runner-fav-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleFav();
            }}
            className="min-h-[38px] px-2.5 inline-flex items-center justify-center rounded-xl border text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: game.surfaceHex,
              borderColor: game.borderHex,
              color: game.textHex,
            }}
          >
            <Star
              className={`w-4 h-4 ${
                isFav ? 'text-[#F5AA33] fill-[#F5AA33]' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {phase === 'playing' && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Tạm dừng"
              onClick={(e) => {
                e.currentTarget.blur();
                setPhase('paused');
              }}
              className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: game.surfaceHex,
                borderColor: game.borderHex,
                color: game.textHex,
              }}
            >
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Dừng [P]</span>
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: game.surfaceHex,
              borderColor: game.borderHex,
              color: game.textHex,
            }}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Desktop Layout (strict max-w-[1240px] + safe canvas sizing) */}
      <main className="w-full max-w-[1240px] mx-auto my-auto grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)_228px] gap-3.5 items-center">
        {/* Left Panel: Rules, Twist & Controls (Desktop) */}
        <aside
          className="hidden lg:flex flex-col gap-3 rounded-2xl border p-4"
          style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
        >
          <div>
            <div
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: surfaceAccentText }}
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
              style={{ color: surfaceAccentText }}
            >
              Điểm độc đáo (Twist)
            </div>
            <p className="mt-1 text-xs leading-relaxed font-medium" style={{ color: surfaceMutedText }}>
              {game.twist}
            </p>
          </div>

          <div className="pt-2.5 border-t" style={{ borderColor: game.borderHex }}>
            <div
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: surfaceAccentText }}
            >
              Điều khiển
            </div>
            <p
              className="mt-1 text-xs leading-relaxed font-semibold"
              style={{ color: game.textHex }}
            >
              {game.controlsPc}
            </p>
            <p className="mt-1 text-[11px]" style={{ color: surfaceMutedText }}>
              Phím [R] chơi lại ngay · [P] tạm dừng · [M] âm thanh
            </p>
          </div>
        </aside>

        {/* Center Canvas Stage */}
        <section className="flex flex-col items-center justify-center min-w-0 w-full">
          {/* Compact Mobile HUD Strip */}
          <div
            className="w-full flex lg:hidden items-center justify-between gap-2 px-3 py-2 mb-2 rounded-xl border text-xs font-bold"
            style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
          >
            <span className="tabular-nums">Điểm: {hud.score.toLocaleString('vi-VN')}</span>
            <span className="tabular-nums truncate" style={{ color: surfaceAccentText }}>
              {hud.metricValue}
            </span>
            <span className="inline-flex items-center gap-0.5 text-rose-500 shrink-0">
              {Array.from({ length: Math.max(0, hud.maxLives) }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-3.5 h-3.5 ${i < hud.lives ? 'fill-current' : 'opacity-25'}`}
                />
              ))}
            </span>
          </div>

          {/* Safe Responsive Canvas Wrapper */}
          <div
            className="relative rounded-2xl overflow-hidden border select-none"
            style={{
              width: 'min(100%, 660px)',
              maxWidth: '100%',
              aspectRatio: `${PACK_W} / ${PACK_H}`,
              borderColor: game.borderHex,
              backgroundColor: game.bgHex,
              boxShadow: isLight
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
              className="block w-full h-full touch-none cursor-crosshair"
            />

            {/* Danger Indicator */}
            {phase === 'playing' && hud.dangerText && (
              <div className="pointer-events-none absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-black tracking-wide">
                {hud.dangerText}
              </div>
            )}

            {/* Start / Title Overlay (Clean Scrim, Zero backdrop-blur) */}
            {phase === 'title' && (
              <div
                className="arcade-overlay-enter absolute inset-0 flex flex-col items-center justify-center p-5 text-center"
                style={{ backgroundColor: overlayScrim }}
              >
                <div
                  className="text-[11px] font-extrabold uppercase tracking-wider"
                  style={{ color: scrimAccentText }}
                >
                  Trò #{catalogCode} · {game.categoryLabel} · {game.difficulty}
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-black tracking-tight mt-1">
                  {game.title}
                </h2>
                <p className="mt-2 max-w-md text-xs sm:text-sm font-semibold leading-relaxed">
                  {game.rule5s}
                </p>
                <p
                  className="mt-1.5 max-w-md text-xs leading-relaxed"
                  style={{ color: scrimMutedText }}
                >
                  {game.twist}
                </p>

                {/* Daily Seed Mode Selector */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsDaily(false)}
                    className="min-h-[36px] px-3 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: !isDaily ? game.accentHex : game.surfaceHex,
                      borderColor: game.borderHex,
                      color: !isDaily ? accentTextHex : game.textHex,
                    }}
                  >
                    Chơi tự do
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDaily(true)}
                    className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: isDaily ? game.accentHex : game.surfaceHex,
                      borderColor: game.borderHex,
                      color: isDaily ? accentTextHex : game.textHex,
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
                    e.currentTarget.blur();
                    startFreshRun(isDaily);
                  }}
                  className="mt-4 min-h-[44px] px-7 inline-flex items-center gap-2 rounded-xl font-black text-sm shadow-lg transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: game.accentHex, color: accentTextHex }}
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Bắt đầu chơi [Space]</span>
                </button>
              </div>
            )}

            {/* Pause Overlay (Clean Scrim, Zero backdrop-blur + Quick Rules for Mobile) */}
            {phase === 'paused' && (
              <div
                className="arcade-overlay-enter absolute inset-0 flex flex-col items-center justify-center p-5 text-center"
                style={{ backgroundColor: overlayScrim }}
              >
                <h2 className="font-display text-2xl font-black">Đang tạm dừng</h2>
                <div
                  className="mt-2.5 max-w-md rounded-xl border px-3.5 py-2.5 text-left text-xs space-y-1"
                  style={{
                    backgroundColor: game.surfaceHex,
                    borderColor: game.borderHex,
                  }}
                >
                  <div className="font-bold" style={{ color: game.textHex }}>
                    {game.rule5s}
                  </div>
                  <div className="text-[11px]" style={{ color: surfaceMutedText }}>
                    Điều khiển: {game.controlsMobile || game.controlsPc}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setPhase('playing');
                    }}
                    className="min-h-[42px] px-5 inline-flex items-center gap-1.5 rounded-xl font-extrabold text-xs cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: game.accentHex, color: accentTextHex }}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Tiếp tục [P]</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      startFreshRun(isDaily);
                    }}
                    className="min-h-[42px] px-4 inline-flex items-center gap-1.5 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: game.surfaceHex,
                      borderColor: game.borderHex,
                      color: game.textHex,
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Chơi lại</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onExitToHub();
                    }}
                    className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: game.surfaceHex,
                      borderColor: game.borderHex,
                      color: game.textHex,
                    }}
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>Về kho</span>
                  </button>
                </div>
              </div>
            )}

            {/* Game Over Overlay (Rank Grade, Earned Medal, Near-Miss Hook & Instant Restart) */}
            {phase === 'gameover' && (
              <div
                className="arcade-overlay-enter absolute inset-0 flex flex-col items-center justify-center p-5 text-center"
                style={{ backgroundColor: overlayScrim }}
              >
                <div
                  className="text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5"
                  style={{
                    color: ensureReadableTextHex(
                      isNewBest ? '#F59E0B' : '#F43F5E',
                      scrimSolidHex,
                    ),
                  }}
                >
                  {isNewBest && <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{isNewBest ? 'Kỷ lục cá nhân mới!' : 'Kết thúc lượt chơi'}</span>
                </div>

                <div className="mt-1 flex items-baseline justify-center gap-3">
                  <h2 className="font-display text-3xl sm:text-4xl font-black tabular-nums">
                    {hud.score.toLocaleString('vi-VN')} điểm
                  </h2>
                  {runOutcome && (
                    <span
                      className="font-display text-xl sm:text-2xl font-black tracking-tight"
                      style={{
                        color: ensureReadableTextHex(
                          runOutcome.grade === 'S+'
                            ? '#38BDF8'
                            : runOutcome.grade === 'S'
                              ? '#F59E0B'
                              : runOutcome.grade === 'A'
                                ? '#22C55E'
                                : game.accentHex,
                          scrimSolidHex,
                        ),
                      }}
                    >
                      Hạng {runOutcome.grade}
                    </span>
                  )}
                </div>

                <p
                  className="mt-1 max-w-sm text-xs sm:text-sm font-semibold"
                  style={{ color: scrimMutedText }}
                >
                  {overReason}
                </p>

                {runOutcome && runOutcome.medal !== 'none' && (
                  <div
                    className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-extrabold"
                    style={{
                      color: ensureReadableTextHex(
                        MEDAL_META_MAP[runOutcome.medal].color,
                        scrimSolidHex,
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
                        isLight ? '#B45309' : '#FBBF24',
                        scrimSolidHex,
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
                    <strong style={{ color: scrimAccentText }}>{hud.metricValue}</strong>
                  </span>
                  {isDaily && <span>Hôm nay: {record.dailyBest.toLocaleString('vi-VN')}</span>}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    data-restart="true"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      startFreshRun(isDaily);
                    }}
                    className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl font-black text-sm cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: game.accentHex, color: accentTextHex }}
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Chơi lại ngay [R]</span>
                  </button>
                  {onSelectGame && nextGame && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectGame(nextGame.id);
                      }}
                      className="min-h-[44px] px-3.5 inline-flex items-center gap-1 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: game.surfaceHex,
                        borderColor: game.borderHex,
                        color: game.textHex,
                      }}
                    >
                      <span>Trò tiếp</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onExitToHub();
                    }}
                    className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-xl border font-bold text-xs cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: game.surfaceHex,
                      borderColor: game.borderHex,
                      color: game.textHex,
                    }}
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>Về kho</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Adaptive Mobile Touch Controls */}
          <div className="w-full max-w-[560px] mt-2.5 lg:hidden">
            {game.mobilePad === 'dpad' && (
              <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto">
                <div />
                <button
                  type="button"
                  aria-label="Lên"
                  {...holdKey('ArrowUp')}
                  className="min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer active:scale-95"
                  style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                >
                  <ArrowUp className="w-5 h-5" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label="Trái"
                  {...holdKey('ArrowLeft')}
                  className="min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer active:scale-95"
                  style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Xuống"
                  {...holdKey('ArrowDown')}
                  className="min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer active:scale-95"
                  style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                >
                  <ArrowDown className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Phải"
                  {...holdKey('ArrowRight')}
                  className="min-h-[46px] rounded-xl border flex items-center justify-center cursor-pointer active:scale-95"
                  style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            )}

            {game.mobilePad === 'lr-action' && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  {...holdKey('ArrowLeft')}
                  className="min-h-[46px] rounded-xl border flex items-center justify-center font-bold text-xs cursor-pointer"
                  style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                >
                  <ArrowLeft className="w-4 h-4 mr-1" /> Trái
                </button>
                <button
                  type="button"
                  {...holdKey('Space')}
                  className="min-h-[46px] rounded-xl font-extrabold text-xs cursor-pointer"
                  style={{ backgroundColor: game.accentHex, color: accentTextHex }}
                >
                  {game.actionLabel || 'Kỹ năng'}
                </button>
                <button
                  type="button"
                  {...holdKey('ArrowRight')}
                  className="min-h-[46px] rounded-xl border flex items-center justify-center font-bold text-xs cursor-pointer"
                  style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                >
                  Phải <ArrowRight className="w-4 h-4 ml-1" />
                </button>
              </div>
            )}

            {game.mobilePad === 'action2' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  {...holdKey('ArrowLeft')}
                  className="min-h-[46px] rounded-xl border font-extrabold text-xs cursor-pointer"
                  style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                >
                  {game.actionLabel || 'Trái / Đổi'}
                </button>
                <button
                  type="button"
                  {...holdKey('ArrowRight')}
                  className="min-h-[46px] rounded-xl font-extrabold text-xs cursor-pointer"
                  style={{ backgroundColor: game.accentHex, color: accentTextHex }}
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
                    {...holdKey(code)}
                    className="min-h-[46px] rounded-xl border font-black text-sm cursor-pointer active:scale-95"
                    style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            {game.mobilePad === 'tap-only' && (
              <p className="text-center text-[11px] font-semibold" style={{ color: bgMutedText }}>
                {game.controlsMobile}
              </p>
            )}
          </div>
        </section>

        {/* Right Panel: Live HUD, Records & Reset (Desktop) */}
        <aside
          className="hidden lg:flex flex-col gap-3 rounded-2xl border p-4"
          style={{ backgroundColor: game.surfaceHex, borderColor: game.borderHex }}
        >
          <div>
            <div
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: surfaceMutedText }}
            >
              Điểm hiện tại
            </div>
            <div className="font-display text-3xl font-black tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            {liveFever.tier > 0 ? (
              <div
                className="text-xs font-black mt-0.5 tabular-nums inline-flex items-center gap-1"
                style={{ color: liveFeverText }}
              >
                <Flame className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>{liveFever.label}</span>
              </div>
            ) : (
              hud.combo > 1 && (
                <div
                  className="text-xs font-extrabold mt-0.5 tabular-nums"
                  style={{ color: surfaceAccentText }}
                >
                  Chuỗi ×{hud.combo}
                </div>
              )
            )}

            {/* Next Medal Milestone Bar */}
            <div className="mt-2.5">
              <div className="flex items-center justify-between text-[10px] font-bold tabular-nums">
                <span className="inline-flex items-center gap-1" style={{ color: surfaceMutedText }}>
                  <Award
                    className="w-3 h-3"
                    style={{
                      color: nextMedalText,
                    }}
                    aria-hidden="true"
                  />
                  {nextMedal.next ? `Mốc ${nextMedal.next.label}` : 'Đỉnh Kim Cương'}
                </span>
                <span
                  style={{
                    color: nextMedalText,
                  }}
                >
                  {nextMedal.next ? nextMedal.next.minScore.toLocaleString('vi-VN') : 'MAX'}
                </span>
              </div>
              <div
                className="mt-1 h-1.5 w-full rounded-full overflow-hidden"
                style={{ backgroundColor: game.borderHex }}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{
                    width: `${Math.round(nextMedal.progress * 100)}%`,
                    backgroundColor: nextMedal.next
                      ? nextMedal.next.color
                      : MEDAL_META_MAP.diamond.color,
                  }}
                />
              </div>
            </div>
          </div>

          <div
            className="pt-2.5 border-t flex items-center justify-between"
            style={{ borderColor: game.borderHex }}
          >
            <span className="text-xs font-bold" style={{ color: surfaceMutedText }}>
              Mạng sống
            </span>
            <span className="inline-flex items-center gap-1 text-rose-500">
              {Array.from({ length: Math.max(0, hud.maxLives) }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 ${i < hud.lives ? 'fill-current' : 'opacity-20'}`}
                />
              ))}
            </span>
          </div>

          <div
            className="pt-2.5 border-t flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"
            style={{ borderColor: game.borderHex }}
          >
            <span className="text-xs font-bold whitespace-nowrap" style={{ color: surfaceMutedText }}>
              {hud.metricLabel}
            </span>
            <span
              className="text-xs font-black tabular-nums whitespace-nowrap ml-auto"
              style={{ color: surfaceAccentText }}
            >
              {hud.metricValue}
            </span>
          </div>

          <div className="pt-2.5 border-t space-y-1.5" style={{ borderColor: game.borderHex }}>
            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1 font-bold"
                style={{ color: surfaceMutedText }}
              >
                <Trophy className="w-3.5 h-3.5" /> Kỷ lục
              </span>
              <span className="font-black tabular-nums">
                {record.bestScore.toLocaleString('vi-VN')}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span
                className="inline-flex items-center gap-1 font-bold"
                style={{ color: surfaceMutedText }}
              >
                <Calendar className="w-3.5 h-3.5" /> Hôm nay
              </span>
              <span className="font-black tabular-nums">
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
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                startFreshRun(isDaily);
              }}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl font-extrabold text-xs cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: game.accentHex, color: accentTextHex }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Chơi lại [R]</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleResetRecord();
              }}
              className="w-full min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap"
              style={{
                borderColor: confirmReset ? '#EF4444' : game.borderHex,
                color: confirmReset ? ensureReadableTextHex('#EF4444', game.surfaceHex) : surfaceMutedText,
              }}
            >
              <Trash2 className="w-3 h-3" />
              <span>{confirmReset ? 'Bấm lần nữa để xóa' : 'Xóa kỷ lục đã lưu'}</span>
            </button>
          </div>
        </aside>
      </main>

      <footer
        className="w-full max-w-[1240px] mx-auto text-center text-[11px] font-medium pt-2 shrink-0"
        style={{ color: bgMutedText }}
      >
        Chơi 100% offline · Tự động lưu kỷ lục · Hỗ trợ Thử thách mỗi ngày ({todayKey})
      </footer>
    </div>
  );
}
