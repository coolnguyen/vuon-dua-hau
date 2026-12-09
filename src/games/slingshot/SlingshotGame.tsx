import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Hammer, LayoutGrid, Pause, RotateCcw, Target, Trophy, Volume2, VolumeX } from 'lucide-react';
import { SimpleStatusModal } from '../../components/SimpleStatusModal';
import { slingshotSoundEngine } from './audio';
import {
  COURT_HEIGHT,
  COURT_WIDTH,
  createSlingshotWorld,
  getRemainingJars,
  launchStone,
  MAX_PULL,
  SLING_X,
  SLING_Y,
  type SlingshotWorld,
  stepSlingshotWorld,
  toggleHeavyAmmo,
} from './physics';
import { SlingshotRenderer } from './renderer';
import { loadSlingshotRecord, saveSlingshotRecord, type SlingshotRecord } from './storage';

const GAMEOVER_KEY_GUARD_MS = 350;

interface SlingshotGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function SlingshotGame({ muted, onToggleMute, onExitToHub }: SlingshotGameProps) {
  const [phase, setPhase] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [record, setRecord] = useState<SlingshotRecord>(() => loadSlingshotRecord());

  const worldRef = useRef<SlingshotWorld>(createSlingshotWorld(1));
  const rendererRef = useRef<SlingshotRenderer>(new SlingshotRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const recordRef = useRef(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const gameOverAtRef = useRef<number>(0);
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const dragPointerIdRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const dragPullRef = useRef<{ x: number; y: number } | null>(null);
  const previewAngleRef = useRef(-0.58);
  const previewPowerRef = useRef(0.78);
  const frozenRef = useRef<string | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    stage: 1,
    shotsLeft: 5,
    jarsLeft: 2,
    heavyCharges: 2,
    heavySelected: false,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'slingshot';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const syncHud = useCallback((w: SlingshotWorld) => {
    const jars = getRemainingJars(w);
    setHud((prev) =>
      prev.score === w.score &&
      prev.stage === w.stage &&
      prev.shotsLeft === w.shotsLeft &&
      prev.jarsLeft === jars &&
      prev.heavyCharges === w.heavyCharges &&
      prev.heavySelected === w.heavySelected
        ? prev
        : {
            score: w.score,
            stage: w.stage,
            shotsLeft: w.shotsLeft,
            jarsLeft: jars,
            heavyCharges: w.heavyCharges,
            heavySelected: w.heavySelected,
          },
    );
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    keysRef.current = { left: false, right: false, up: false, down: false };
    draggingRef.current = false;
    dragPointerIdRef.current = null;
    dragPullRef.current = null;
    phaseRef.current = 'paused';
    document.body.dataset.state = 'paused';
    setPhase('paused');
  }, []);

  const handleResume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    keysRef.current = { left: false, right: false, up: false, down: false };
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const fresh = createSlingshotWorld(1);
    worldRef.current = fresh;
    keysRef.current = { left: false, right: false, up: false, down: false };
    draggingRef.current = false;
    dragPointerIdRef.current = null;
    dragPullRef.current = null;
    previewAngleRef.current = fresh.aimAngle;
    previewPowerRef.current = fresh.aimPower;
    runStartBestRef.current = recordRef.current.bestScore;
    gameOverAtRef.current = 0;
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
  }, [syncHud]);

