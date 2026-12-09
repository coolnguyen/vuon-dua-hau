import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutGrid, Pause, RotateCcw, Trophy, Volume2, VolumeX, Waves } from 'lucide-react';
import { SimpleStatusModal } from '../../components/SimpleStatusModal';
import { koiSoundEngine } from './audio';
import {
  createKoiWorld,
  getKoiBall,
  getRemainingTargets,
  type KoiWorld,
  launchKoiShot,
  POND_HEIGHT,
  POND_WIDTH,
  stepKoiWorld,
  triggerWaterRipple,
} from './physics';
import { KoiRenderer } from './renderer';
import { type KoiRecord, loadKoiRecord, saveKoiRecord } from './storage';

const GAMEOVER_KEY_GUARD_MS = 350;

interface KoiGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function KoiGame({ muted, onToggleMute, onExitToHub }: KoiGameProps) {
  const [phase, setPhase] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [record, setRecord] = useState<KoiRecord>(() => loadKoiRecord());
  const [toast, setToast] = useState<string | null>(null);

  const worldRef = useRef<KoiWorld>(createKoiWorld(1));
  const rendererRef = useRef<KoiRenderer>(new KoiRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const recordRef = useRef(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const gameOverAtRef = useRef<number>(0);
  const keysRef = useRef<Set<string>>(new Set());
  const dragPointerIdRef = useRef<number | null>(null);
  const dragRef = useRef<{ active: boolean; angle: number; power: number }>({
    active: false,
    angle: -Math.PI / 2,
    power: 0.72,
  });
  const frozenRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    round: 1,
    shotsLeft: worldRef.current.shotsLeft,
    targetsLeft: getRemainingTargets(worldRef.current),
    rippleCharges: worldRef.current.rippleCharges,
    aiming: true,
    powerPct: 72,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'koi';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2000);
  }, []);

  const syncHud = useCallback((w: KoiWorld) => {
    const targetsLeft = getRemainingTargets(w);
    const aiming = w.phase === 'aiming';
    const powerPct = Math.round(w.aimPower * 100);
    setHud((prev) =>
      prev.score === w.score &&
      prev.round === w.round &&
      prev.shotsLeft === w.shotsLeft &&
      prev.targetsLeft === targetsLeft &&
      prev.rippleCharges === w.rippleCharges &&
      prev.aiming === aiming &&
      prev.powerPct === powerPct
        ? prev
        : {
            score: w.score,
            round: w.round,
            shotsLeft: w.shotsLeft,
            targetsLeft,
            rippleCharges: w.rippleCharges,
            aiming,
            powerPct,
          },
    );
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    keysRef.current.clear();
    dragRef.current.active = false;
    dragPointerIdRef.current = null;
    phaseRef.current = 'paused';
    document.body.dataset.state = 'paused';
    setPhase('paused');
  }, []);

  const handleResume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    keysRef.current.clear();
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    keysRef.current.clear();
    dragRef.current.active = false;
    dragPointerIdRef.current = null;
    const fresh = createKoiWorld(1);
    worldRef.current = fresh;
    rendererRef.current.reset();
    runStartBestRef.current = recordRef.current.bestScore;
    gameOverAtRef.current = 0;
    setToast(null);
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
  }, [syncHud]);

  const handleFire = useCallback(
    (angle?: number, power?: number) => {
      if (phaseRef.current !== 'playing') return;
      const w = worldRef.current;
      const a = angle ?? w.aimAngle;
      const p = power ?? w.aimPower;
      if (launchKoiShot(w, a, p)) {
        const koi = getKoiBall(w);
        koiSoundEngine.playDash(p);
        rendererRef.current.spawnRipple(koi.x, koi.y, 44, '#FFD6A5');
        syncHud(w);
      }
    },
    [syncHud],
  );

  const handleRipple = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const w = worldRef.current;
    if (triggerWaterRipple(w)) {
      const koi = getKoiBall(w);
      koiSoundEngine.playWaveRipple();
      rendererRef.current.spawnRipple(koi.x, koi.y, 180, '#8CF5E6');
      showToast('Sóng Nước Lan Tỏa!');
      syncHud(w);
    }
  }, [showToast, syncHud]);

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
        handleRipple();
        return;
      }
      if (
        c === 'ArrowLeft' ||
        c === 'KeyA' ||
        c === 'ArrowRight' ||
        c === 'KeyD' ||
        c === 'ArrowUp' ||
        c === 'KeyW' ||
        c === 'ArrowDown' ||
        c === 'KeyS'
      ) {
        e.preventDefault();
        keysRef.current.add(c);
        return;
      }
      if ((c === 'Space' || c === 'Enter') && !e.repeat) {
        if (onButton) return;
        e.preventDefault();
        handleFire();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const onBlur = () => {
      keysRef.current.clear();
      dragRef.current.active = false;
      dragPointerIdRef.current = null;
    };
    const onGlobalPointerUp = (e: PointerEvent) => {
      if (!dragRef.current.active || dragPointerIdRef.current !== e.pointerId) return;
      const { angle, power } = dragRef.current;
      dragRef.current.active = false;
      dragPointerIdRef.current = null;
      handleFire(angle, power);
    };
    const onGlobalPointerCancel = (e: PointerEvent) => {
      if (dragPointerIdRef.current !== e.pointerId) return;
      dragRef.current.active = false;
      dragPointerIdRef.current = null;
    };
    const onVisibility = () => {
      if (document.hidden) onBlur();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onGlobalPointerUp);
    window.addEventListener('pointercancel', onGlobalPointerCancel);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onGlobalPointerUp);
      window.removeEventListener('pointercancel', onGlobalPointerCancel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleFire, handlePause, handleResume, handleRipple, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(POND_WIDTH * dpr));
    const pixelH = Math.max(1, Math.round(POND_HEIGHT * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(pixelW / POND_WIDTH, 0, 0, pixelH / POND_HEIGHT, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        if (w.phase === 'aiming') {
          const keys = keysRef.current;
          if (keys.has('ArrowLeft') || keys.has('KeyA')) w.aimAngle -= 2.1 * dt;
          if (keys.has('ArrowRight') || keys.has('KeyD')) w.aimAngle += 2.1 * dt;
          if (keys.has('ArrowUp') || keys.has('KeyW')) w.aimPower = Math.min(1, w.aimPower + 0.65 * dt);
          if (keys.has('ArrowDown') || keys.has('KeyS'))
            w.aimPower = Math.max(0.2, w.aimPower - 0.65 * dt);
        }

        const ev = stepKoiWorld(w, dt);
        rendererRef.current.update(dt);

        for (const h of ev.hits) {
          koiSoundEngine.playBallHit(h.speed);
          rendererRef.current.spawnRipple(h.x, h.y, 34, '#C2FAF1');
        }
        for (const p of ev.pocketed) {
          koiSoundEngine.playPocket(p.kind === 'gold');
          rendererRef.current.spawnRipple(p.x, p.y, 56, p.kind === 'gold' ? '#FFD166' : '#FF9BBF');
          if (p.kind === 'gold') showToast('Hoa Sen Vàng! +1 lượt đẩy');
        }
        if (ev.roundCleared) {
          showToast(`Qua hồ ${w.round - 1}! Thưởng thêm lượt đẩy`);
        }

        if (w.score > recordRef.current.bestScore || w.round > recordRef.current.bestRound) {
          const up = saveKoiRecord({
            bestScore: w.score,
            bestRound: w.round,
            orbsPocketed: w.orbsPocketed,
          });
          recordRef.current = up;
          setRecord(up);
        }

        if (ev.gameOver) {
          gameOverAtRef.current = performance.now();
          dragRef.current.active = false;
          dragPointerIdRef.current = null;
          phaseRef.current = 'gameover';
          document.body.dataset.state = 'gameover';
          setPhase('gameover');
        }

        syncHud(w);
        rendererRef.current.render(ctx, w, dragRef.current.active ? dragRef.current : null);
      } else if (frozenRef.current !== phaseRef.current) {
        frozenRef.current = phaseRef.current;
        rendererRef.current.render(ctx, w, null);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    };
  }, [showToast, syncHud]);

  const toPond = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return null;
    const r = c.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return {
      x: ((clientX - r.left) / r.width) * POND_WIDTH,
      y: ((clientY - r.top) / r.height) * POND_HEIGHT,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.phase !== 'aiming') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const pt = toPond(e.clientX, e.clientY);
    if (!pt) return;
    const koi = getKoiBall(worldRef.current);
    const dx = pt.x - koi.x;
    const dy = pt.y - koi.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const power = Math.max(0.25, Math.min(1, dist / 170));
    worldRef.current.aimAngle = angle;
    worldRef.current.aimPower = power;
    dragPointerIdRef.current = e.pointerId;
    dragRef.current = { active: true, angle, power };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || dragPointerIdRef.current !== e.pointerId) return;
    const pt = toPond(e.clientX, e.clientY);
    if (!pt) return;
    const koi = getKoiBall(worldRef.current);
    const dx = pt.x - koi.x;
    const dy = pt.y - koi.y;
    const angle = Math.atan2(dy, dx);
    const power = Math.max(0.22, Math.min(1, Math.hypot(dx, dy) / 170));
    worldRef.current.aimAngle = angle;
    worldRef.current.aimPower = power;
    dragRef.current = { active: true, angle, power };
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || dragPointerIdRef.current !== e.pointerId) return;
    const { angle, power } = dragRef.current;
    dragRef.current.active = false;
    dragPointerIdRef.current = null;
    handleFire(angle, power);
  };

  const displayedBest = Math.max(record.bestScore, hud.score);

  return (
    <main className="h-dvh w-full overflow-hidden bg-[#0A2528] text-[#EEF7F5] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1140px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_240px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[490px] mx-auto px-2 py-1.5 rounded-xl bg-[#0F3337] border border-[#245C61] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Chọn trò chơi khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onExitToHub();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#16454A] border border-[#2D6E74] text-[#FF9F68] cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] text-[#A2D0D3] leading-none">Điểm · Lượt</div>
              <div className="font-display text-sm sm:text-base font-extrabold tabular-nums truncate">
                {hud.score.toLocaleString('vi-VN')} · {hud.shotsLeft}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={hud.rippleCharges <= 0}
              aria-label={`Sóng Nước (còn ${hud.rippleCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleRipple();
              }}
              className="h-9 px-2 inline-flex items-center gap-1 rounded-lg bg-[#16454A] border border-[#2D6E74] text-[#8CF5E6] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <Waves className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hud.rippleCharges}</span>
            </button>
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#16454A] border border-[#2D6E74] cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#16454A] border border-[#2D6E74] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#123A3E] hover:bg-[#194C52] border border-[#29646B] text-[#FF9F68] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              Hồ Cá Koi Đẩy Bóng
            </h1>
            <p className="text-xs text-[#A5D0D3]">Hồ {hud.round} · Đẩy hoa sen vào 4 bồn lá góc</p>
          </div>

          <div className="rounded-2xl bg-[#0F3236] border border-[#245A60] p-4">
            <div className="text-xs font-semibold text-[#A5D0D3]">Điểm hiện tại</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#1D4D52] flex justify-between text-xs">
              <span className="text-[#A5D0D3]">Lượt đẩy còn</span>
              <span className="font-extrabold text-[#FFD166] tabular-nums">{hud.shotsLeft}</span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#A5D0D3]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#FF9F68] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={hud.rippleCharges <= 0}
            aria-label={`Sóng Nước (còn ${hud.rippleCharges}, phím C)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleRipple();
            }}
            className="w-full rounded-2xl bg-[#0F3236] hover:bg-[#16454B] disabled:opacity-45 border border-[#245A60] px-4 py-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#95F5E8]">
                <Waves className="w-4 h-4" aria-hidden="true" />
                <span>Sóng Nước [C]</span>
              </span>
              <span className="text-xs font-extrabold tabular-nums">{hud.rippleCharges}</span>
            </div>
            <div className="mt-1 text-[11px] text-[#A5D0D3]">
              Đẩy tỏa các hoa sen quanh cá Koi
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#0F3236] hover:bg-[#17464B] border border-[#245A60] text-xs font-semibold cursor-pointer transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#6CEAC4]" aria-hidden="true" />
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#0F3236] hover:bg-[#17464B] border border-[#245A60] text-xs font-semibold cursor-pointer transition-colors"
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#0F3236] hover:bg-[#17464B] border border-[#245A60] text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER POND CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#3C767B]"
            style={{
              aspectRatio: `${POND_WIDTH} / ${POND_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${POND_WIDTH} / ${POND_HEIGHT}), 560px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="koi-canvas"
              data-score={hud.score}
              data-round={hud.round}
              data-shots={hud.shotsLeft}
              data-targets={hud.targetsLeft}
              aria-label="Hồ Cá Koi Đẩy Bóng"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={(e) => {
                if (dragPointerIdRef.current !== e.pointerId) return;
                dragRef.current.active = false;
                dragPointerIdRef.current = null;
              }}
              className="w-full h-full block game-touch-surface cursor-crosshair"
            />
            {toast && (
              <div
                role="status"
                aria-live="polite"
                className="absolute top-3 left-1/2 -translate-x-1/2 z-10 max-w-[92%] text-center px-3.5 py-1.5 rounded-xl bg-[#0D393A] border border-[#6CF0DD] text-[#E9FFF9] text-xs font-bold pointer-events-none"
              >
                {toast}
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#0F3236] border border-[#245A60] p-4">
            <div className="text-xs font-semibold text-[#A5D0D3]">Hoa sen còn lại</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#FFB4CE]">
              {hud.targetsLeft} bóng
            </div>
            <div className="mt-2 text-xs text-[#A5D0D3]">Lực phóng: {hud.powerPct}%</div>
          </div>

          <div className="rounded-2xl bg-[#0F3236] border border-[#245A60] p-4 text-xs text-[#A9D5D8] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#EEF7F5]">Cách chơi</h2>
            <p>
              <strong className="text-white">Kéo chuột / ← → + Space:</strong> Ngắm hướng & lực lao
              cá Koi.
            </p>
            <p>
              <strong className="text-[#FFD166]">Hoa Sen Vàng:</strong> Vào lỗ tặng thêm +1 lượt và
              điểm gấp đôi.
            </p>
            <p>
              <strong className="text-[#8CF5E6]">Sóng Nước [C]:</strong> Đẩy bung cụm hoa sen bị kẹt
              góc.
            </p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Hết lượt đẩy rồi!'}
          subtitle={
            phase === 'paused'
              ? `Hồ ${hud.round} · Nhấn Esc hoặc P để tiếp tục`
              : `Bạn đã chinh phục tới Hồ ${hud.round}`
          }
          rulesHint="Kéo chạm hoặc dùng ← → ↑ ↓ + Space để ngắm hướng & lực lao cá Koi; nhấn [C] kích hoạt Sóng Nước gỡ kẹt."
          isNewBest={hud.score > 0 && hud.score > runStartBestRef.current}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Hồ đạt', value: `${hud.round}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="dark"
          accentClass="bg-[#F28C38] hover:bg-[#E07B27] text-[#1A0D05]"
          onResume={handleResume}
          onRestart={restart}
          onReturnHub={onExitToHub}
        />
      )}
    </main>
  );
}
