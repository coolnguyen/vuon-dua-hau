import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  LayoutGrid,
  Pause,
  RotateCcw,
  Trophy,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AIM_KEY_SPEED,
  COMBO_WINDOW,
  FRUITS,
  type GamePhase,
  MAX_SHAKE_CHARGES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { suikaSoundEngine } from './audio';
import {
  createSuikaWorld,
  dropCurrentFruit,
  setAimX,
  stepSuikaWorld,
  type SuikaWorld,
  swapCurrentWithNext,
  triggerCrateShake,
} from './physics';
import { SuikaRenderer } from './renderer';
import { loadSuikaRecord, saveSuikaRecord, type SuikaRecord } from './storage';
import { FruitIcon } from './FruitIcon';
import { EvolutionPanel } from './EvolutionPanel';
import { type SuikaRunSummary, SuikaStatusModal } from './StatusModal';

const GAMEOVER_KEY_GUARD_MS = 350;

interface SuikaHudSnapshot {
  score: number;
  combo: number;
  highestTier: number;
  currentTier: number;
  nextTier: number;
  swappedThisTurn: boolean;
  shakeCharges: number;
  shakeReady: boolean;
  bodiesCount: number;
}

interface SuikaGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function SuikaGame({ muted, onToggleMute, onExitToHub }: SuikaGameProps) {
  const [phase, setPhase] = useState<GamePhase>('playing');
  const [record, setRecord] = useState<SuikaRecord>(() => loadSuikaRecord());
  const [toastText, setToastText] = useState<string | null>(null);

  const worldRef = useRef<SuikaWorld>(createSuikaWorld());
  const rendererRef = useRef<SuikaRenderer>(new SuikaRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const comboBarRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<GamePhase>('playing');
  const recordRef = useRef<SuikaRecord>(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const watermelonsPersistedRef = useRef<number>(0);
  const gameOverAtRef = useRef<number>(0);
  const pendingEndRef = useRef<boolean>(false);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const activePointerIdRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const endBeatTimerRef = useRef<number | null>(null);
  const frozenRenderedRef = useRef<string | null>(null);
  const lastComboRatioRef = useRef<number>(-1);

  const [hud, setHud] = useState<SuikaHudSnapshot>(() => {
    const w = worldRef.current;
    return {
      score: w.score,
      combo: w.combo,
      highestTier: w.highestTier,
      currentTier: w.currentTier,
      nextTier: w.nextTier,
      swappedThisTurn: w.swappedThisTurn,
      shakeCharges: w.shakeCharges,
      shakeReady: w.shakeCharges > 0 && w.shakeCooldown <= 0 && w.bodies.length > 0,
      bodiesCount: w.bodies.length,
    };
  });

  const [runSummary, setRunSummary] = useState<SuikaRunSummary>(() => ({
    score: 0,
    bestScore: record.bestScore,
    isNewBest: false,
    highestTier: 0,
    mergesCount: 0,
    maxCombo: 1,
    watermelonUnlocked: false,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'suika';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const clearTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (endBeatTimerRef.current !== null) {
      window.clearTimeout(endBeatTimerRef.current);
      endBeatTimerRef.current = null;
    }
    pendingEndRef.current = false;
  }, []);

  const showToast = useCallback((msg: string, ms = 2400) => {
    setToastText(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, ms);
  }, []);

  const syncHudFromWorld = useCallback((w: SuikaWorld) => {
    const shakeReady = w.shakeCharges > 0 && w.shakeCooldown <= 0 && w.bodies.length > 0;
    setHud((prev) => {
      if (
        prev.score === w.score &&
        prev.combo === w.combo &&
        prev.highestTier === w.highestTier &&
        prev.currentTier === w.currentTier &&
        prev.nextTier === w.nextTier &&
        prev.swappedThisTurn === w.swappedThisTurn &&
        prev.shakeCharges === w.shakeCharges &&
        prev.shakeReady === shakeReady &&
        prev.bodiesCount === w.bodies.length
      ) {
        return prev;
      }
      return {
        score: w.score,
        combo: w.combo,
        highestTier: w.highestTier,
        currentTier: w.currentTier,
        nextTier: w.nextTier,
        swappedThisTurn: w.swappedThisTurn,
        shakeCharges: w.shakeCharges,
        shakeReady,
        bodiesCount: w.bodies.length,
      };
    });
  }, []);

  const buildSummary = useCallback((w: SuikaWorld): SuikaRunSummary => {
    const prevBest = recordRef.current.bestScore;
    return {
      score: w.score,
      bestScore: Math.max(prevBest, w.score),
      isNewBest: w.score > 0 && w.score > runStartBestRef.current,
      highestTier: w.highestTier,
      mergesCount: w.mergesCount,
      maxCombo: Math.max(1, w.maxCombo),
      watermelonUnlocked: w.watermelonUnlocked,
    };
  }, []);

  const startNewRun = useCallback(() => {
    clearTimers();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysHeldRef.current.clear();
    activePointerIdRef.current = null;

    const fresh = createSuikaWorld();
    worldRef.current = fresh;
    rendererRef.current.resetEffects();
    runStartBestRef.current = recordRef.current.bestScore;
    watermelonsPersistedRef.current = 0;
    gameOverAtRef.current = 0;
    lastComboRatioRef.current = -1;
    setToastText(null);
    frozenRenderedRef.current = null;

    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHudFromWorld(fresh);
  }, [clearTimers, syncHudFromWorld]);

  const handleExit = useCallback(() => {
    clearTimers();
    keysHeldRef.current.clear();
    activePointerIdRef.current = null;
    onExitToHub();
  }, [clearTimers, onExitToHub]);

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver || pendingEndRef.current) {
      return;
    }
    keysHeldRef.current.clear();
    activePointerIdRef.current = null;
    setRunSummary(buildSummary(worldRef.current));
    phaseRef.current = 'paused';
    document.body.dataset.state = 'paused';
    setPhase('paused');
  }, [buildSummary]);

