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
  const keysRef = useRef<Set<string>>(new Set());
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
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2000);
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

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    keysRef.current.clear();
    dragRef.current.active = false;
    const fresh = createKoiWorld(1);
    worldRef.current = fresh;
    rendererRef.current.reset();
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
      showToast('Sóng Nước Lan Tỏa!', );
      syncHud(w);
    }
  }, [showToast, syncHud]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const c = e.code;
      if (c === 'KeyM' && !e.repeat) {
        e.preventDefault();
        onToggleMute();
        return;
      }
      if (phaseRef.current === 'paused') {
        if ((c === 'Escape' || c === 'KeyP') && !e.repeat) {
          e.preventDefault();
          frozenRef.current = null;
          setPhase('playing');
        } else if (c === 'KeyR' && !e.repeat) {
          e.preventDefault();
          restart();
        }
        return;
      }
      if (phaseRef.current === 'gameover') {
        if ((c === 'Space' || c === 'Enter' || c === 'KeyR') && !e.repeat) {
          e.preventDefault();
          restart();
        }
        return;
      }
      if ((c === 'Escape' || c === 'KeyP') && !e.repeat) {
        e.preventDefault();
        setPhase('paused');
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
      if (c === 'ArrowLeft' || c === 'KeyA' || c === 'ArrowRight' || c === 'KeyD' || c === 'ArrowUp' || c === 'KeyW' || c === 'ArrowDown' || c === 'KeyS') {
        e.preventDefault();
        keysRef.current.add(c);
        return;
      }
      if ((c === 'Space' || c === 'Enter') && !e.repeat) {
        e.preventDefault();
        handleFire();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const onBlur = () => {
      keysRef.current.clear();
      dragRef.current.active = false;
    };
    const onGlobalPointerUp = () => {
      if (!dragRef.current.active) return;
      const { angle, power } = dragRef.current;
      dragRef.current.active = false;
      handleFire(angle, power);
    };
    const onGlobalPointerCancel = () => {
      dragRef.current.active = false;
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
  }, [handleFire, handleRipple, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = POND_WIDTH * dpr;
    canvas.height = POND_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        if (w.phase === 'aiming') {
          const keys = keysRef.current;
          if (keys.has('ArrowLeft') || keys.has('KeyA')) w.aimAngle -= 2.1 * dt;
          if (keys.has('ArrowRight') || keys.has('KeyD')) w.aimAngle += 2.1 * dt;
          if (keys.has('ArrowUp') || keys.has('KeyW')) w.aimPower = Math.min(1, w.aimPower + 0.65 * dt);
          if (keys.has('ArrowDown') || keys.has('KeyS')) w.aimPower = Math.max(0.2, w.aimPower - 0.65 * dt);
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
          const up = saveKoiRecord({ bestScore: w.score, bestRound: w.round, orbsPocketed: w.orbsPocketed });
          recordRef.current = up;
          setRecord(up);
        }

        if (ev.gameOver) {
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
    return { x: ((clientX - r.left) / r.width) * POND_WIDTH, y: ((clientY - r.top) / r.height) * POND_HEIGHT };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.phase !== 'aiming') return;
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
    dragRef.current = { active: true, angle, power };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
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

  const onPointerUp = () => {
    if (!dragRef.current.active) return;
    const { angle, power } = dragRef.current;
    dragRef.current.active = false;
    handleFire(angle, power);
  };

  const w = worldRef.current;
  const displayedBest = Math.max(record.bestScore, hud.score);

  return (
    <main className="h-dvh w-screen overflow-hidden bg-[#0A2528] text-[#EEF7F5] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6">
      <div className="w-full h-full max-w-[1140px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_240px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-2 w-full max-w-[490px] mx-auto px-2.5 py-1.5 rounded-xl bg-[#0F3337] border border-[#245C61] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="exit-hub-btn-mobile"
              aria-label="Chọn trò chơi khác"
              onClick={onExitToHub}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#16454A] border border-[#2D6E74] text-[#F27B35] cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[10px] text-[#95C5C8] leading-none">Điểm · Lượt</div>
              <div className="font-display text-base font-extrabold tabular-nums">
                {hud.score} · {hud.shotsLeft}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              disabled={hud.rippleCharges <= 0}
              onClick={handleRipple}
              className="h-9 px-2 inline-flex items-center gap-1 rounded-lg bg-[#16454A] border border-[#2D6E74] text-[#8CF5E6] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <Waves className="w-3.5 h-3.5" />
              <span>{hud.rippleCharges}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              onClick={onToggleMute}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#16454A] border border-[#2D6E74] cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Tạm dừng"
              onClick={() => setPhase('paused')}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#16454A] border border-[#2D6E74] cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* DESKTOP LEFT PANEL */}
        <section className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              data-testid="exit-hub-btn"
              onClick={onExitToHub}
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#123A3E] hover:bg-[#194C52] border border-[#29646B] text-[#FF9F68] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight whitespace-nowrap">
              Hồ Cá Koi Đẩy Bóng
            </h1>
            <p className="text-xs text-[#9CC7CA]">Hồ {hud.round} · Đẩy hoa sen vào 4 bồn lá góc</p>
          </div>

          <div className="rounded-2xl bg-[#0F3236] border border-[#245A60] p-4">
            <div className="text-xs font-semibold text-[#97C5C8]">Điểm hiện tại</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#1D4D52] flex justify-between text-xs">
              <span className="text-[#9CC7CA]">Lượt đẩy còn</span>
              <span className="font-extrabold text-[#FFD166] tabular-nums">{hud.shotsLeft}</span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#9CC7CA]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#FF9F68] tabular-nums">
                <Trophy className="w-3.5 h-3.5" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            tabIndex={-1}
            disabled={hud.rippleCharges <= 0}
            onClick={(e) => {
              e.currentTarget.blur();
              handleRipple();
            }}
            className="w-full rounded-2xl bg-[#0F3236] hover:bg-[#16454B] disabled:opacity-45 border border-[#245A60] px-4 py-3 text-left cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#95F5E8]">
                <Waves className="w-4 h-4" />
                <span>Sóng Nước [C]</span>
              </span>
              <span className="text-xs font-extrabold tabular-nums">{hud.rippleCharges}</span>
            </div>
            <div className="mt-1 text-[11px] text-[#9BC4C7]">Đẩy tỏa các hoa sen quanh cá Koi</div>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={onToggleMute}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#0F3236] hover:bg-[#17464B] border border-[#245A60] text-xs font-semibold cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#6CEAC4]" />}
              <span>{muted ? 'Im lặng' : 'Âm thanh'}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#0F3236] hover:bg-[#17464B] border border-[#245A60] text-xs font-semibold cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={restart}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#0F3236] hover:bg-[#17464B] border border-[#245A60] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER POND CANVAS */}
        <div className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center">
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#3C767B]"
            style={{
              aspectRatio: `${POND_WIDTH} / ${POND_HEIGHT}`,
              width: 'min(94vw, calc((100dvh - 134px) * 480 / 560), 560px)',
              maxHeight: 'min(100%, 710px)',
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
              onPointerCancel={() => {
                dragRef.current.active = false;
              }}
              className="w-full h-full block touch-none cursor-crosshair"
            />
            {toast && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-xl bg-[#0D393A] border border-[#6CF0DD] text-[#E9FFF9] text-xs font-bold whitespace-nowrap pointer-events-none">
                {toast}
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#0F3236] border border-[#245A60] p-4">
            <div className="text-xs font-semibold text-[#97C5C8]">Hoa sen còn lại</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#FFB4CE]">
              {hud.targetsLeft} bóng
            </div>
            <div className="mt-2 text-xs text-[#9CC7CA]">Lực phóng: {hud.powerPct}%</div>
          </div>

          <div className="rounded-2xl bg-[#0F3236] border border-[#245A60] p-4 text-xs text-[#A3CFD2] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#EEF7F5]">Cách chơi</h2>
            <p><strong className="text-white">Kéo chuột / ← → + Space:</strong> Ngắm hướng & lực lao cá Koi.</p>
            <p><strong className="text-[#FFD166]">Hoa Sen Vàng:</strong> Vào lỗ tặng thêm +1 lượt và điểm gấp đôi.</p>
            <p><strong className="text-[#8CF5E6]">Sóng Nước [C]:</strong> Đẩy bung cụm hoa sen bị kẹt góc.</p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Hết lượt đẩy rồi!'}
          subtitle={phase === 'paused' ? `Hồ ${hud.round} · Nhấn Esc hoặc P để tiếp tục` : `Bạn đã chinh phục tới Hồ ${hud.round}`}
          isNewBest={hud.score > 0 && hud.score >= record.bestScore}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Hồ đạt', value: `${w.round}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="dark"
          accentClass="bg-[#F27B35] hover:bg-[#DC6A27] text-white"
          onResume={() => {
            frozenRef.current = null;
            setPhase('playing');
          }}
          onRestart={restart}
          onReturnHub={onExitToHub}
        />
      )}
    </main>
  );
}
