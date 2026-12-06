import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, LayoutGrid, Pause, RotateCcw, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { SimpleStatusModal } from '../../components/SimpleStatusModal';
import { bridgeSoundEngine } from './audio';
import {
  type BridgeWorld,
  createBridgeWorld,
  GROVE_HEIGHT,
  GROVE_WIDTH,
  setBridgeTargetX,
  stepBridgeWorld,
  triggerBridgeSnap,
} from './physics';
import { BridgeRenderer } from './renderer';
import { type BridgeRecord, loadBridgeRecord, saveBridgeRecord } from './storage';

interface BridgeGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function BridgeGame({ muted, onToggleMute, onExitToHub }: BridgeGameProps) {
  const [phase, setPhase] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [record, setRecord] = useState<BridgeRecord>(() => loadBridgeRecord());

  const worldRef = useRef<BridgeWorld>(createBridgeWorld());
  const rendererRef = useRef<BridgeRenderer>(new BridgeRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const recordRef = useRef(record);
  const keysRef = useRef({ left: false, right: false });
  const frozenRef = useRef<string | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    combo: 0,
    lives: 3,
    snapReady: true,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'bridge';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const syncHud = useCallback((w: BridgeWorld) => {
    const snapReady = w.snapCooldown <= 0;
    setHud((prev) =>
      prev.score === w.score &&
      prev.combo === w.combo &&
      prev.lives === w.lives &&
      prev.snapReady === snapReady
        ? prev
        : { score: w.score, combo: w.combo, lives: w.lives, snapReady },
    );
  }, []);

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const fresh = createBridgeWorld();
    worldRef.current = fresh;
    keysRef.current = { left: false, right: false };
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
  }, [syncHud]);

  const handleSnap = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (triggerBridgeSnap(worldRef.current)) {
      bridgeSoundEngine.playBounce(true);
      syncHud(worldRef.current);
    }
  }, [syncHud]);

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
      if (c === 'ArrowLeft' || c === 'KeyA') keysRef.current.left = true;
      if (c === 'ArrowRight' || c === 'KeyD') keysRef.current.right = true;
      if ((c === 'Space' || c === 'ArrowUp' || c === 'KeyW') && !e.repeat) {
        e.preventDefault();
        handleSnap();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
    };
    const onBlur = () => {
      keysRef.current = { left: false, right: false };
    };
    const onVisibility = () => {
      if (document.hidden) onBlur();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleSnap, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = GROVE_WIDTH * dpr;
    canvas.height = GROVE_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        const ev = stepBridgeWorld(w, dt, dir);
        rendererRef.current.update(dt);

        if (ev.bounced) bridgeSoundEngine.playBounce(ev.boostedBounce);
        if (ev.scored > 0) bridgeSoundEngine.playBasketScore(w.combo);
        if (ev.missed) bridgeSoundEngine.playMiss();

        if (w.score > recordRef.current.bestScore || w.maxCombo > recordRef.current.bestCombo) {
          const up = saveBridgeRecord({ bestScore: w.score, bestCombo: w.maxCombo });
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
    <main className="h-dvh w-screen overflow-hidden bg-[#E9DAC0] text-[#2E2A1E] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-2 w-full max-w-[520px] mx-auto px-2.5 py-1.5 rounded-xl bg-[#FBF5E8] border border-[#D4C09B] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="exit-hub-btn-mobile"
              onClick={onExitToHub}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#EFE2C6] border border-[#D4C09B] text-[#5B7A37] cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <div className="font-display text-base font-extrabold tabular-nums">
              {hud.score} · ×{Math.max(1, hud.combo)}
            </div>
          </div>
          <div className="flex items-center gap-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hud.lives ? 'text-[#D8563E] fill-[#D8563E]' : 'text-[#D6C5A7]'}`} />
            ))}
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="w-9 h-9 ml-1 inline-flex items-center justify-center rounded-lg bg-[#EFE2C6] border border-[#D4C09B] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#FBF5E8] hover:bg-[#F2E6CE] border border-[#D4C09B] text-[#5B7A37] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight whitespace-nowrap">
              Cầu Tre Nhịp Dẻo
            </h1>
            <p className="text-xs text-[#6B6148]">Đàn hồi lò xo tre & hất ngọc vào giỏ</p>
          </div>

          <div className="rounded-2xl bg-[#FBF5E8] border border-[#D4C09B] p-4">
            <div className="text-xs font-semibold text-[#6E6348]">Điểm số</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#E6D6B7] flex justify-between text-xs">
              <span className="text-[#6E6348]">Số tim</span>
              <span className="inline-flex gap-1">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Heart key={i} className={`w-4 h-4 ${i < hud.lives ? 'text-[#D8563E] fill-[#D8563E]' : 'text-[#D6C5A7]'}`} />
                ))}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#6E6348]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#B07117] tabular-nums">
                <Trophy className="w-3.5 h-3.5" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            tabIndex={-1}
            disabled={!hud.snapReady}
            onClick={(e) => {
              e.currentTarget.blur();
              handleSnap();
            }}
            className="w-full rounded-2xl bg-[#FBF5E8] hover:bg-[#F2E6CE] disabled:opacity-45 border border-[#D4C09B] px-4 py-3 text-left cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#4C7329]">
                <Sparkles className="w-4 h-4" />
                <span>Nhịp Bật Căng [Space]</span>
              </span>
              <span className="text-xs font-extrabold">{hud.snapReady ? 'Sẵn sàng' : 'Nạp...'}</span>
            </div>
            <div className="mt-1 text-[11px] text-[#6E6348]">Bật căng thanh tre đúng lúc ngọc rơi để đẩy cao</div>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={onToggleMute}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FBF5E8] hover:bg-[#F2E6CE] border border-[#D4C09B] text-xs font-semibold cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#238764]" />}
              <span>{muted ? 'Im lặng' : 'Âm thanh'}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FBF5E8] hover:bg-[#F2E6CE] border border-[#D4C09B] text-xs font-semibold cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={restart}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#FBF5E8] hover:bg-[#F2E6CE] border border-[#D4C09B] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER GROVE CANVAS */}
        <div className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center">
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#BDA77E]"
            style={{
              aspectRatio: `${GROVE_WIDTH} / ${GROVE_HEIGHT}`,
              width: 'min(100%, 94vw, calc((100dvh - 140px) * 520 / 460), 610px)',
              maxWidth: '100%',
              maxHeight: 'min(100%, 560px)',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="bridge-canvas"
              data-score={hud.score}
              data-combo={hud.combo}
              data-lives={hud.lives}
              aria-label="Cầu Tre Nhịp Dẻo"
              onPointerMove={(e) => {
                if (phaseRef.current !== 'playing') return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const x = ((e.clientX - rect.left) / rect.width) * GROVE_WIDTH;
                setBridgeTargetX(worldRef.current, x);
              }}
              onPointerDown={(e) => {
                if (phaseRef.current !== 'playing') return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const x = ((e.clientX - rect.left) / rect.width) * GROVE_WIDTH;
                setBridgeTargetX(worldRef.current, x);
                handleSnap();
              }}
              className="w-full h-full block touch-none cursor-ew-resize"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#FBF5E8] border border-[#D4C09B] p-4">
            <div className="text-xs font-semibold text-[#6E6348]">Chuỗi giỏ liên tiếp</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#4C7329]">
              ×{Math.max(1, hud.combo)}
            </div>
            <div className="mt-1.5 text-xs text-[#B07117] font-semibold">
              Giỏ phát sáng vàng cho ×1.5 điểm
            </div>
          </div>

          <div className="rounded-2xl bg-[#FBF5E8] border border-[#D4C09B] p-4 text-xs text-[#645A43] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#2E2A1E]">Mẹo điều hướng</h2>
            <p><strong className="text-[#2E2A1E]">Di chuột / A-D:</strong> Dịch chuyển cầu tre hứng ngọc bích đang rơi.</p>
            <p><strong className="text-[#4C7329]">Mép trái / phải cầu:</strong> Hất ngọc bay chéo về phía giỏ tương ứng.</p>
            <p><strong className="text-[#B07117]">Click / Space:</strong> Bật nhịp tre để đẩy ngọc bay cao vút vào giỏ.</p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Rơi hết ngọc!'}
          subtitle={phase === 'paused' ? 'Cầu Tre Nhịp Dẻo · Nhấn Esc hoặc P để tiếp tục' : `Chuỗi ghi điểm cao nhất: ×${Math.max(1, record.bestCombo)}`}
          isNewBest={hud.score > 0 && hud.score >= record.bestScore}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Combo cao', value: `×${Math.max(1, hud.combo)}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="light"
          accentClass="bg-[#5B7A37] hover:bg-[#4B662B] text-white"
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
