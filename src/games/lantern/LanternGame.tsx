import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  LayoutGrid,
  Pause,
  Radio,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AIM_KEY_SPEED,
  MAX_SPLIT_CHARGES,
  STAGES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { soundEngine } from './audio';
import {
  advanceToNextStage,
  aimAngleFromTarget,
  clampAimAngle,
  createWorld,
  getLitLotusCount,
  getTotalLotusCount,
  type LanternWorld,
  launchOrb,
  type ShotPhase,
  stepWorld,
  toggleSplitOrb,
  triggerChimePulse,
} from './engine';
import { LanternRenderer } from './renderer';
import { type LanternRecord, loadRecord, saveRecord } from './storage';
import { OrbIcon } from './OrbIcon';
import { type ModalMode, type RunSummary, StatusModal } from './StatusModal';

const MODAL_KEY_GUARD_MS = 350;

type ActivePhase = 'playing' | 'paused' | 'gameover';

interface HudSnapshot {
  score: number;
  stageIndex: number;
  orbsLeft: number;
  lotusLit: number;
  lotusTotal: number;
  shotPhase: ShotPhase;
  shotHits: number;
  splitCharges: number;
  splitSelected: boolean;
  pulseAvailable: boolean;
  dramaticSlowMo: boolean;
  activeOrbsCount: number;
}

interface LanternGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function LanternGame({ muted, onToggleMute, onExitToHub }: LanternGameProps) {
  const [phase, setPhase] = useState<ActivePhase>('playing');
  const [modalMode, setModalMode] = useState<ModalMode | null>(null);
  const [record, setRecord] = useState<LanternRecord>(() => loadRecord());
  const [toastText, setToastText] = useState<string | null>(null);

  const worldRef = useRef<LanternWorld>(createWorld(0));
  const rendererRef = useRef<LanternRenderer>(new LanternRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<ActivePhase>('playing');
  const modalModeRef = useRef<ModalMode | null>(null);
  const recordRef = useRef<LanternRecord>(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const runIdRef = useRef<number>(1);
  const pendingEndRef = useRef<boolean>(false);
  const modalOpenedAtRef = useRef<number>(0);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const activePointerIdRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const endBeatTimerRef = useRef<number | null>(null);
  const frozenRenderedRef = useRef<string | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const w = worldRef.current;
    return {
      score: w.score,
      stageIndex: w.stageIndex,
      orbsLeft: w.orbsLeft,
      lotusLit: getLitLotusCount(w),
      lotusTotal: getTotalLotusCount(w),
      shotPhase: w.shotPhase,
      shotHits: w.shotHits,
      splitCharges: w.splitCharges,
      splitSelected: w.splitSelected,
      pulseAvailable: w.pulseAvailableThisShot,
      dramaticSlowMo: w.dramaticSlowMo,
      activeOrbsCount: w.orbs.length,
    };
  });

