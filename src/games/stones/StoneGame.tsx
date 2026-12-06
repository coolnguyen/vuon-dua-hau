import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  Layers,
  LayoutGrid,
  Pause,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  CALM_DURATION,
  type GamePhase,
  MAX_CALM_CHARGES,
  MAX_LIVES,
  MAX_SLATE_CHARGES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { stoneSoundEngine } from './audio';
import {
  activateCalmBreeze,
  activateWideSlate,
  createStoneWorld,
  releaseStone,
  stepStoneWorld,
  type StoneWorld,
} from './physics';
import { StoneRenderer } from './renderer';
import { loadStoneRecord, saveStoneRecord, type StoneRecord } from './storage';
import { type StoneRunSummary, StoneStatusModal } from './StatusModal';

const GAMEOVER_KEY_GUARD_MS = 350;

interface StoneHudSnapshot {
  score: number;
  height: number;
  lives: number;
  perfectStreak: number;
  calmCharges: number;
  calmActive: boolean;
  slateCharges: number;
  isWideSlate: boolean;
  isFalling: boolean;
  windStrength: number;
  instabilityPct: number;
}

interface StoneGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function StoneGame({ muted, onToggleMute, onExitToHub }: StoneGameProps) {
  const [phase, setPhase] = useState<GamePhase>('playing');
  const [record, setRecord] = useState<StoneRecord>(() => loadStoneRecord());
  const [toastText, setToastText] = useState<string | null>(null);

