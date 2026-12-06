import { useCallback, useEffect, useRef, useState } from 'react';
import { Cog, Heart, LayoutGrid, Pause, RefreshCw, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { SimpleStatusModal } from '../../components/SimpleStatusModal';
import { gearsSoundEngine } from './audio';
import {
  CLOCK_HEIGHT,
  CLOCK_WIDTH,
  createGearsWorld,
  findGearAtPoint,
  type GearsWorld,
  stepGearsWorld,
  toggleAllGears,
  toggleGearDirection,
} from './physics';
import { GearsRenderer } from './renderer';
import { type GearsRecord, loadGearsRecord, saveGearsRecord } from './storage';

const GAMEOVER_KEY_GUARD_MS = 350;

interface GearsGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function GearsGame({ muted, onToggleMute, onExitToHub }: GearsGameProps) {
  const [phase, setPhase] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [record, setRecord] = useState<GearsRecord>(() => loadGearsRecord());

  const worldRef = useRef<GearsWorld>(createGearsWorld());
  const rendererRef = useRef<GearsRenderer>(new GearsRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const recordRef = useRef(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const gameOverAtRef = useRef<number>(0);
  const frozenRef = useRef<string | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    delivered: 0,
    combo: 0,
    lives: 3,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'gears';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const syncHud = useCallback((w: GearsWorld) => {
    setHud((prev) =>
      prev.score === w.score &&
      prev.delivered === w.delivered &&
      prev.combo === w.combo &&
      prev.lives === w.lives
        ? prev
        : { score: w.score, delivered: w.delivered, combo: w.combo, lives: w.lives },
    );
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    phaseRef.current = 'paused';
    document.body.dataset.state = 'paused';
    setPhase('paused');
  }, []);

  const handleResume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const fresh = createGearsWorld();
    worldRef.current = fresh;
    runStartBestRef.current = recordRef.current.bestScore;
    gameOverAtRef.current = 0;
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
  }, [syncHud]);

  const handleFlipAll = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (toggleAllGears(worldRef.current)) {
      gearsSoundEngine.playReverse();
    }
  }, []);

  const handleFlipOne = useCallback((id: number) => {
    if (phaseRef.current !== 'playing') return;
    if (toggleGearDirection(worldRef.current, id)) {
      gearsSoundEngine.playReverse();
    }
  }, []);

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
      if (c === 'Space' && !e.repeat) {
        if (onButton) return;
        e.preventDefault();
        handleFlipAll();
        return;
      }
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(c) && !e.repeat) {
        e.preventDefault();
        handleFlipOne(Number(c.replace('Digit', '')));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleFlipAll, handleFlipOne, handlePause, handleResume, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(CLOCK_WIDTH * dpr));
    const pixelH = Math.max(1, Math.round(CLOCK_HEIGHT * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(pixelW / CLOCK_WIDTH, 0, 0, pixelH / CLOCK_HEIGHT, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        const ev = stepGearsWorld(w, dt);
        rendererRef.current.update(dt);

        if (ev.gearContact) gearsSoundEngine.playGearContact();
        if (ev.delivered > 0) gearsSoundEngine.playChime(w.combo);
        if (ev.jammed) gearsSoundEngine.playJam();

        if (w.score > recordRef.current.bestScore || w.delivered > recordRef.current.bestDelivered) {
          const up = saveGearsRecord({ bestScore: w.score, bestDelivered: w.delivered });
          recordRef.current = up;
          setRecord(up);
        }

        if (ev.gameOver) {
          gameOverAtRef.current = performance.now();
          phaseRef.current = 'gameover';
          document.body.dataset.state = 'gameover';
          setPhase('gameover');
        }

        syncHud(w);
        rendererRef.current.render(ctx, w);
      } else if (frozenRef.current !== phaseRef.current) {
        frozenRef.current = phaseRef.current;
        rendererRef.current.render(ctx, w);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [syncHud]);

  const displayedBest = Math.max(record.bestScore, hud.score);

  return (
    <main className="h-dvh w-full overflow-hidden bg-[#121824] text-[#F2ECE0] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[520px] mx-auto px-2 py-1.5 rounded-xl bg-[#1D2636] border border-[#32415A] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onExitToHub();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#273347] border border-[#3B4C69] text-[#F2C96B] cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="font-display text-sm sm:text-base font-extrabold tabular-nums truncate">
              {hud.score.toLocaleString('vi-VN')} · {hud.delivered} bi
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <div
              role="img"
              aria-label={`Độ bền bộ máy còn ${hud.lives} trên 3`}
              className="flex items-center gap-0.5 mr-0.5"
            >
              {Array.from({ length: 3 }).map((_, i) => (
                <Heart
                  key={i}
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${
                    i < hud.lives ? 'text-[#E8635A] fill-[#E8635A]' : 'text-[#3B4C69]'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="Đảo chiều toàn bộ bánh răng"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleFlipAll();
              }}
              className="h-9 px-2 inline-flex items-center gap-1 rounded-lg bg-[#273347] border border-[#3B4C69] text-[#F2C96B] text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#273347] border border-[#3B4C69] cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#273347] border border-[#3B4C69] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-[#F2C96B] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Bánh Răng Đồng Hồ</h1>
            <p className="text-xs text-[#AAB7CB]">
              Đảo chiều mô-men xoắn & dẫn bi vào chuông vàng
            </p>
          </div>

          <div className="rounded-2xl bg-[#1D2636] border border-[#32415A] p-4">
            <div className="text-xs font-semibold text-[#AAB7CB]">Điểm cơ khí</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5 text-[#FFF8E8]">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#2E3C54] flex justify-between text-xs">
              <span className="text-[#AAB7CB]">Độ bền bộ máy</span>
              <span
                role="img"
                aria-label={`Độ bền bộ máy còn ${hud.lives} trên 3`}
                className="inline-flex gap-1"
              >
                {Array.from({ length: 3 }).map((_, i) => (
                  <Heart
                    key={i}
                    aria-hidden="true"
                    className={`w-4 h-4 ${
                      i < hud.lives ? 'text-[#E8635A] fill-[#E8635A]' : 'text-[#3B4C69]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#AAB7CB]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#F2C96B] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            aria-label="Đảo chiều toàn bộ bánh răng (phím Space)"
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleFlipAll();
            }}
            className="w-full rounded-2xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] px-4 py-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#F2C96B]">
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Đảo Toàn Bộ [Space]</span>
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#AAB7CB]">
              Đảo chiều quay cả 5 bánh răng đồng thời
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-xs font-semibold cursor-pointer transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#85DFD8]" aria-hidden="true" />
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-xs font-semibold cursor-pointer transition-colors"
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER CLOCKWORK CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#465873]"
            style={{
              aspectRatio: `${CLOCK_WIDTH} / ${CLOCK_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${CLOCK_WIDTH} / ${CLOCK_HEIGHT}), 580px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="gears-canvas"
              data-score={hud.score}
              data-delivered={hud.delivered}
              data-lives={hud.lives}
              aria-label="Bánh Răng Đồng Hồ"
              onPointerDown={(e) => {
                if (phaseRef.current !== 'playing') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const x = ((e.clientX - rect.left) / rect.width) * CLOCK_WIDTH;
                const y = ((e.clientY - rect.top) / rect.height) * CLOCK_HEIGHT;
                const hit = findGearAtPoint(worldRef.current, x, y);
                if (hit) {
                  handleFlipOne(hit.id);
                } else {
                  handleFlipAll();
                }
              }}
              className="w-full h-full block game-touch-surface cursor-pointer"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#1D2636] border border-[#32415A] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#AAB7CB]">
              <span>Bi đã vào chuông</span>
              <Cog className="w-4 h-4 text-[#F2C96B]" aria-hidden="true" />
            </div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#FFF8E8]">
              {hud.delivered}
            </div>
            <div className="mt-1.5 text-xs text-[#85DFD8] font-semibold">
              Chuỗi nhịp đồng hồ: ×{Math.max(1, hud.combo)}
            </div>
          </div>

          <div className="rounded-2xl bg-[#1D2636] border border-[#32415A] p-4 text-xs text-[#AAB7CB] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#FFF8E8]">Vận hành</h2>
            <p>
              <strong className="text-[#FFF8E8]">Nhấp bánh răng / Phím 1–5:</strong> Đổi chiều quay
              (Vàng ↻ sang phải, Ngọc ↺ sang trái).
            </p>
            <p>
              <strong className="text-[#F2C96B]">Ống Chuông 2 bên:</strong> Hất bi bạc & bi vàng
              sang hai bên để ghi điểm.
            </p>
            <p>
              <strong className="text-[#FF8A80]">Lò Xo Kẹt ở giữa:</strong> Tránh để bi rơi thẳng
              xuống khe đỏ trung tâm.
            </p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Kẹt bộ máy đồng hồ!'}
          subtitle={
            phase === 'paused'
              ? 'Bánh Răng Đồng Hồ · Nhấn Esc hoặc P để tiếp tục'
              : `Bạn đã dẫn thành công ${hud.delivered} viên bi vào chuông`
          }
          rulesHint="Chạm từng bánh răng (hoặc phím 1–5) để đảo chiều quay; nhấn Space để đảo toàn bộ, dẫn bi vào 2 Ống Chuông bên hông và tránh khe đỏ ở giữa."
          isNewBest={hud.score > 0 && hud.score > runStartBestRef.current}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Bi vào ống', value: `${hud.delivered}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="dark"
          accentClass="bg-[#D9A13B] hover:bg-[#C28D2D] text-[#141A24]"
          onResume={handleResume}
          onRestart={restart}
          onReturnHub={onExitToHub}
        />
      )}
    </main>
  );
}