  const handleResume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysHeldRef.current.clear();
    frozenRenderedRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const handleDrop = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    const dropped = dropCurrentFruit(w);
    if (dropped) {
      suikaSoundEngine.playDrop(dropped.tier);
      rendererRef.current.spawnDropPuff(dropped.x, dropped.y, dropped.tier);
      syncHudFromWorld(w);
    }
  }, [syncHudFromWorld]);

  const handleSwap = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    if (swapCurrentWithNext(w)) {
      suikaSoundEngine.playSwap();
      syncHudFromWorld(w);
    }
  }, [syncHudFromWorld]);

  const handleShake = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    if (triggerCrateShake(w)) {
      suikaSoundEngine.playCrateShake();
      rendererRef.current.spawnShakeFX();
      syncHudFromWorld(w);
    }
  }, [syncHudFromWorld]);

  const clientXToWorldX = useCallback((clientX: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
  }, []);

  // Unified Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const code = e.code;
      const curPhase = phaseRef.current;
      const onButton =
        e.target instanceof HTMLElement && e.target.closest('button, a, [role="button"]') !== null;

      if (code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        onToggleMute();
        return;
      }

      if (curPhase === 'paused') {
        if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
          e.preventDefault();
          handleResume();
        } else if (code === 'KeyR' && !e.repeat) {
          e.preventDefault();
          startNewRun();
        }
        return;
      }

      if (curPhase === 'gameover') {
        if ((code === 'Enter' || code === 'Space' || code === 'KeyR') && !e.repeat) {
          if (performance.now() - gameOverAtRef.current < GAMEOVER_KEY_GUARD_MS) return;
          if ((code === 'Enter' || code === 'Space') && onButton) return;
          e.preventDefault();
          startNewRun();
        }
        return;
      }

      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        e.preventDefault();
        handlePause();
        return;
      }
      if (code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        startNewRun();
        return;
      }
      if (code === 'KeyC' && !e.repeat) {
        e.preventDefault();
        handleSwap();
        return;
      }
      if (code === 'KeyS' && !e.repeat) {
        e.preventDefault();
        handleShake();
        return;
      }
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        keysHeldRef.current.add(code);
        return;
      }
      if ((code === 'Space' || code === 'Enter' || code === 'ArrowDown') && !e.repeat) {
        if ((code === 'Space' || code === 'Enter') && onButton) return;
        e.preventDefault();
        handleDrop();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const onBlurOrHide = () => {
      keysHeldRef.current.clear();
      activePointerIdRef.current = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onBlurOrHide);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
    };
  }, [handleDrop, handlePause, handleResume, handleShake, handleSwap, onToggleMute, startNewRun]);

  // Isolated 60fps Canvas2D simulation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(WORLD_WIDTH * dpr));
    const pixelH = Math.max(1, Math.round(WORLD_HEIGHT * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(pixelW / WORLD_WIDTH, 0, 0, pixelH / WORLD_HEIGHT, 0, 0);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const curPhase = phaseRef.current;
      const w = worldRef.current;
      const renderer = rendererRef.current;

      if (curPhase === 'playing') {
        frozenRenderedRef.current = null;

        const keys = keysHeldRef.current;
        const moveLeft = keys.has('ArrowLeft') || keys.has('KeyA');
        const moveRight = keys.has('ArrowRight') || keys.has('KeyD');
        if (moveLeft && !moveRight) {
          setAimX(w, w.aimX - AIM_KEY_SPEED * rawDt);
        } else if (moveRight && !moveLeft) {
          setAimX(w, w.aimX + AIM_KEY_SPEED * rawDt);
        }

        const step = stepSuikaWorld(w, rawDt);
        renderer.updateEffects(rawDt);

        // Zero-re-render combo timer progress bar update (only write DOM when changed)
        if (comboBarRef.current) {
          const ratio = w.combo >= 2 ? Math.max(0, Math.min(1, w.comboTimer / COMBO_WINDOW)) : 0;
          if (Math.abs(ratio - lastComboRatioRef.current) > 0.005) {
            lastComboRatioRef.current = ratio;
            comboBarRef.current.style.transform = `scaleX(${ratio})`;
          }
        }

        for (const b of step.bumps) {
          suikaSoundEngine.playBump(b.impactSpeed);
          renderer.spawnBumpDust(b.x, b.y, b.impactSpeed);
        }

        for (const m of step.merges) {
          suikaSoundEngine.playMerge(m.newTier, m.combo);
          renderer.spawnMergeFX(m);
          if (m.firstWatermelon) {
            suikaSoundEngine.playMilestoneFanfare(true);
            showToast('Chúc mừng! Bạn đã tạo ra Dưa Hấu khổng lồ!', 3000);
          } else if (m.isDoubleWatermelon) {
            suikaSoundEngine.playMilestoneFanfare(true);
            showToast('Siêu Dưa Hấu kép! +200 điểm thưởng!', 2800);
          } else if (m.milestoneTier !== null) {
            suikaSoundEngine.playMilestoneFanfare(false);
            showToast(`Mở khóa trái mới: ${FRUITS[m.milestoneTier].name}!`, 2400);
          }
        }

        if (step.earnedShakeCharge) {
          showToast('Tích lũy điểm cao! Nhận thêm +1 Lắc Hộp [S]', 2200);
        }

        if (step.dangerRatio > 0.35) {
          suikaSoundEngine.playDangerTick(step.dangerRatio);
        }

        const newMelons = Math.max(0, w.watermelonsInRun - watermelonsPersistedRef.current);
        if (
          w.score > recordRef.current.bestScore ||
          w.highestTier > recordRef.current.bestTier ||
          newMelons > 0
        ) {
          const updated = saveSuikaRecord({
            bestScore: w.score,
            bestTier: w.highestTier,
            watermelonsCreated: recordRef.current.watermelonsCreated + newMelons,
          });
          watermelonsPersistedRef.current = w.watermelonsInRun;
          recordRef.current = updated;
          setRecord(updated);
        }

        if (step.gameOverTriggered) {
          pendingEndRef.current = true;
          suikaSoundEngine.playGameOver();
          const remainingMelons = Math.max(0, w.watermelonsInRun - watermelonsPersistedRef.current);
          const updated = saveSuikaRecord({
            bestScore: w.score,
            bestTier: w.highestTier,
            gamesPlayed: recordRef.current.gamesPlayed + 1,
            watermelonsCreated: recordRef.current.watermelonsCreated + remainingMelons,
          });
          watermelonsPersistedRef.current = w.watermelonsInRun;
          recordRef.current = updated;
          setRecord(updated);

          const frozen = buildSummary(w);
          endBeatTimerRef.current = window.setTimeout(() => {
            pendingEndRef.current = false;
            if (phaseRef.current === 'playing' && worldRef.current.isGameOver) {
              gameOverAtRef.current = performance.now();
              setRunSummary(frozen);
              phaseRef.current = 'gameover';
              document.body.dataset.state = 'gameover';
              setPhase('gameover');
            }
          }, 420);
        }

        syncHudFromWorld(w);
        renderer.render(ctx, w, true);
      } else {
        if (frozenRenderedRef.current !== curPhase) {
          frozenRenderedRef.current = curPhase;
          renderer.render(ctx, w, curPhase === 'paused');
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      clearTimers();
    };
  }, [buildSummary, clearTimers, showToast, syncHudFromWorld]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const x = clientXToWorldX(e.clientX);
    if (x !== null) {
      setAimX(worldRef.current, x);
    }
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture error
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    if (e.pointerType === 'mouse' || activePointerIdRef.current === e.pointerId) {
      const x = clientXToWorldX(e.clientX);
      if (x !== null) {
        setAimX(worldRef.current, x);
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    if (activePointerIdRef.current !== e.pointerId) return;
    const x = clientXToWorldX(e.clientX);
    if (x !== null) {
      setAimX(worldRef.current, x);
    }
    activePointerIdRef.current = null;
    handleDrop();
  };

  const handleCanvasPointerCancel = () => {
    activePointerIdRef.current = null;
  };

  const displayedBest = Math.max(record.bestScore, hud.score);
  const nextFruit = FRUITS[hud.nextTier] ?? FRUITS[0];
  const canSwap =
    phase === 'playing' && !hud.swappedThisTurn && hud.currentTier !== hud.nextTier;
  const canShake = phase === 'playing' && hud.shakeReady;

  return (
    <main className="h-dvh w-full overflow-hidden orchard-canvas-bg text-[#2C1E14] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1140px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[262px_minmax(0,1fr)_248px] lg:items-stretch lg:gap-7">
        {/* MOBILE COMPACT TOP HUD BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[440px] mx-auto px-2 py-1.5 rounded-xl bg-[#FCF8F1] border border-[#DFC9AA] shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleExit();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#F2E6D2] hover:bg-[#E7D5B9] border border-[#D7BC96] text-[#256D43] transition-colors cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-[#5A4635] leading-none">Điểm</div>
              <div
                data-testid="suika-hud-score-mobile"
                className="font-orchard text-base font-extrabold text-[#2C1E14] tabular-nums leading-tight truncate"
              >
                {hud.score.toLocaleString('vi-VN')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!canSwap}
              aria-label={`Đổi quả hiện tại với ${nextFruit.name}`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleSwap();
              }}
              className="h-9 px-1.5 inline-flex items-center gap-1 rounded-lg bg-[#F4E9D6] border border-[#DBC19B] text-[#2C1E14] text-xs font-bold transition-colors cursor-pointer disabled:opacity-45"
            >
              <FruitIcon tier={hud.nextTier} size={18} />
              <ArrowLeftRight className="w-3 h-3 text-[#5A4635]" aria-hidden="true" />
            </button>

            <button
              type="button"
              disabled={!canShake}
              aria-label={`Lắc hộp (còn ${hud.shakeCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleShake();
              }}
              className="h-9 px-1.5 inline-flex items-center gap-1 rounded-lg bg-[#F4E9D6] border border-[#DBC19B] text-[#2C1E14] text-xs font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-40"
            >
              <Vibrate className="w-3.5 h-3.5 text-[#8F4E0B]" aria-hidden="true" />
              <span>{hud.shakeCharges}</span>
            </button>

            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#F4E9D6] hover:bg-[#E9DAC0] border border-[#DBC19B] text-[#3D2B1D] transition-colors cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              aria-label="Tạm dừng trò chơi"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handlePause();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#F4E9D6] hover:bg-[#E9DAC0] border border-[#DBC19B] text-[#3D2B1D] transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              aria-label="Chơi lại từ đầu"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                startNewRun();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#F4E9D6] hover:bg-[#E9DAC0] border border-[#DBC19B] text-[#3D2B1D] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* DESKTOP LEFT PANEL */}
        <section
          aria-label="Bảng điều khiển Vườn Dưa Hấu"
          className="hidden lg:flex flex-col gap-3.5 w-full self-center"
        >
          <div className="px-0.5 flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="exit-hub-btn"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò chơi khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleExit();
              }}
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#FCF8F1] hover:bg-[#F3E7D4] border border-[#D7BC96] text-[#256D43] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <div>
              <h1 className="font-orchard text-2xl font-extrabold text-[#2C1E14] tracking-tight leading-tight">
                Vườn Dưa Hấu
              </h1>
              <p className="text-xs font-medium text-[#5A4635] mt-0.5">
                Ghép trái cây vật lý · Suika
              </p>
            </div>
          </div>

          {/* Score & Live Combo Card */}
          <div className="rounded-2xl bg-[#FCF8F1] border border-[#DFC9AA] p-4 shadow-[0_2px_10px_rgba(74,45,19,0.05)]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5A4635]">Điểm hiện tại</span>
              {hud.combo >= 2 && (
                <span className="text-xs font-extrabold text-[#B52D24] tabular-nums">
                  Combo ×{hud.combo}
                </span>
              )}
            </div>

            <div
              data-testid="suika-hud-score"
              className="font-orchard text-4xl font-extrabold text-[#2C1E14] tabular-nums leading-tight mt-0.5"
            >
              {hud.score.toLocaleString('vi-VN')}
            </div>

            <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#EFE4D2] overflow-hidden">
              <div
                ref={comboBarRef}
                className="h-full w-full rounded-full bg-[#C85A17] origin-left"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>

            <div className="mt-2.5 pt-2.5 border-t border-[#ECDFC9] flex items-center justify-between text-xs">
              <span className="text-[#5A4635] font-medium">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#8F4E0B] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          {/* Next Fruit + Swap [C] */}
          <button
            type="button"
            data-testid="swap-fruit-btn"
            disabled={!canSwap}
            aria-label={`Đổi quả hiện tại với ${nextFruit.name} (phím C)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleSwap();
            }}
            className="w-full rounded-2xl bg-[#FCF8F1] hover:bg-[#F5EBD9] disabled:opacity-60 border border-[#DFC9AA] p-3.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed shadow-[0_2px_10px_rgba(74,45,19,0.04)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#F4E9D6] border border-[#E4CEAE] flex items-center justify-center shrink-0">
                  <FruitIcon tier={hud.nextTier} size={32} />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#5A4635]">Quả tiếp theo</div>
                  <div className="font-orchard text-sm font-bold text-[#2C1E14] truncate">
                    {nextFruit.name}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#256D43] whitespace-nowrap">
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>[C]</span>
              </span>
            </div>
            <div className="mt-2 text-[11px] font-medium text-[#5E4938]">
              {hud.swappedThisTurn
                ? 'Đã đổi trong lượt này · Thả quả để nạp lại'
                : 'Bấm để hoán đổi quả đang cầm'}
            </div>
          </button>

          {/* Crate Shake [S] */}
          <button
            type="button"
            data-testid="shake-crate-btn"
            disabled={!canShake}
            aria-label={`Lắc hộp gỡ kẹt (còn ${hud.shakeCharges}/${MAX_SHAKE_CHARGES}, phím S)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleShake();
            }}
            className="w-full rounded-2xl bg-[#FCF8F1] hover:bg-[#F5EBD9] disabled:opacity-50 border border-[#DFC9AA] px-4 py-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed shadow-[0_2px_10px_rgba(74,45,19,0.04)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#2C1E14] whitespace-nowrap">
                <Vibrate className="w-4 h-4 text-[#8F4E0B]" aria-hidden="true" />
                <span>Lắc hộp</span>
                <span className="text-xs font-semibold text-[#5A4635]">[S]</span>
              </span>
              <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                {Array.from({ length: MAX_SHAKE_CHARGES }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      idx < hud.shakeCharges
                        ? 'bg-[#D97A1E] border-[#8F4B0B]'
                        : 'bg-transparent border-[#B59871]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#5E4938]">
              Rung nhẹ thùng gỗ tạo chuỗi ghép · +1 mỗi 500 điểm
            </div>
          </button>

          {/* Utility Controls */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FCF8F1] hover:bg-[#F3E7D4] border border-[#DFC9AA] text-[#2C1E14] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#5A4635]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#256D43]" aria-hidden="true" />
              )}
              <span>{muted ? 'Im lặng' : 'Âm thanh'}</span>
            </button>

            <button
              type="button"
              disabled={phase === 'gameover'}
              aria-label="Tạm dừng trò chơi"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handlePause();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FCF8F1] hover:bg-[#F3E7D4] disabled:opacity-45 border border-[#DFC9AA] text-[#2C1E14] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
              <span>Tạm dừng</span>
            </button>

            <button
              type="button"
              aria-label="Chơi lại từ đầu"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                startNewRun();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FCF8F1] hover:bg-[#F3E7D4] border border-[#DFC9AA] text-[#2C1E14] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER STAGE: HINOKI WOOD CRATE CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative flex items-center justify-center rounded-2xl overflow-hidden border-2 border-[#C8A77E] bg-[#F8F1E3]"
            style={{
              aspectRatio: `${WORLD_WIDTH} / ${WORLD_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${WORLD_WIDTH} / ${WORLD_HEIGHT}), 500px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="suika-canvas"
              data-score={hud.score}
              data-fruits={hud.bodiesCount}
              data-highest-tier={hud.highestTier}
              data-shakes={hud.shakeCharges}
              data-current-tier={hud.currentTier}
              data-next-tier={hud.nextTier}
              aria-label="Khung thả và ghép trái cây Vườn Dưa Hấu"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerCancel}
              className={`w-full h-full block game-touch-surface ${
                phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
              }`}
            />

            {/* Non-blocking Milestone Toast */}
            {toastText && phase === 'playing' && (
              <div
                role="status"
                aria-live="polite"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[92%] text-center px-3.5 py-1.5 rounded-xl bg-[#1F653E] border border-[#7BD69E] text-white font-bold text-xs animate-gentle-pop pointer-events-none"
              >
                {toastText}
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL: 11-FRUIT EVOLUTION GUIDE */}
        <div className="hidden lg:flex flex-col justify-center w-full self-center">
          <EvolutionPanel highestTier={hud.highestTier} variant="sidebar" />
        </div>

        {/* MOBILE COMPACT EVOLUTION STRIP */}
        <div className="flex lg:hidden w-full shrink-0">
          <EvolutionPanel highestTier={hud.highestTier} variant="compact" />
        </div>
      </div>

      {/* SINGLE FOCUSED STATUS MODAL */}
      {(phase === 'paused' || phase === 'gameover') && (
        <SuikaStatusModal
          mode={phase}
          summary={runSummary}
          onResume={handleResume}
          onRestart={startNewRun}
          onReturnHub={handleExit}
        />
      )}
    </main>
  );
}
