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

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const fresh = createGearsWorld();
    worldRef.current = fresh;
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
      if (c === 'Space' && !e.repeat) {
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
  }, [handleFlipAll, handleFlipOne, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CLOCK_WIDTH * dpr;
    canvas.height = CLOCK_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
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
    <main className="h-dvh w-screen overflow-hidden bg-[#121824] text-[#F2ECE0] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-2 w-full max-w-[520px] mx-auto px-2.5 py-1.5 rounded-xl bg-[#1D2636] border border-[#32415A] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="exit-hub-btn-mobile"
              onClick={onExitToHub}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#273347] border border-[#3B4C69] text-[#F2C96B] cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <div className="font-display text-base font-extrabold tabular-nums">
              {hud.score} · {hud.delivered} bi
            </div>
          </div>
          <div className="flex items-center gap-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hud.lives ? 'text-[#E8635A] fill-[#E8635A]' : 'text-[#3B4C69]'}`} />
            ))}
            <button
              type="button"
              tabIndex={-1}
              onClick={handleFlipAll}
              className="h-9 px-2 ml-1 inline-flex items-center gap-1 rounded-lg bg-[#273347] border border-[#3B4C69] text-[#F2C96B] text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#273347] border border-[#3B4C69] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-[#F2C96B] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight whitespace-nowrap">
              Bánh Răng Đồng Hồ
            </h1>
            <p className="text-xs text-[#9AA8BE]">Đảo chiều mô-men xoắn & dẫn bi vào chuông vàng</p>
          </div>

          <div className="rounded-2xl bg-[#1D2636] border border-[#32415A] p-4">
            <div className="text-xs font-semibold text-[#9AA8BE]">Điểm cơ khí</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5 text-[#FFF8E8]">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#2E3C54] flex justify-between text-xs">
              <span className="text-[#9AA8BE]">Độ bền bộ máy</span>
              <span className="inline-flex gap-1">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Heart key={i} className={`w-4 h-4 ${i < hud.lives ? 'text-[#E8635A] fill-[#E8635A]' : 'text-[#3B4C69]'}`} />
                ))}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#9AA8BE]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#F2C96B] tabular-nums">
                <Trophy className="w-3.5 h-3.5" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              handleFlipAll();
            }}
            className="w-full rounded-2xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] px-4 py-3 text-left cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#F2C96B]">
                <RefreshCw className="w-4 h-4" />
                <span>Đảo Toàn Bộ [Space]</span>
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#9AA8BE]">Đảo chiều quay cả 5 bánh răng đồng thời</div>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={onToggleMute}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-xs font-semibold cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#85DFD8]" />}
              <span>{muted ? 'Im lặng' : 'Âm thanh'}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-xs font-semibold cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={restart}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#1D2636] hover:bg-[#273347] border border-[#32415A] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER CLOCKWORK CANVAS */}
        <div className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center">
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#465873]"
            style={{
              aspectRatio: `${CLOCK_WIDTH} / ${CLOCK_HEIGHT}`,
              width: 'min(100%, 94vw, calc((100dvh - 130px) * 520 / 480), 580px)',
              maxWidth: '100%',
              maxHeight: 'min(100%, 560px)',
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
              className="w-full h-full block touch-none cursor-pointer"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#1D2636] border border-[#32415A] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#9AA8BE]">
              <span>Bi đã vào chuông</span>
              <Cog className="w-4 h-4 text-[#F2C96B]" />
            </div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#FFF8E8]">
              {hud.delivered}
            </div>
            <div className="mt-1.5 text-xs text-[#85DFD8] font-semibold">
              Chuỗi nhịp đồng hồ: ×{Math.max(1, hud.combo)}
            </div>
          </div>

          <div className="rounded-2xl bg-[#1D2636] border border-[#32415A] p-4 text-xs text-[#9AA8BE] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#FFF8E8]">Vận hành</h2>
            <p><strong className="text-[#FFF8E8]">Nhấp bánh răng / Phím 1–5:</strong> Đổi chiều quay (Vàng ↻ sang phải, Ngọc ↺ sang trái).</p>
            <p><strong className="text-[#F2C96B]">Ống Chuông 2 bên:</strong> Hất bi bạc & bi vàng sang hai bên để ghi điểm.</p>
            <p><strong className="text-[#E8635A]">Lò Xo Kẹt ở giữa:</strong> Tránh để bi rơi thẳng xuống khe đỏ trung tâm.</p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Kẹt bộ máy đồng hồ!'}
          subtitle={phase === 'paused' ? 'Bánh Răng Đồng Hồ · Nhấn Esc hoặc P để tiếp tục' : `Bạn đã dẫn thành công ${hud.delivered} viên bi vào chuông`}
          isNewBest={hud.score > 0 && hud.score >= record.bestScore}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Bi vào ống', value: `${hud.delivered}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="dark"
          accentClass="bg-[#D9A13B] hover:bg-[#C28D2D] text-[#141A24]"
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