  const [runSummary, setRunSummary] = useState<RunSummary>(() => ({
    score: 0,
    bestScore: record.bestScore,
    isNewBest: false,
    stageIndex: 0,
    stageBonus: 0,
    orbsLeft: 10,
    bestShotCombo: 1,
    lanternsLitInStage: 0,
    lanternsTotalInStage: 10,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'lantern';
  }, [phase]);

  useEffect(() => {
    modalModeRef.current = modalMode;
  }, [modalMode]);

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

  const syncHudFromWorld = useCallback((w: LanternWorld) => {
    const lotusLit = getLitLotusCount(w);
    const lotusTotal = getTotalLotusCount(w);
    setHud((prev) => {
      if (
        prev.score === w.score &&
        prev.stageIndex === w.stageIndex &&
        prev.orbsLeft === w.orbsLeft &&
        prev.lotusLit === lotusLit &&
        prev.lotusTotal === lotusTotal &&
        prev.shotPhase === w.shotPhase &&
        prev.shotHits === w.shotHits &&
        prev.splitCharges === w.splitCharges &&
        prev.splitSelected === w.splitSelected &&
        prev.pulseAvailable === w.pulseAvailableThisShot &&
        prev.dramaticSlowMo === w.dramaticSlowMo &&
        prev.activeOrbsCount === w.orbs.length
      ) {
        return prev;
      }
      return {
        score: w.score,
        stageIndex: w.stageIndex,
        orbsLeft: w.orbsLeft,
        lotusLit,
        lotusTotal,
        shotPhase: w.shotPhase,
        shotHits: w.shotHits,
        splitCharges: w.splitCharges,
        splitSelected: w.splitSelected,
        pulseAvailable: w.pulseAvailableThisShot,
        dramaticSlowMo: w.dramaticSlowMo,
        activeOrbsCount: w.orbs.length,
      };
    });
  }, []);

  const buildSummary = useCallback((w: LanternWorld, stageBonus = 0): RunSummary => {
    const prevBest = recordRef.current.bestScore;
    return {
      score: w.score,
      bestScore: Math.max(prevBest, w.score),
      isNewBest: w.score > 0 && w.score > runStartBestRef.current,
      stageIndex: w.stageIndex,
      stageBonus,
      orbsLeft: w.orbsLeft,
      bestShotCombo: w.bestShotCombo,
      lanternsLitInStage: getLitLotusCount(w),
      lanternsTotalInStage: getTotalLotusCount(w),
    };
  }, []);

  const startNewRun = useCallback(() => {
    clearTimers();
    runIdRef.current += 1;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysHeldRef.current.clear();
    activePointerIdRef.current = null;

    const fresh = createWorld(0);
    worldRef.current = fresh;
    rendererRef.current.resetEffects();
    runStartBestRef.current = recordRef.current.bestScore;
    modalOpenedAtRef.current = 0;
    setToastText(null);
    setModalMode(null);
    modalModeRef.current = null;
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
    if (
      phaseRef.current !== 'playing' ||
      modalModeRef.current !== null ||
      worldRef.current.isGameOver ||
      pendingEndRef.current
    ) {
      return;
    }
    keysHeldRef.current.clear();
    activePointerIdRef.current = null;
    setRunSummary(buildSummary(worldRef.current));
    setModalMode('paused');
    modalModeRef.current = 'paused';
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
    setModalMode(null);
    modalModeRef.current = null;
    frozenRenderedRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const handleNextStage = useCallback(() => {
    clearTimers();
    runIdRef.current += 1;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysHeldRef.current.clear();
    const w = worldRef.current;
    advanceToNextStage(w);
    rendererRef.current.resetEffects();
    setModalMode(null);
    modalModeRef.current = null;
    frozenRenderedRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHudFromWorld(w);
    showToast(`Màn ${w.stageIndex + 1}: ${STAGES[w.stageIndex % STAGES.length].name}`, 2400);
  }, [clearTimers, showToast, syncHudFromWorld]);

  const handleToggleSplit = useCallback(() => {
    if (phaseRef.current !== 'playing' || modalModeRef.current !== null || pendingEndRef.current) {
      return;
    }
    const w = worldRef.current;
    if (toggleSplitOrb(w)) {
      soundEngine.playToggleSplit();
      syncHudFromWorld(w);
    }
  }, [syncHudFromWorld]);

  const handlePrimaryFireOrPulse = useCallback(() => {
    if (phaseRef.current !== 'playing' || modalModeRef.current !== null || pendingEndRef.current) {
      return;
    }
    const w = worldRef.current;

    if (w.shotPhase === 'aiming') {
      const isSplit = w.splitSelected && w.splitCharges > 0;
      const orb = launchOrb(w, false);
      if (orb) {
        soundEngine.playLaunch(isSplit);
        syncHudFromWorld(w);
      }
      return;
    }

    if (w.shotPhase === 'flying' && w.pulseAvailableThisShot) {
      const pulse = triggerChimePulse(w);
      if (pulse) {
        soundEngine.playChimePulse();
        rendererRef.current.spawnPopup(
          pulse.x,
          pulse.y - 20,
          'Sóng Chuông!',
          pulse.litCount > 0 ? `+${pulse.litCount} đèn sáng` : '',
          '#FFD166',
          1.12,
        );
        syncHudFromWorld(w);
      }
    }
  }, [syncHudFromWorld]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
        y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT,
      };
    },
    [],
  );

  // Unified Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const code = e.code;
      const curPhase = phaseRef.current;
      const curModal = modalModeRef.current;
      const onButton =
        e.target instanceof HTMLElement && e.target.closest('button, a, [role="button"]') !== null;

      if (code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        onToggleMute();
        return;
      }

      if (curModal === 'stage_clear') {
        if ((code === 'Enter' || code === 'Space') && !e.repeat) {
          if (performance.now() - modalOpenedAtRef.current < MODAL_KEY_GUARD_MS) return;
          if (onButton) return;
          e.preventDefault();
          handleNextStage();
        }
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
          if (performance.now() - modalOpenedAtRef.current < MODAL_KEY_GUARD_MS) return;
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
        handleToggleSplit();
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
        handlePrimaryFireOrPulse();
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
  }, [
    handleNextStage,
    handlePause,
    handlePrimaryFireOrPulse,
    handleResume,
    handleToggleSplit,
    onToggleMute,
    startNewRun,
  ]);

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
      const curModal = modalModeRef.current;
      const w = worldRef.current;
      const renderer = rendererRef.current;