  const worldRef = useRef<StoneWorld>(createStoneWorld());
  const rendererRef = useRef<StoneRenderer>(new StoneRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const calmBarRef = useRef<HTMLDivElement | null>(null);
  const lastCalmRatioRef = useRef<number>(-1);
  const phaseRef = useRef<GamePhase>('playing');
  const recordRef = useRef<StoneRecord>(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const gameOverAtRef = useRef<number>(0);
  const pendingEndRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);
  const endBeatTimerRef = useRef<number | null>(null);
  const frozenRenderedRef = useRef<string | null>(null);

  const [hud, setHud] = useState<StoneHudSnapshot>(() => {
    const w = worldRef.current;
    return {
      score: w.score,
      height: w.stack.length,
      lives: w.lives,
      perfectStreak: w.perfectStreak,
      calmCharges: w.calmCharges,
      calmActive: w.calmTimer > 0,
      slateCharges: w.slateCharges,
      isWideSlate: w.hanging.isWideSlate,
      isFalling: w.falling !== null,
      windStrength: Math.round(w.windForce / 18),
      instabilityPct: Math.round(w.instabilityRatio * 100),
    };
  });

  const [runSummary, setRunSummary] = useState<StoneRunSummary>(() => ({
    score: 0,
    bestScore: record.bestScore,
    isNewBest: false,
    height: 0,
    bestHeight: record.bestHeight,
    bestStreak: 1,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'stones';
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

  const showToast = useCallback((msg: string, ms = 2200) => {
    setToastText(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, ms);
  }, []);

  const syncHudFromWorld = useCallback((w: StoneWorld) => {
    const calmActive = w.calmTimer > 0;
    const windStrength = Math.round(w.windForce / 18);
    const instabilityPct = Math.round(w.instabilityRatio * 100);
    setHud((prev) => {
      if (
        prev.score === w.score &&
        prev.height === w.stack.length &&
        prev.lives === w.lives &&
        prev.perfectStreak === w.perfectStreak &&
        prev.calmCharges === w.calmCharges &&
        prev.calmActive === calmActive &&
        prev.slateCharges === w.slateCharges &&
        prev.isWideSlate === w.hanging.isWideSlate &&
        prev.isFalling === (w.falling !== null) &&
        prev.windStrength === windStrength &&
        prev.instabilityPct === instabilityPct
      ) {
        return prev;
      }
      return {
        score: w.score,
        height: w.stack.length,
        lives: w.lives,
        perfectStreak: w.perfectStreak,
        calmCharges: w.calmCharges,
        calmActive,
        slateCharges: w.slateCharges,
        isWideSlate: w.hanging.isWideSlate,
        isFalling: w.falling !== null,
        windStrength,
        instabilityPct,
      };
    });
  }, []);

  const buildSummary = useCallback((w: StoneWorld): StoneRunSummary => {
    const prevBest = recordRef.current.bestScore;
    return {
      score: w.score,
      bestScore: Math.max(prevBest, w.score),
      isNewBest: w.score > 0 && w.score > runStartBestRef.current,
      height: w.stack.length,
      bestHeight: Math.max(recordRef.current.bestHeight, w.stack.length),
      bestStreak: Math.max(1, w.bestStreak),
    };
  }, []);

  const startNewRun = useCallback(() => {
    clearTimers();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const fresh = createStoneWorld();
    worldRef.current = fresh;
    rendererRef.current.resetEffects();
    runStartBestRef.current = recordRef.current.bestScore;
    gameOverAtRef.current = 0;
    setToastText(null);
    frozenRenderedRef.current = null;
    lastCalmRatioRef.current = -1;

    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHudFromWorld(fresh);
  }, [clearTimers, syncHudFromWorld]);

  const handleExit = useCallback(() => {
    clearTimers();
    onExitToHub();
  }, [clearTimers, onExitToHub]);

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver || pendingEndRef.current) {
      return;
    }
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
    frozenRenderedRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const handleDropStone = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    const released = releaseStone(w);
    if (released) {
      stoneSoundEngine.playRelease();
      syncHudFromWorld(w);
    }
  }, [syncHudFromWorld]);

  const handleCalmBreeze = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    if (activateCalmBreeze(w)) {
      stoneSoundEngine.playCalmBreeze();
      rendererRef.current.spawnAbilityFX(w.pivotX, w.pivotY + 112, '#3B9E75');
      showToast('Gió Tĩnh! Dây lắc chậm lại trong 4 giây', 2000);
      syncHudFromWorld(w);
    }
  }, [showToast, syncHudFromWorld]);

  const handleWideSlate = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    if (activateWideSlate(w)) {
      stoneSoundEngine.playWideSlate();
      rendererRef.current.spawnAbilityFX(w.pivotX, w.pivotY + 112, '#C99742');
      showToast('Phiến Đá Nền Rộng sẵn sàng!', 1800);
      syncHudFromWorld(w);
    }
  }, [showToast, syncHudFromWorld]);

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
        handleCalmBreeze();
        return;
      }
      if (code === 'KeyS' && !e.repeat) {
        e.preventDefault();
        handleWideSlate();
        return;
      }
      if ((code === 'Space' || code === 'Enter' || code === 'ArrowDown') && !e.repeat) {
        if ((code === 'Space' || code === 'Enter') && onButton) return;
        e.preventDefault();
        handleDropStone();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleCalmBreeze,
    handleDropStone,
    handlePause,
    handleResume,
    handleWideSlate,
    onToggleMute,
    startNewRun,
  ]);

  // Isolated 60fps Canvas2D loop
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
        const step = stepStoneWorld(w, rawDt);
        renderer.updateEffects(rawDt, w.windForce);

        if (calmBarRef.current) {
          const ratio = Math.max(0, Math.min(1, w.calmTimer / CALM_DURATION));
          if (Math.abs(ratio - lastCalmRatioRef.current) > 0.008) {
            lastCalmRatioRef.current = ratio;
            calmBarRef.current.style.transform = `scaleX(${ratio})`;
          }
        }

        if (step.landed) {
          stoneSoundEngine.playStoneLand(step.landed.isPerfect, step.landed.streak);
          renderer.spawnLandFX(step.landed);
          if (step.landed.earnedCalmCharge) {
            showToast('Chuỗi Tĩnh Tâm! Nhận +1 Gió Tĩnh [C]', 2200);
          } else if (step.landed.earnedSlateCharge) {
            showToast(`Đạt tầng ${step.landed.newHeight}! Nhận +1 Đá Nền Rộng [S]`, 2200);
          }
        }

        if (step.toppled) {
          stoneSoundEngine.playTopple();
          renderer.spawnToppleFX(step.toppled.x, step.toppled.y);
          if (step.toppled.livesRemaining > 0) {
            showToast(`Đá trượt mép! Còn ${step.toppled.livesRemaining} nhịp thăng bằng`, 1900);
          }
        }

        if (
          w.score > recordRef.current.bestScore ||
          w.stack.length > recordRef.current.bestHeight ||
          w.bestStreak > recordRef.current.bestStreak
        ) {
          const updated = saveStoneRecord({
            bestScore: w.score,
            bestHeight: w.stack.length,
            bestStreak: w.bestStreak,
          });
          recordRef.current = updated;
          setRecord(updated);
        }

        if (step.gameOverTriggered) {
          pendingEndRef.current = true;
          stoneSoundEngine.playGameOver();
          const updated = saveStoneRecord({
            bestScore: w.score,
            bestHeight: w.stack.length,
            bestStreak: w.bestStreak,
            gamesPlayed: recordRef.current.gamesPlayed + 1,
          });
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
          }, 460);
        }

        syncHudFromWorld(w);
        renderer.render(ctx, w);
      } else {
        if (frozenRenderedRef.current !== curPhase) {
          frozenRenderedRef.current = curPhase;
          renderer.render(ctx, w);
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

  const displayedBest = Math.max(record.bestScore, hud.score);
  const canCalm = phase === 'playing' && hud.calmCharges > 0 && !hud.calmActive;
  const canSlate =
    phase === 'playing' && hud.slateCharges > 0 && !hud.isFalling && !hud.isWideSlate;
  const balanceLabel =
    hud.instabilityPct < 35
      ? 'Vững chắc'
      : hud.instabilityPct < 70
        ? 'Hơi nghiêng'
        : 'Rất chênh vênh';

  return (
    <main className="h-dvh w-full overflow-hidden zen-stone-bg text-[#1E2D33] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1140px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_242px] lg:items-stretch lg:gap-7">
        {/* MOBILE COMPACT TOP HUD BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[460px] mx-auto px-2 py-1.5 rounded-xl bg-[#F4F7F5] border border-[#C3D1CD] shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleExit();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#E4ECE9] hover:bg-[#D6E3DE] border border-[#BDCBC6] text-[#B33B2A] transition-colors cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-[#43585F] leading-none">
                Điểm · Tầng
              </div>
              <div
                data-testid="stones-hud-score-mobile"
                className="font-display text-sm sm:text-base font-extrabold text-[#1E2D33] tabular-nums leading-tight truncate"
              >
                {hud.score.toLocaleString('vi-VN')} · {hud.height}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <div
              role="img"
              className="flex items-center gap-0.5 mr-0.5"
              aria-label={`Còn ${hud.lives} nhịp thăng bằng`}
            >
              {Array.from({ length: MAX_LIVES }).map((_, i) => (
                <Heart
                  key={i}
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${
                    i < hud.lives ? 'text-[#B33B2A] fill-[#B33B2A]' : 'text-[#A9BCB6]'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              disabled={!canCalm}
              aria-label={`Gió Tĩnh (còn ${hud.calmCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleCalmBreeze();
              }}
              className="h-9 px-1.5 inline-flex items-center gap-1 rounded-lg bg-[#E4ECE9] border border-[#BDCBC6] text-[#1E6B4D] text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40"
            >
              <Wind className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hud.calmCharges}</span>
            </button>

            <button
              type="button"
              disabled={!canSlate}
              aria-label={`Đá Nền Rộng (còn ${hud.slateCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleWideSlate();
              }}
              className="h-9 px-1.5 inline-flex items-center gap-1 rounded-lg bg-[#E4ECE9] border border-[#BDCBC6] text-[#7D4B0A] text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40"
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hud.slateCharges}</span>
            </button>

            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#E4ECE9] border border-[#BDCBC6] text-[#283B42] cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#E4ECE9] border border-[#BDCBC6] text-[#283B42] cursor-pointer"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* DESKTOP LEFT PANEL */}
        <section
          aria-label="Bảng điều khiển Tháp Đá Cân Bằng"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#F4F7F5] hover:bg-[#E7EFEC] border border-[#C3D1CD] text-[#B33B2A] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#1E2D33] tracking-tight leading-tight">
                Tháp Đá Cân Bằng
              </h1>
              <p className="text-xs font-medium text-[#43585F] mt-0.5">
                Con lắc thả đá & giữ tâm vườn thiền
              </p>
            </div>
          </div>

          {/* Score, Height & Lives Card */}
          <div className="rounded-2xl bg-[#F4F7F5] border border-[#C3D1CD] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#43585F]">Điểm hiện tại</span>
              {hud.perfectStreak >= 2 && (
                <span className="text-xs font-extrabold text-[#8E4F0A] tabular-nums">
                  Tĩnh Tâm ×{hud.perfectStreak}
                </span>
              )}
            </div>

            <div
              data-testid="stones-hud-score"
              className="font-display text-4xl font-extrabold text-[#1E2D33] tabular-nums leading-tight mt-0.5"
            >
              {hud.score.toLocaleString('vi-VN')}
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#D6E1DD] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#3C5057]">Nhịp thăng bằng</span>
              <span
                role="img"
                className="inline-flex items-center gap-1.5"
                aria-label={`Còn ${hud.lives}/${MAX_LIVES} nhịp`}
              >
                {Array.from({ length: MAX_LIVES }).map((_, i) => (
                  <Heart
                    key={i}
                    aria-hidden="true"
                    className={`w-4 h-4 ${
                      i < hud.lives ? 'text-[#B33B2A] fill-[#B33B2A]' : 'text-[#A9BCB6]'
                    }`}
                  />
                ))}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-[#43585F] font-medium">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#8E4F0A] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          {/* Ability 1: Calm Breeze [C] */}
          <button
            type="button"
            data-testid="calm-breeze-btn"
            disabled={!canCalm}
            aria-label={`Kích hoạt Gió Tĩnh (còn ${hud.calmCharges}/${MAX_CALM_CHARGES}, phím C)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleCalmBreeze();
            }}
            className={`w-full rounded-2xl border px-4 py-3 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              hud.calmActive
                ? 'bg-[#DFF1E8] border-[#2B8A63]'
                : 'bg-[#F4F7F5] hover:bg-[#E9F0ED] border-[#C3D1CD]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1E2D33] whitespace-nowrap">
                <Wind className="w-4 h-4 text-[#1E6B4D]" aria-hidden="true" />
                <span>Gió Tĩnh</span>
                <span className="text-xs font-semibold text-[#43585F]">[C]</span>
              </span>
              <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                {Array.from({ length: MAX_CALM_CHARGES }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      idx < hud.calmCharges
                        ? 'bg-[#2B8A63] border-[#1A583E]'
                        : 'bg-transparent border-[#98ACA6]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#DCE6E2] overflow-hidden">
              <div
                ref={calmBarRef}
                className="h-full w-full rounded-full bg-[#2B8A63] origin-left"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>
            <div className="mt-1.5 text-[11px] font-medium text-[#43585F]">
              Làm chậm dây lắc & lặng gió · +1 mỗi 4 lần Hoàn Hảo
            </div>
          </button>

          {/* Ability 2: Wide Foundation Slate [S] */}
          <button
            type="button"
            data-testid="wide-slate-btn"
            disabled={!canSlate}
            aria-label={`Chọn Phiến Đá Nền Rộng (còn ${hud.slateCharges}/${MAX_SLATE_CHARGES}, phím S)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleWideSlate();
            }}
            className={`w-full rounded-2xl border px-4 py-3 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              hud.isWideSlate
                ? 'bg-[#F3EBD8] border-[#B68228]'
                : 'bg-[#F4F7F5] hover:bg-[#E9F0ED] border-[#C3D1CD]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1E2D33] whitespace-nowrap">
                <Layers className="w-4 h-4 text-[#8E4F0A]" aria-hidden="true" />
                <span>Đá Nền Rộng</span>
                <span className="text-xs font-semibold text-[#43585F]">[S]</span>
              </span>
              <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                {Array.from({ length: MAX_SLATE_CHARGES }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      idx < hud.slateCharges
                        ? 'bg-[#C99742] border-[#7D5A1C]'
                        : 'bg-transparent border-[#98ACA6]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#43585F]">
              Đổi sang phiến đá rộng cứu tháp · +1 mỗi 7 tầng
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F4F7F5] hover:bg-[#E8F0EC] border border-[#C3D1CD] text-[#1E2D33] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#43585F]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#1E6B4D]" aria-hidden="true" />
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F4F7F5] hover:bg-[#E8F0EC] disabled:opacity-45 border border-[#C3D1CD] text-[#1E2D33] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
              <span>Tạm dừng</span>
            </button>

            <button
              type="button"
              aria-label="Xếp lại tháp từ đầu"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                startNewRun();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F4F7F5] hover:bg-[#E8F0EC] border border-[#C3D1CD] text-[#1E2D33] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER STAGE: ZEN STONE GARDEN CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative flex items-center justify-center rounded-2xl overflow-hidden border-2 border-[#A8B8B3] bg-[#DCE7E2]"
            style={{
              aspectRatio: `${WORLD_WIDTH} / ${WORLD_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${WORLD_WIDTH} / ${WORLD_HEIGHT}), 510px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="stones-canvas"
              data-score={hud.score}
              data-height={hud.height}
              data-lives={hud.lives}
              data-calm-charges={hud.calmCharges}
              data-slate-charges={hud.slateCharges}
              aria-label="Khung thả đá con lắc Tháp Đá Cân Bằng"
              onPointerDown={(e) => {
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                handleDropStone();
              }}
              className={`w-full h-full block game-touch-surface ${
                phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
              }`}
            />

            {toastText && phase === 'playing' && (
              <div
                role="status"
                aria-live="polite"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[92%] text-center px-3.5 py-1.5 rounded-xl bg-[#20343B] border border-[#7BA39C] text-[#F2F7F5] font-bold text-xs animate-gentle-pop pointer-events-none"
              >
                {toastText}
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL: TOWER HEIGHT, BALANCE METER & GUIDE */}
        <aside
          aria-label="Thông số tháp đá và hướng dẫn"
          className="hidden lg:flex flex-col gap-3.5 w-full self-center"
        >
          <div className="rounded-2xl bg-[#F4F7F5] border border-[#C3D1CD] p-4">
            <div className="text-xs font-semibold text-[#43585F]">Chiều cao tháp đá</div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span
                data-testid="stones-hud-height"
                className="font-display text-3xl font-extrabold text-[#1E2D33] tabular-nums"
              >
                {hud.height} tầng
              </span>
              <span className="text-xs font-semibold text-[#43585F] tabular-nums">
                Cao nhất: {Math.max(record.bestHeight, hud.height)}
              </span>
            </div>

            <div className="mt-3 pt-3 border-t border-[#D6E1DD]">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#3C5057]">Độ ổn định tháp</span>
                <span
                  className={
                    hud.instabilityPct < 35
                      ? 'text-[#1E6B4D]'
                      : hud.instabilityPct < 70
                        ? 'text-[#8E4F0A]'
                        : 'text-[#B33B2A]'
                  }
                >
                  {balanceLabel}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full rounded-full bg-[#DCE6E2] overflow-hidden">
                <div
                  className={`h-full rounded-full origin-left transition-transform duration-200 ${
                    hud.instabilityPct < 35
                      ? 'bg-[#2B8A63]'
                      : hud.instabilityPct < 70
                        ? 'bg-[#C47C1A]'
                        : 'bg-[#B33B2A]'
                  }`}
                  style={{ transform: `scaleX(${Math.max(0.08, 1 - hud.instabilityPct / 100)})` }}
                />
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#D6E1DD] flex items-center justify-between text-xs">
              <span className="text-[#43585F] font-medium">Gió vườn thiền</span>
              <span className="font-bold text-[#283B42] tabular-nums">
                {hud.calmActive
                  ? 'Đang lặng gió'
                  : hud.windStrength === 0
                    ? 'Lặng (tầng 1–5)'
                    : `${hud.windStrength > 0 ? '→ Phải' : '← Trái'} cấp ${Math.abs(hud.windStrength)}`}
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-[#F4F7F5] border border-[#C3D1CD] p-4">
            <h2 className="font-display text-sm font-bold text-[#1E2D33] mb-2">Cách chơi nhanh</h2>
            <ul className="space-y-2 text-xs text-[#3C5057] leading-relaxed">
              <li>
                <strong className="text-[#1E2D33]">Nhấp chuột / Space:</strong> Thả viên đá khi dây
                lắc qua đúng tâm tháp.
              </li>
              <li>
                <strong className="text-[#8E4F0A]">Hoàn Hảo:</strong> Đặt lệch dưới 7px để nhận
                chuỗi nhân điểm & tiếng chuông thiền.
              </li>
              <li>
                <strong className="text-[#1E6B4D]">Từ tầng 6:</strong> Gió sớm nổi lên đẩy nhẹ đá
                đang rơi — hãy quan sát cánh hoa bay.
              </li>
            </ul>
          </div>
        </aside>

        {/* MOBILE BOTTOM DROP HINT */}
        <div className="flex lg:hidden items-center justify-between gap-2 w-full max-w-[460px] mx-auto px-3 py-1.5 rounded-xl bg-[#F4F7F5] border border-[#C3D1CD] text-xs font-semibold text-[#3C5057] shrink-0">
          <span>Chạm khung để thả đá vào tâm</span>
          <span className="tabular-nums text-[#1E6B4D]">
            {hud.windStrength === 0 ? 'Gió lặng' : `Gió ${hud.windStrength > 0 ? '→' : '←'}`}
          </span>
        </div>
      </div>

      {(phase === 'paused' || phase === 'gameover') && (
        <StoneStatusModal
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
