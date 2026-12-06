import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, LayoutGrid, Pause, RotateCcw, Trophy, Volume2, VolumeX, Wind } from 'lucide-react';
import { SimpleStatusModal } from '../../components/SimpleStatusModal';
import { kiteSoundEngine } from './audio';
import {
  createKiteWorld,
  type KiteWorld,
  SKY_HEIGHT,
  SKY_WIDTH,
  stepKiteWorld,
  triggerUpdraftGust,
} from './physics';
import { KiteRenderer } from './renderer';
import { type KiteRecord, loadKiteRecord, saveKiteRecord } from './storage';

interface KiteGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function KiteGame({ muted, onToggleMute, onExitToHub }: KiteGameProps) {
  const [phase, setPhase] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [record, setRecord] = useState<KiteRecord>(() => loadKiteRecord());

  const worldRef = useRef<KiteWorld>(createKiteWorld());
  const rendererRef = useRef<KiteRenderer>(new KiteRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const recordRef = useRef(record);
  const keyLiftRef = useRef(false);
  const pointerLiftRef = useRef(false);
  const frozenRef = useRef<string | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    distance: 0,
    lives: 3,
    combo: 0,
    gustCharges: 2,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'kite';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const syncHud = useCallback((w: KiteWorld) => {
    const dist = Math.floor(w.distance);
    setHud((prev) =>
      prev.score === w.score &&
      prev.distance === dist &&
      prev.lives === w.lives &&
      prev.combo === w.combo &&
      prev.gustCharges === w.gustCharges
        ? prev
        : { score: w.score, distance: dist, lives: w.lives, combo: w.combo, gustCharges: w.gustCharges },
    );
  }, []);

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    keyLiftRef.current = false;
    pointerLiftRef.current = false;
    const fresh = createKiteWorld();
    worldRef.current = fresh;
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
  }, [syncHud]);

  const handleGust = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (triggerUpdraftGust(worldRef.current)) {
      kiteSoundEngine.playGust();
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
        keyLiftRef.current = false;
        pointerLiftRef.current = false;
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
        handleGust();
        return;
      }
      if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') {
        e.preventDefault();
        keyLiftRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        keyLiftRef.current = false;
      }
    };
    const releaseAll = () => {
      keyLiftRef.current = false;
      pointerLiftRef.current = false;
    };
    const releasePointer = () => {
      pointerLiftRef.current = false;
    };
    const onVisibility = () => {
      if (document.hidden) releaseAll();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleGust, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = SKY_WIDTH * dpr;
    canvas.height = SKY_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        const ev = stepKiteWorld(w, dt, keyLiftRef.current || pointerLiftRef.current);
        rendererRef.current.update(dt);

        if (ev.bellCollected) kiteSoundEngine.playBell(w.combo);
        if (ev.cloudHit) kiteSoundEngine.playCloudHit();

        if (w.score > recordRef.current.bestScore || Math.floor(w.distance) > recordRef.current.bestDistance) {
          const up = saveKiteRecord({ bestScore: w.score, bestDistance: Math.floor(w.distance) });
          recordRef.current = up;
          setRecord(up);
        }

        if (ev.gameOver) {
          keyLiftRef.current = false;
          pointerLiftRef.current = false;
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
    <main className="h-dvh w-screen overflow-hidden bg-[#D5EAF7] text-[#1C3242] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-2 w-full max-w-[560px] mx-auto px-2.5 py-1.5 rounded-xl bg-[#F2F9FD] border border-[#B0D2E6] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="exit-hub-btn-mobile"
              onClick={onExitToHub}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#E1F0F9] border border-[#B0D2E6] text-[#E05A47] cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <div className="font-display text-base font-extrabold tabular-nums">
              {hud.score} · {hud.distance}m
            </div>
          </div>
          <div className="flex items-center gap-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hud.lives ? 'text-[#E05A47] fill-[#E05A47]' : 'text-[#BDD4E2]'}`} />
            ))}
            <button
              type="button"
              tabIndex={-1}
              disabled={hud.gustCharges <= 0}
              onClick={handleGust}
              className="h-9 px-2 ml-1 inline-flex items-center gap-1 rounded-lg bg-[#E1F0F9] border border-[#B0D2E6] text-[#1D6B99] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <Wind className="w-3.5 h-3.5" />
              <span>{hud.gustCharges}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#E1F0F9] border border-[#B0D2E6] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B0D2E6] text-[#D44D3A] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight whitespace-nowrap">
              Cánh Diều Lướt Gió
            </h1>
            <p className="text-xs text-[#4C6D82]">Khí động lực & cột khí nóng trên đồng lúa</p>
          </div>

          <div className="rounded-2xl bg-[#F2F9FD] border border-[#B2D3E6] p-4">
            <div className="text-xs font-semibold text-[#507287]">Điểm bay</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#D3E7F3] flex justify-between text-xs">
              <span className="text-[#4F7085]">Độ bền diều</span>
              <span className="inline-flex gap-1">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Heart key={i} className={`w-4 h-4 ${i < hud.lives ? 'text-[#E05A47] fill-[#E05A47]' : 'text-[#C2D9E6]'}`} />
                ))}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#4F7085]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#B86A14] tabular-nums">
                <Trophy className="w-3.5 h-3.5" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            tabIndex={-1}
            disabled={hud.gustCharges <= 0}
            onClick={(e) => {
              e.currentTarget.blur();
              handleGust();
            }}
            className="w-full rounded-2xl bg-[#F2F9FD] hover:bg-[#E4F2FA] disabled:opacity-45 border border-[#B2D3E6] px-4 py-3 text-left cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1A638E]">
                <Wind className="w-4 h-4" />
                <span>Gió Nâng [C]</span>
              </span>
              <span className="text-xs font-extrabold tabular-nums">{hud.gustCharges}</span>
            </div>
            <div className="mt-1 text-[11px] text-[#507287]">Đẩy diều vọt cao tức thì · +1 mỗi 6 chuông</div>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={onToggleMute}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B2D3E6] text-xs font-semibold cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#238764]" />}
              <span>{muted ? 'Im lặng' : 'Âm thanh'}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B2D3E6] text-xs font-semibold cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={restart}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B2D3E6] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER SKY CANVAS */}
        <div className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center">
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#8EB8D1]"
            style={{
              aspectRatio: `${SKY_WIDTH} / ${SKY_HEIGHT}`,
              width: 'min(100%, 95vw, calc((100dvh - 140px) * 560 / 440), 660px)',
              maxWidth: '100%',
              maxHeight: 'min(100%, 560px)',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="kite-canvas"
              data-score={hud.score}
              data-distance={hud.distance}
              data-lives={hud.lives}
              aria-label="Cánh Diều Lướt Gió"
              onPointerDown={() => {
                if (phaseRef.current === 'playing') pointerLiftRef.current = true;
              }}
              onPointerUp={() => {
                pointerLiftRef.current = false;
              }}
              onPointerLeave={() => {
                pointerLiftRef.current = false;
              }}
              onPointerCancel={() => {
                pointerLiftRef.current = false;
              }}
              className="w-full h-full block touch-none cursor-pointer"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#F2F9FD] border border-[#B2D3E6] p-4">
            <div className="text-xs font-semibold text-[#507287]">Quãng đường bay</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5">
              {hud.distance} m
            </div>
            <div className="mt-1.5 text-xs text-[#B86A14] font-bold">
              Chuỗi chuông gió: ×{Math.max(1, hud.combo)}
            </div>
          </div>

          <div className="rounded-2xl bg-[#F2F9FD] border border-[#B2D3E6] p-4 text-xs text-[#45667A] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#1C3242]">Điều khiển</h2>
            <p><strong className="text-[#1C3242]">Giữ chuột / Space:</strong> Kéo dây để cánh diều bay vút lên cao.</p>
            <p><strong className="text-[#B86A14]">Chuông Gió Vàng:</strong> Gom liên tiếp để nhân điểm & nạp Gió Nâng.</p>
            <p><strong className="text-[#1A638E]">Luồng Khí Nóng:</strong> Bay qua cột gió trắng để tự nâng miễn phí.</p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Diều đã hạ cánh!'}
          subtitle={phase === 'paused' ? 'Cánh Diều Lướt Gió · Nhấn Esc hoặc P để tiếp tục' : `Bạn đã lướt gió đi xa ${hud.distance} mét`}
          isNewBest={hud.score > 0 && hud.score >= record.bestScore}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Xa nhất', value: `${hud.distance}m`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="light"
          accentClass="bg-[#E05A47] hover:bg-[#C94937] text-white"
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