      if (curPhase === 'playing' && curModal !== 'stage_clear') {
        frozenRenderedRef.current = null;

        if (w.shotPhase === 'aiming' && !pendingEndRef.current) {
          const keys = keysHeldRef.current;
          const steerLeft = keys.has('ArrowLeft') || keys.has('KeyA');
          const steerRight = keys.has('ArrowRight') || keys.has('KeyD');
          if (steerLeft && !steerRight) {
            w.aimAngle = clampAimAngle(w.aimAngle + AIM_KEY_SPEED * rawDt);
          } else if (steerRight && !steerLeft) {
            w.aimAngle = clampAimAngle(w.aimAngle - AIM_KEY_SPEED * rawDt);
          }
        }

        const ev = stepWorld(w, rawDt, { isDemo: false });
        renderer.updateEffects(rawDt);

        for (const wb of ev.wallBounces) {
          soundEngine.playWallBounce(wb.speed);
          renderer.spawnWallDust(wb.x, wb.y);
        }

        for (const hit of ev.pegHits) {
          soundEngine.playPegHit(hit.kind, hit.combo);
          renderer.spawnPegHitFX(hit);
        }

        for (const pop of ev.pegPops) {
          soundEngine.playPegPop(pop.kind);
          renderer.spawnPegPopFX(pop);
        }

        if (ev.splitTriggered) {
          soundEngine.playSplitTrigger();
          renderer.spawnSplitFX(ev.splitTriggered.x, ev.splitTriggered.y);
        }

        if (ev.boatCatch) {
          soundEngine.playBoatCatch();
          renderer.spawnBoatCatchFX(ev.boatCatch.x, ev.boatCatch.y, ev.boatCatch.bonusPoints);
          showToast('Thuyền giấy hứng trúng! +1 Bi Miễn Phí', 2200);
        }

        if (ev.earnedSplitCharge) {
          showToast('Chuỗi ×5! Nhận thêm +1 Bi Chẻ Đôi [C]', 2300);
        }

        if (
          w.score > recordRef.current.bestScore ||
          w.stageIndex + 1 > recordRef.current.bestStage ||
          w.bestShotCombo > recordRef.current.bestShotCombo
        ) {
          const updated = saveRecord({
            bestScore: w.score,
            bestStage: w.stageIndex + 1,
            bestShotCombo: w.bestShotCombo,
          });
          recordRef.current = updated;
          setRecord(updated);
        }

        if (ev.stageCleared && !pendingEndRef.current) {
          pendingEndRef.current = true;
          const capturedRunId = runIdRef.current;
          soundEngine.playStageClear(ev.stageCleared.isFinalStage);
          const updated = saveRecord({
            bestScore: w.score,
            bestStage: Math.min(
              STAGES.length,
              w.stageIndex + (ev.stageCleared.isFinalStage ? 1 : 2),
            ),
            bestShotCombo: w.bestShotCombo,
            totalLanternsLit: recordRef.current.totalLanternsLit + getTotalLotusCount(w),
            gamesPlayed: ev.stageCleared.isFinalStage
              ? recordRef.current.gamesPlayed + 1
              : recordRef.current.gamesPlayed,
          });
          recordRef.current = updated;
          setRecord(updated);

          const frozen = buildSummary(w, ev.stageCleared.stageBonus);
          const isFinal = ev.stageCleared.isFinalStage;

          endBeatTimerRef.current = window.setTimeout(() => {
            pendingEndRef.current = false;
            if (runIdRef.current !== capturedRunId || phaseRef.current !== 'playing') return;
            modalOpenedAtRef.current = performance.now();
            setRunSummary(frozen);
            if (isFinal) {
              setModalMode('victory');
              modalModeRef.current = 'victory';
              phaseRef.current = 'gameover';
              document.body.dataset.state = 'gameover';
              setPhase('gameover');
            } else {
              setModalMode('stage_clear');
              modalModeRef.current = 'stage_clear';
            }
          }, 420);
        } else if (ev.gameOverTriggered && !pendingEndRef.current) {
          pendingEndRef.current = true;
          const capturedRunId = runIdRef.current;
          soundEngine.playGameOver();
          const updated = saveRecord({
            bestScore: w.score,
            bestStage: w.stageIndex + 1,
            bestShotCombo: w.bestShotCombo,
            gamesPlayed: recordRef.current.gamesPlayed + 1,
          });
          recordRef.current = updated;
          setRecord(updated);

          const frozen = buildSummary(w, 0);
          endBeatTimerRef.current = window.setTimeout(() => {
            pendingEndRef.current = false;
            if (
              runIdRef.current === capturedRunId &&
              phaseRef.current === 'playing' &&
              worldRef.current.isGameOver
            ) {
              modalOpenedAtRef.current = performance.now();
              setRunSummary(frozen);
              setModalMode('gameover');
              modalModeRef.current = 'gameover';
              phaseRef.current = 'gameover';
              document.body.dataset.state = 'gameover';
              setPhase('gameover');
            }
          }, 440);
        }

        syncHudFromWorld(w);
        renderer.render(ctx, w, { showAim: true, isDemo: false });
      } else {
        const freezeKey = `${curPhase}-${curModal ?? 'none'}`;
        if (frozenRenderedRef.current !== freezeKey) {
          frozenRenderedRef.current = freezeKey;
          renderer.render(ctx, w, { showAim: curPhase === 'paused', isDemo: false });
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
    if (phaseRef.current !== 'playing' || modalModeRef.current !== null || pendingEndRef.current) {
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const w = worldRef.current;

    if (w.shotPhase === 'flying') {
      handlePrimaryFireOrPulse();
      return;
    }

    const pt = screenToWorld(e.clientX, e.clientY);
    if (pt) {
      w.aimAngle = aimAngleFromTarget(pt.x, pt.y);
    }
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture error
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || modalModeRef.current !== null || pendingEndRef.current) {
      return;
    }
    const w = worldRef.current;
    if (w.shotPhase !== 'aiming') return;
    if (e.pointerType === 'mouse' || activePointerIdRef.current === e.pointerId) {
      const pt = screenToWorld(e.clientX, e.clientY);
      if (pt) {
        w.aimAngle = aimAngleFromTarget(pt.x, pt.y);
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || modalModeRef.current !== null || pendingEndRef.current) {
      return;
    }
    if (activePointerIdRef.current !== e.pointerId) return;
    const w = worldRef.current;
    const pt = screenToWorld(e.clientX, e.clientY);
    if (pt && w.shotPhase === 'aiming') {
      w.aimAngle = aimAngleFromTarget(pt.x, pt.y);
    }
    activePointerIdRef.current = null;
    if (w.shotPhase === 'aiming') {
      handlePrimaryFireOrPulse();
    }
  };

  const handleCanvasPointerCancel = () => {
    activePointerIdRef.current = null;
  };

  const stageMeta = STAGES[hud.stageIndex % STAGES.length];
  const displayedBest = Math.max(record.bestScore, hud.score);
  const lotusRemaining = Math.max(0, hud.lotusTotal - hud.lotusLit);
  const lotusProgressPct =
    hud.lotusTotal > 0 ? Math.round((hud.lotusLit / hud.lotusTotal) * 100) : 0;
  const canToggleSplit =
    phase === 'playing' &&
    modalMode === null &&
    hud.shotPhase === 'aiming' &&
    (hud.splitCharges > 0 || hud.splitSelected);
  const canTriggerPulse =
    phase === 'playing' &&
    modalMode === null &&
    hud.shotPhase === 'flying' &&
    hud.pulseAvailable;

  return (
    <main className="h-dvh w-full overflow-hidden courtyard-bg flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1180px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[268px_minmax(0,1fr)_248px] lg:items-stretch lg:gap-7">
        {/* MOBILE COMPACT TOP HUD BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[490px] mx-auto px-2 py-1.5 rounded-xl bg-[#142430] border border-[#284356] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleExit();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#1B3040] hover:bg-[#233E52] border border-[#2C4A5E] text-[#F5AA33] transition-colors cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-[#A5BFCE] leading-none">Điểm</div>
              <div
                data-testid="hud-score-mobile"
                className="font-display text-base font-extrabold text-[#F6F1E5] tabular-nums leading-tight truncate"
              >
                {hud.score.toLocaleString('vi-VN')}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <OrbIcon kind="lotus" size={16} />
              <div className="tabular-nums text-xs font-bold text-[#FFD166]">
                {hud.lotusLit}/{hud.lotusTotal}
              </div>
            </div>

            <div className="hidden xs:flex sm:flex items-center gap-1 shrink-0">
              <OrbIcon kind="orb" size={15} />
              <div className="tabular-nums text-xs font-bold text-[#DDF4FF]">{hud.orbsLeft}</div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={!canToggleSplit}
              aria-pressed={hud.splitSelected}
              aria-label={`Chọn Bi Chẻ Đôi (còn ${hud.splitCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleToggleSplit();
              }}
              className={`h-9 px-1.5 inline-flex items-center gap-1 rounded-lg border text-xs font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-40 ${
                hud.splitSelected
                  ? 'bg-[#1D5441] border-[#4CE39B] text-[#E6FFF3]'
                  : 'bg-[#1B3040] border-[#2C4A5E] text-[#9BEBC5]'
              }`}
            >
              <OrbIcon kind="split" size={15} />
              <span>{hud.splitCharges}</span>
            </button>

            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#1B3040] hover:bg-[#233E52] border border-[#2C4A5E] text-[#D7E4EC] transition-colors cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#1B3040] hover:bg-[#233E52] border border-[#2C4A5E] text-[#D7E4EC] transition-colors cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#1B3040] hover:bg-[#233E52] border border-[#2C4A5E] text-[#D7E4EC] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* DESKTOP LEFT PANEL: HEADER + HUB SWITCH, SCORE, ORB PIPS, ABILITIES & UTILITY */}
        <section
          aria-label="Bảng điều khiển Đèn Lồng Rừng Tre"
          className="hidden lg:flex flex-col gap-3 w-full self-center"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#162937] hover:bg-[#1E3749] border border-[#2D4D62] text-[#F5AA33] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#F6F1E5] tracking-tight leading-tight">
                Đèn Lồng Rừng Tre
              </h1>
              <p className="text-xs font-medium text-[#A5BFCE] mt-0.5 truncate">
                Màn {hud.stageIndex + 1}/{STAGES.length} · {stageMeta.name}
              </p>
            </div>
          </div>

          {/* Score & Lotus Target Progress */}
          <div className="rounded-2xl bg-[#142430] border border-[#284356] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#A5BFCE]">Điểm hiện tại</span>
              {hud.shotHits >= 3 && hud.shotPhase === 'flying' && (
                <span className="text-xs font-extrabold text-[#FFD166] tabular-nums">
                  Chuỗi ×{hud.shotHits}
                </span>
              )}
            </div>

            <div
              data-testid="hud-score"
              className="font-display text-4xl font-extrabold text-[#F6F1E5] tabular-nums leading-tight mt-0.5"
            >
              {hud.score.toLocaleString('vi-VN')}
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#223B4D]">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 text-[#F6C465]">
                  <OrbIcon kind="lotus" size={18} />
                  <span>Đèn Hoa Sen</span>
                </span>
                <span className="tabular-nums text-[#F6F1E5]">
                  {hud.lotusLit}/{hud.lotusTotal}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#0C1720] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#F5AA33] transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${lotusProgressPct / 100})` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#A5BFCE]">
                <span>
                  {lotusRemaining === 0
                    ? 'Đã thắp sáng tất cả!'
                    : `Còn ${lotusRemaining} đèn cần thắp`}
                </span>
                <span className="inline-flex items-center gap-1 text-[#F2BD5C] tabular-nums font-semibold">
                  <Trophy className="w-3 h-3" aria-hidden="true" />
                  {displayedBest.toLocaleString('vi-VN')}
                </span>
              </div>
            </div>
          </div>

          {/* Remaining Dew Orbs */}
          <div className="rounded-2xl bg-[#142430] border border-[#284356] px-4 py-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#A5BFCE]">Bi Sương còn lại</span>
              <span
                data-testid="hud-orbs"
                className="font-display text-base font-extrabold text-[#DDF4FF] tabular-nums"
              >
                {hud.orbsLeft}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5" aria-hidden="true">
              {Array.from({ length: Math.max(10, hud.orbsLeft) }).map((_, i) => (
                <span
                  key={i}
                  className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                    i < hud.orbsLeft
                      ? 'bg-[#C7ECFF] border-[#FFFFFF]'
                      : 'bg-transparent border-[#3C5F77]'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Tactical Ability 1: Split-Orb [C] */}
          <button
            type="button"
            data-testid="split-orb-btn"
            disabled={!canToggleSplit}
            aria-pressed={hud.splitSelected}
            aria-label={`Chọn Bi Chẻ Đôi (còn ${hud.splitCharges}/${MAX_SPLIT_CHARGES} viên, phím C)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleToggleSplit();
            }}
            className={`w-full rounded-2xl border px-4 py-3 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              hud.splitSelected
                ? 'bg-[#194638] border-[#4CE39B]'
                : 'bg-[#142430] hover:bg-[#1B3040] border-[#284356]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#F3EEE2] whitespace-nowrap">
                <OrbIcon kind="split" size={20} />
                <span>Bi Chẻ Đôi</span>
                <span className="text-xs font-semibold text-[#A5BFCE]">[C]</span>
              </span>
              <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                {Array.from({ length: MAX_SPLIT_CHARGES }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      idx < hud.splitCharges
                        ? 'bg-[#4CE39B] border-[#C9FFE5]'
                        : 'bg-transparent border-[#456B84]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#A8C2D2]">
              {hud.splitSelected
                ? 'Đang nạp! Tách thành 2 bi ngay lần chạm đầu'
                : hud.splitCharges > 0
                  ? 'Tách 2 bi khi chạm · +1 khi đạt chuỗi ×5'
                  : 'Đạt chuỗi ×5 trong 1 phát để nạp thêm'}
            </div>
          </button>

          {/* Tactical Ability 2: Mid-Flight Chime Pulse [Space] */}
          <button
            type="button"
            data-testid="chime-pulse-btn"
            disabled={!canTriggerPulse}
            aria-label="Kích hoạt Sóng Âm Chuông giữa không trung (phím Space)"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handlePrimaryFireOrPulse();
            }}
            className={`w-full rounded-2xl border px-4 py-3 text-left transition-colors cursor-pointer disabled:cursor-default ${
              canTriggerPulse
                ? 'bg-[#3C2E14] hover:bg-[#4B3918] border-[#F5AA33] text-[#FFF7DE]'
                : 'bg-[#142430] border-[#284356] text-[#A8C2D2] opacity-75'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold whitespace-nowrap">
                <Radio
                  className={`w-4 h-4 ${canTriggerPulse ? 'text-[#FFD166]' : 'text-[#89A7B9]'}`}
                  aria-hidden="true"
                />
                <span>Sóng Chuông</span>
              </span>
              <span className="text-[11px] font-bold text-[#FFD166] whitespace-nowrap">
                {canTriggerPulse ? 'Space · Sẵn sàng' : '1 lần / phát'}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#A5BFCE]">
              Bấm khi bi đang bay để đẩy nhẹ & thắp đèn xung quanh
            </div>
          </button>

          {/* Compact Utility Controls */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#142430] hover:bg-[#1C3242] border border-[#284356] text-[#E6E2D8] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#A5BFCE]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#4CE39B]" aria-hidden="true" />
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#142430] hover:bg-[#1C3242] disabled:opacity-45 border border-[#284356] text-[#E6E2D8] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#142430] hover:bg-[#1C3242] border border-[#284356] text-[#E6E2D8] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER STAGE: MOONLIT BAMBOO COURTYARD CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative flex items-center justify-center rounded-xl overflow-hidden border border-[#2E5061]"
            style={{
              aspectRatio: `${WORLD_WIDTH} / ${WORLD_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${WORLD_WIDTH} / ${WORLD_HEIGHT}), 580px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="lantern-canvas"
              data-score={hud.score}
              data-stage={hud.stageIndex + 1}
              data-orbs-left={hud.orbsLeft}
              data-lotus-lit={hud.lotusLit}
              data-lotus-total={hud.lotusTotal}
              data-shot-phase={hud.shotPhase}
              data-split-charges={hud.splitCharges}
              data-split-selected={hud.splitSelected ? '1' : '0'}
              data-active-orbs={hud.activeOrbsCount}
              aria-label="Khung bắn bi dội vật lý Đèn Lồng Rừng Tre"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerCancel}
              className={`w-full h-full block game-touch-surface ${
                phase === 'playing' && modalMode === null ? 'cursor-crosshair' : 'cursor-default'
              }`}
            />

            {/* Non-blocking celebratory reward toast */}
            {toastText && phase === 'playing' && modalMode === null && (
              <div
                role="status"
                aria-live="polite"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[92%] text-center px-4 py-2 rounded-xl bg-[#16392E] border border-[#4CE39B]/70 text-[#ECFFF5] font-bold text-xs sm:text-sm animate-lantern-pop pointer-events-none"
              >
                {toastText}
              </div>
            )}

            {/* Dramatic Last-Lantern Slow-Mo Indicator */}
            {hud.dramaticSlowMo && phase === 'playing' && (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2D210B]/95 border border-[#FFD166]/80 text-[#FFE499] text-xs font-extrabold whitespace-nowrap pointer-events-none">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đèn cuối cùng!</span>
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL: STAGE JOURNEY & COURTYARD LEGEND */}
        <aside
          aria-label="Hành trình 5 khu vườn và chú giải vật phẩm"
          className="hidden lg:flex flex-col gap-3.5 w-full self-center"
        >
          <div className="rounded-2xl bg-[#142430] border border-[#284356] p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="font-display text-sm font-bold text-[#F6F1E5]">Hành trình 5 màn</h2>
              <span className="text-xs font-semibold text-[#A5BFCE] tabular-nums">
                {hud.stageIndex + 1}/{STAGES.length}
              </span>
            </div>
            <ol className="space-y-1.5">
              {STAGES.map((st) => {
                const isDone = st.index < hud.stageIndex;
                const isActive = st.index === hud.stageIndex;
                return (
                  <li
                    key={st.index}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      isActive
                        ? 'bg-[#1D3546] text-[#FFF4D6] font-bold border border-[#3B627A]'
                        : isDone
                          ? 'text-[#6BF1B0] font-semibold'
                          : 'text-[#99B3C4] font-medium'
                    }`}
                  >
                    <span className="truncate">
                      {st.index + 1}. {st.name}
                    </span>
                    {isDone ? (
                      <Check className="w-3.5 h-3.5 shrink-0 text-[#4CE39B]" aria-hidden="true" />
                    ) : isActive ? (
                      <span className="text-[11px] font-bold text-[#FFD166] shrink-0">
                        Đang chơi
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="rounded-2xl bg-[#142430] border border-[#284356] p-4">
            <h2 className="font-display text-sm font-bold text-[#F6F1E5] mb-2.5">
              Vật phẩm trong vườn
            </h2>
            <ul className="space-y-2.5">
              <li className="flex items-center gap-2.5">
                <OrbIcon kind="lotus" size={24} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#FFD166]">Đèn Hoa Sen · +60</div>
                  <div className="text-[11px] text-[#A5BFCE]">Thắp hết để qua màn</div>
                </div>
              </li>
              <li className="flex items-center gap-2.5">
                <OrbIcon kind="bamboo" size={24} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#9BEFE0]">Chuông Tre · +15</div>
                  <div className="text-[11px] text-[#A5BFCE]">Tăng chuỗi nhân điểm</div>
                </div>
              </li>
              <li className="flex items-center gap-2.5">
                <OrbIcon kind="bumper" size={24} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#6BF1B0]">Nấm Rêu · +25</div>
                  <div className="text-[11px] text-[#A5BFCE]">Bật nảy mạnh ngược lên</div>
                </div>
              </li>
              <li className="flex items-center gap-2.5">
                <OrbIcon kind="boat" size={24} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#F6F1E5]">Thuyền Giấy · +1 Bi</div>
                  <div className="text-[11px] text-[#A5BFCE]">Hứng bi rơi tặng thêm lượt</div>
                </div>
              </li>
            </ul>
          </div>
        </aside>

        {/* MOBILE BOTTOM ACTION STRIP */}
        <div className="flex lg:hidden items-center justify-between gap-2 w-full max-w-[490px] mx-auto px-3 py-1.5 rounded-xl bg-[#142430] border border-[#284356] shrink-0">
          <div className="text-xs font-semibold text-[#B4CBD9] truncate">
            Màn {hud.stageIndex + 1}/{STAGES.length} · Bi: {hud.orbsLeft}
          </div>
          <button
            type="button"
            disabled={!canTriggerPulse}
            aria-label="Kích hoạt Sóng Chuông"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handlePrimaryFireOrPulse();
            }}
            className={`min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              canTriggerPulse
                ? 'bg-[#F5AA33] text-[#111E27]'
                : 'bg-[#1B3040] text-[#9BB4C4] opacity-70'
            }`}
          >
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{canTriggerPulse ? 'Bấm Sóng Chuông!' : 'Sóng Chuông'}</span>
          </button>
        </div>
      </div>

      {/* SINGLE FOCUSED STATUS MODAL */}
      {modalMode !== null && (
        <StatusModal
          mode={modalMode}
          summary={runSummary}
          onResume={handleResume}
          onNextStage={handleNextStage}
          onRestart={startNewRun}
          onReturnTitle={handleExit}
        />
      )}
    </main>
  );
}