  const handleToggleHeavy = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (toggleHeavyAmmo(worldRef.current)) {
      syncHud(worldRef.current);
    }
  }, [syncHud]);

  const fireCurrentAim = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const w = worldRef.current;
    const heavy = w.heavySelected && w.heavyCharges > 0;
    if (launchStone(w, previewAngleRef.current, previewPowerRef.current)) {
      slingshotSoundEngine.playLaunch(heavy);
      syncHud(w);
    }
  }, [syncHud]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const c = e.code;
      const onButton =
        e.target instanceof HTMLElement && e.target.closest('button, a, [role="button"]') !== null;

      if (c === 'KeyM' && !e.repeat) {
        e.preventDefault();
        onToggleMute();
        return;
      }
      if (phaseRef.current === 'paused') {
        if ((c === 'Escape' || c === 'KeyP') && !e.repeat) {
          e.preventDefault();
          handleResume();
        } else if (c === 'KeyR' && !e.repeat) {
          e.preventDefault();
          restart();
        }
        return;
      }
      if (phaseRef.current === 'gameover') {
        if ((c === 'Space' || c === 'Enter' || c === 'KeyR') && !e.repeat) {
          if (performance.now() - gameOverAtRef.current < GAMEOVER_KEY_GUARD_MS) return;
          if ((c === 'Space' || c === 'Enter') && onButton) return;
          e.preventDefault();
          restart();
        }
        return;
      }
      if ((c === 'Escape' || c === 'KeyP') && !e.repeat) {
        e.preventDefault();
        handlePause();
        return;
      }
      if (c === 'KeyR' && !e.repeat) {
        e.preventDefault();
        restart();
        return;
      }
      if (c === 'KeyC' && !e.repeat) {
        e.preventDefault();
        handleToggleHeavy();
        return;
      }
      if (c === 'ArrowUp' || c === 'KeyW') {
        e.preventDefault();
        keysRef.current.up = true;
      } else if (c === 'ArrowDown' || c === 'KeyS') {
        e.preventDefault();
        keysRef.current.down = true;
      } else if (c === 'ArrowRight' || c === 'KeyD') {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (c === 'ArrowLeft' || c === 'KeyA') {
        e.preventDefault();
        keysRef.current.left = true;
      } else if ((c === 'Space' || c === 'Enter') && !e.repeat) {
        if (onButton) return;
        e.preventDefault();
        fireCurrentAim();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') keysRef.current.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keysRef.current.down = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
    };
    const clearAll = () => {
      keysRef.current = { left: false, right: false, up: false, down: false };
      draggingRef.current = false;
      dragPointerIdRef.current = null;
      dragPullRef.current = null;
    };
    const onGlobalPointerUp = (e: PointerEvent) => {
      if (!draggingRef.current || dragPointerIdRef.current !== e.pointerId) return;
      draggingRef.current = false;
      dragPointerIdRef.current = null;
      dragPullRef.current = null;
      fireCurrentAim();
    };
    const onGlobalPointerCancel = (e: PointerEvent) => {
      if (dragPointerIdRef.current !== e.pointerId) return;
      draggingRef.current = false;
      dragPointerIdRef.current = null;
      dragPullRef.current = null;
    };
    const onVisibility = () => {
      if (document.hidden) clearAll();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAll);
    window.addEventListener('pointerup', onGlobalPointerUp);
    window.addEventListener('pointercancel', onGlobalPointerCancel);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAll);
      window.removeEventListener('pointerup', onGlobalPointerUp);
      window.removeEventListener('pointercancel', onGlobalPointerCancel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fireCurrentAim, handlePause, handleResume, handleToggleHeavy, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(COURT_WIDTH * dpr));
    const pixelH = Math.max(1, Math.round(COURT_HEIGHT * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(pixelW / COURT_WIDTH, 0, 0, pixelH / COURT_HEIGHT, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;

        if (w.phase === 'aiming' && !draggingRef.current) {
          const k = keysRef.current;
          const angleDir = (k.down ? 1 : 0) - (k.up ? 1 : 0);
          const powerDir = (k.right ? 1 : 0) - (k.left ? 1 : 0);
          if (angleDir !== 0) {
            previewAngleRef.current = Math.max(
              -1.25,
              Math.min(-0.12, previewAngleRef.current + angleDir * 1.15 * dt),
            );
          }
          if (powerDir !== 0) {
            previewPowerRef.current = Math.max(
              0.3,
              Math.min(1, previewPowerRef.current + powerDir * 0.75 * dt),
            );
          }
        }

        const ev = stepSlingshotWorld(w, dt);
        rendererRef.current.update(dt);

        if (ev.impacts.length > 0) {
          slingshotSoundEngine.playImpact(ev.impacts.includes('jar') ? 'jar' : ev.impacts[0]);
        }
        if (ev.stageCleared) slingshotSoundEngine.playStageClear();

        if (w.score > recordRef.current.bestScore || w.stage > recordRef.current.bestStage) {
          const up = saveSlingshotRecord({ bestScore: w.score, bestStage: w.stage });
          recordRef.current = up;
          setRecord(up);
        }

        if (ev.gameOver) {
          gameOverAtRef.current = performance.now();
          draggingRef.current = false;
          dragPointerIdRef.current = null;
          dragPullRef.current = null;
          phaseRef.current = 'gameover';
          document.body.dataset.state = 'gameover';
          setPhase('gameover');
        }

        syncHud(w);
        rendererRef.current.render(
          ctx,
          w,
          dragPullRef.current,
          previewAngleRef.current,
          previewPowerRef.current,
        );
      } else if (frozenRef.current !== phaseRef.current) {
        frozenRef.current = phaseRef.current;
        rendererRef.current.render(
          ctx,
          w,
          dragPullRef.current,
          previewAngleRef.current,
          previewPowerRef.current,
        );
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [syncHud]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: SLING_X, y: SLING_Y };
    }
    return {
      x: ((e.clientX - rect.left) / rect.width) * COURT_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * COURT_HEIGHT,
    };
  };

  const updateDrag = (pt: { x: number; y: number }) => {
    const dx = SLING_X - pt.x;
    const dy = SLING_Y - pt.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_PULL, dist);
    const angle = Math.atan2(dy, Math.max(12, dx));
    previewAngleRef.current = Math.max(-1.28, Math.min(-0.08, angle));
    previewPowerRef.current = Math.max(0.25, Math.min(1, clamped / MAX_PULL));
    dragPullRef.current = {
      x: SLING_X - Math.cos(previewAngleRef.current) * clamped,
      y: SLING_Y - Math.sin(previewAngleRef.current) * clamped,
    };
  };

  const displayedBest = Math.max(record.bestScore, hud.score);

  return (
    <main className="h-dvh w-full overflow-hidden bg-[#F2D3B3] text-[#351F14] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[580px] mx-auto px-2 py-1.5 rounded-xl bg-[#FDF2E5] border border-[#D8A780] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onExitToHub();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#F5DFC8] border border-[#D8A780] text-[#A33B20] cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="font-display text-sm sm:text-base font-extrabold tabular-nums truncate">
              {hud.score.toLocaleString('vi-VN')} · M{hud.stage}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-xs font-bold text-[#8A361B] tabular-nums mr-0.5">
              Đá {hud.shotsLeft}
            </span>
            <button
              type="button"
              disabled={hud.heavyCharges <= 0 && !hud.heavySelected}
              aria-pressed={hud.heavySelected}
              aria-label={`Chọn Bi Sắt Nặng (còn ${hud.heavyCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleToggleHeavy();
              }}
              className={`h-9 px-2 inline-flex items-center gap-1 rounded-lg border text-xs font-bold disabled:opacity-40 cursor-pointer ${
                hud.heavySelected
                  ? 'bg-[#363E47] text-white border-[#363E47]'
                  : 'bg-[#F5DFC8] border-[#D8A780]'
              }`}
            >
              <Hammer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hud.heavyCharges}</span>
            </button>
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#F5DFC8] border border-[#D8A780] cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#F5DFC8] border border-[#D8A780] cursor-pointer"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* DESKTOP LEFT PANEL */}
        <section className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="exit-hub-btn"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onExitToHub();
              }}
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#FDF2E5] hover:bg-[#F5E0CA] border border-[#D8A780] text-[#A33B20] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Súng Ná Gốm Sứ</h1>
            <p className="text-xs text-[#5D3925]">Quỹ đạo parabol & sập tháp gốm sân nung</p>
          </div>

          <div className="rounded-2xl bg-[#FDF2E5] border border-[#D8A780] p-4">
            <div className="text-xs font-semibold text-[#5D3925]">Điểm số</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#EBD0B5] flex justify-between text-xs">
              <span className="text-[#5D3925]">Viên đá còn lại</span>
              <span className="font-bold text-[#A33B20] tabular-nums">{hud.shotsLeft} viên</span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#5D3925]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#8E4C0A] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={hud.heavyCharges <= 0 && !hud.heavySelected}
            aria-pressed={hud.heavySelected}
            aria-label={`Chọn Bi Sắt Nặng (còn ${hud.heavyCharges}, phím C)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleToggleHeavy();
            }}
            className={`w-full rounded-2xl border px-4 py-3 text-left cursor-pointer disabled:opacity-45 transition-colors ${
              hud.heavySelected
                ? 'bg-[#363E47] border-[#262C33] text-white'
                : 'bg-[#FDF2E5] hover:bg-[#F5E0CA] border-[#D8A780] text-[#351F14]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Hammer className="w-4 h-4" aria-hidden="true" />
                <span>Bi Sắt Nặng [C]</span>
              </span>
              <span className="text-xs font-extrabold tabular-nums">{hud.heavyCharges}</span>
            </div>
            <div
              className={`mt-1 text-[11px] ${hud.heavySelected ? 'text-white/85' : 'text-[#5D3925]'}`}
            >
              {hud.heavySelected
                ? 'Đã nạp bi sắt! Xuyên phá gỗ & gốm'
                : 'Sát thương ×2, công phá tường gốm dày'}
            </div>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FDF2E5] hover:bg-[#F5E0CA] border border-[#D8A780] text-xs font-semibold cursor-pointer transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#1E6D4E]" aria-hidden="true" />
              )}
              <span>{muted ? 'Im lặng' : 'Âm thanh'}</span>
            </button>
            <button
              type="button"
              aria-label="Tạm dừng trò chơi"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handlePause();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FDF2E5] hover:bg-[#F5E0CA] border border-[#D8A780] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Pause className="w-4 h-4" aria-hidden="true" />
              <span>Tạm dừng</span>
            </button>
            <button
              type="button"
              aria-label="Chơi lại từ đầu"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                restart();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FDF2E5] hover:bg-[#F5E0CA] border border-[#D8A780] text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER COURTYARD CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#C4895D]"
            style={{
              aspectRatio: `${COURT_WIDTH} / ${COURT_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${COURT_WIDTH} / ${COURT_HEIGHT}), 680px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="slingshot-canvas"
              data-score={hud.score}
              data-stage={hud.stage}
              data-shots={hud.shotsLeft}
              aria-label="Súng Ná Gốm Sứ"
              onPointerDown={(e) => {
                if (phaseRef.current !== 'playing' || worldRef.current.phase !== 'aiming') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                dragPointerIdRef.current = e.pointerId;
                draggingRef.current = true;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointer events
                }
                updateDrag(toCanvasCoords(e));
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current || dragPointerIdRef.current !== e.pointerId) return;
                updateDrag(toCanvasCoords(e));
              }}
              onPointerUp={(e) => {
                if (!draggingRef.current || dragPointerIdRef.current !== e.pointerId) return;
                draggingRef.current = false;
                dragPointerIdRef.current = null;
                updateDrag(toCanvasCoords(e));
                dragPullRef.current = null;
                fireCurrentAim();
              }}
              onPointerCancel={(e) => {
                if (dragPointerIdRef.current !== e.pointerId) return;
                draggingRef.current = false;
                dragPointerIdRef.current = null;
                dragPullRef.current = null;
              }}
              className="w-full h-full block game-touch-surface cursor-crosshair"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#FDF2E5] border border-[#D8A780] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#5D3925]">
              <span>Màn sân gốm</span>
              <Target className="w-4 h-4 text-[#A33B20]" aria-hidden="true" />
            </div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5">
              Màn {hud.stage}
            </div>
            <div className="mt-1.5 text-xs text-[#8E4C0A] font-bold">
              Còn {hud.jarsLeft} Bình Ngọc Vàng
            </div>
          </div>

          <div className="rounded-2xl bg-[#FDF2E5] border border-[#D8A780] p-4 text-xs text-[#543422] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#351F14]">Cách chơi</h2>
            <p>
              <strong className="text-[#351F14]">Kéo ngược từ chạc ná:</strong> Chỉnh hướng & lực
              bắn, thả tay để phóng đá.
            </p>
            <p>
              <strong className="text-[#351F14]">Phím mũi tên + Space:</strong> Giữ mũi tên chỉnh
              góc/lực mượt mà và bắn bằng Space.
            </p>
            <p>
              <strong className="text-[#8E4C0A]">Sập công trình:</strong> Đánh gãy trụ gỗ để khối
              gốm trên cao rơi đè vỡ bình vàng.
            </p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Hết đá ném!'}
          subtitle={
            phase === 'paused'
              ? 'Súng Ná Gốm Sứ · Nhấn Esc hoặc P để tiếp tục'
              : `Bạn đã chinh phục tới Màn ${hud.stage}`
          }
          rulesHint="Kéo ngược từ chạc ná hoặc giữ WASD/mũi tên để ngắm parabol rồi nhấn Space; dùng [C] đổi Bi Sắt Nặng xuyên phá tường gốm."
          isNewBest={hud.score > 0 && hud.score > runStartBestRef.current}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Màn cao', value: `${hud.stage}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="light"
          accentClass="bg-[#AD462B] hover:bg-[#943A22] text-white"
          onResume={handleResume}
          onRestart={restart}
          onReturnHub={onExitToHub}
        />
      )}
    </main>
  );
}
