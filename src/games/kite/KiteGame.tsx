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

const GAMEOVER_KEY_GUARD_MS = 350;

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
  const runStartBestRef = useRef<number>(record.bestScore);
  const gameOverAtRef = useRef<number>(0);
  const keyLiftRef = useRef(false);
  const liftPointerIdRef = useRef<number | null>(null);
  const lastHudSyncRef = useRef<number>(0);
  const lastSavedMilestoneRef = useRef<number>(0);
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

  const persistBest = useCallback((w: KiteWorld) => {
    const dist = Math.floor(w.distance);
    if (w.score > recordRef.current.bestScore || dist > recordRef.current.bestDistance) {
      const up = saveKiteRecord({ bestScore: w.score, bestDistance: dist });
      recordRef.current = up;
      setRecord(up);
    }
  }, []);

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

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    keyLiftRef.current = false;
    liftPointerIdRef.current = null;
    persistBest(worldRef.current);
    syncHud(worldRef.current);
    phaseRef.current = 'paused';
    document.body.dataset.state = 'paused';
    setPhase('paused');
  }, [persistBest, syncHud]);

  const handleResume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    keyLiftRef.current = false;
    liftPointerIdRef.current = null;
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    persistBest(worldRef.current);
    keyLiftRef.current = false;
    liftPointerIdRef.current = null;
    const fresh = createKiteWorld();
    worldRef.current = fresh;
    runStartBestRef.current = recordRef.current.bestScore;
    gameOverAtRef.current = 0;
    lastSavedMilestoneRef.current = 0;
    lastHudSyncRef.current = 0;
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
  }, [persistBest, syncHud]);

  const handleExit = useCallback(() => {
    persistBest(worldRef.current);
    onExitToHub();
  }, [onExitToHub, persistBest]);

  const handleGust = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (triggerUpdraftGust(worldRef.current)) {
      kiteSoundEngine.playGust();
      syncHud(worldRef.current);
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
        handleGust();
        return;
      }
      if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') {
        if (c === 'Space' && onButton) return;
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
      liftPointerIdRef.current = null;
    };
    const releasePointer = (e: PointerEvent) => {
      if (liftPointerIdRef.current === e.pointerId) {
        liftPointerIdRef.current = null;
      }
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
  }, [handleGust, handlePause, handleResume, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(SKY_WIDTH * dpr));
    const pixelH = Math.max(1, Math.round(SKY_HEIGHT * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(pixelW / SKY_WIDTH, 0, 0, pixelH / SKY_HEIGHT, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        const ev = stepKiteWorld(w, dt, keyLiftRef.current || liftPointerIdRef.current !== null);
        rendererRef.current.update(dt);

        if (ev.bellCollected) {
          kiteSoundEngine.playBell(w.combo);
          persistBest(w);
        }
        if (ev.cloudHit) kiteSoundEngine.playCloudHit();

        const milestone = Math.floor(w.distance / 50);
        if (milestone > lastSavedMilestoneRef.current) {
          lastSavedMilestoneRef.current = milestone;
          persistBest(w);
        }

        if (ev.gameOver) {
          persistBest(w);
          gameOverAtRef.current = performance.now();
          keyLiftRef.current = false;
          liftPointerIdRef.current = null;
          phaseRef.current = 'gameover';
          document.body.dataset.state = 'gameover';
          setPhase('gameover');
        }

        const discreteChanged = ev.bellCollected || ev.cloudHit || ev.gameOver;
        if (discreteChanged || now - lastHudSyncRef.current >= 100) {
          lastHudSyncRef.current = now;
          syncHud(w);
        }
        rendererRef.current.render(ctx, w);
      } else if (frozenRef.current !== phaseRef.current) {
        frozenRef.current = phaseRef.current;
        rendererRef.current.render(ctx, w);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      persistBest(worldRef.current);
    };
  }, [persistBest, syncHud]);

  const displayedBest = Math.max(record.bestScore, hud.score);

  return (
    <main className="h-dvh w-full overflow-hidden bg-[#D5EAF7] text-[#1C3242] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[560px] mx-auto px-2 py-1.5 rounded-xl bg-[#F2F9FD] border border-[#B0D2E6] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleExit();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#E1F0F9] border border-[#B0D2E6] text-[#B83D2B] cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="font-display text-sm sm:text-base font-extrabold tabular-nums truncate">
              {hud.score.toLocaleString('vi-VN')} · {hud.distance}m
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <div
              role="img"
              aria-label={`Độ bền diều còn ${hud.lives} trên 3`}
              className="flex items-center gap-0.5 mr-0.5"
            >
              {Array.from({ length: 3 }).map((_, i) => (
                <Heart
                  key={i}
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${
                    i < hud.lives ? 'text-[#B83D2B] fill-[#B83D2B]' : 'text-[#A7C4D6]'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              disabled={hud.gustCharges <= 0}
              aria-label={`Kích hoạt Gió Nâng (còn ${hud.gustCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleGust();
              }}
              className="h-9 px-2 inline-flex items-center gap-1 rounded-lg bg-[#E1F0F9] border border-[#B0D2E6] text-[#155A82] text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <Wind className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hud.gustCharges}</span>
            </button>
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#E1F0F9] border border-[#B0D2E6] cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#E1F0F9] border border-[#B0D2E6] cursor-pointer"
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
                handleExit();
              }}
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B0D2E6] text-[#B83D2B] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              Cánh Diều Lướt Gió
            </h1>
            <p className="text-xs text-[#355568]">Khí động lực & cột khí nóng trên đồng lúa</p>
          </div>

          <div className="rounded-2xl bg-[#F2F9FD] border border-[#B2D3E6] p-4">
            <div className="text-xs font-semibold text-[#355568]">Điểm bay</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#D3E7F3] flex justify-between text-xs">
              <span className="text-[#355568]">Độ bền diều</span>
              <span
                role="img"
                aria-label={`Độ bền diều còn ${hud.lives} trên 3`}
                className="inline-flex gap-1"
              >
                {Array.from({ length: 3 }).map((_, i) => (
                  <Heart
                    key={i}
                    aria-hidden="true"
                    className={`w-4 h-4 ${
                      i < hud.lives ? 'text-[#B83D2B] fill-[#B83D2B]' : 'text-[#A7C4D6]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#355568]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#8F4E0B] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={hud.gustCharges <= 0}
            aria-label={`Kích hoạt Gió Nâng (còn ${hud.gustCharges}, phím C)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleGust();
            }}
            className="w-full rounded-2xl bg-[#F2F9FD] hover:bg-[#E4F2FA] disabled:opacity-45 border border-[#B2D3E6] px-4 py-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#155A82]">
                <Wind className="w-4 h-4" aria-hidden="true" />
                <span>Gió Nâng [C]</span>
              </span>
              <span className="text-xs font-extrabold tabular-nums">{hud.gustCharges}</span>
            </div>
            <div className="mt-1 text-[11px] text-[#355568]">
              Đẩy diều vọt cao tức thì · +1 mỗi 6 chuông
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B2D3E6] text-xs font-semibold cursor-pointer transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#1B6D4E]" aria-hidden="true" />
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B2D3E6] text-xs font-semibold cursor-pointer transition-colors"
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#F2F9FD] hover:bg-[#E4F2FA] border border-[#B2D3E6] text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER SKY CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#8EB8D1]"
            style={{
              aspectRatio: `${SKY_WIDTH} / ${SKY_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${SKY_WIDTH} / ${SKY_HEIGHT}), 660px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="kite-canvas"
              data-score={hud.score}
              data-distance={hud.distance}
              data-lives={hud.lives}
              aria-label="Cánh Diều Lướt Gió"
              onPointerDown={(e) => {
                if (phaseRef.current !== 'playing') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                liftPointerIdRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore synthetic pointer capture error
                }
              }}
              onPointerUp={(e) => {
                if (liftPointerIdRef.current === e.pointerId) {
                  liftPointerIdRef.current = null;
                }
              }}
              onPointerCancel={(e) => {
                if (liftPointerIdRef.current === e.pointerId) {
                  liftPointerIdRef.current = null;
                }
              }}
              className="w-full h-full block game-touch-surface cursor-pointer"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#F2F9FD] border border-[#B2D3E6] p-4">
            <div className="text-xs font-semibold text-[#355568]">Quãng đường bay</div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5">
              {hud.distance} m
            </div>
            <div className="mt-1.5 text-xs text-[#8F4E0B] font-bold">
              Chuỗi chuông gió: ×{Math.max(1, hud.combo)}
            </div>
          </div>

          <div className="rounded-2xl bg-[#F2F9FD] border border-[#B2D3E6] p-4 text-xs text-[#314E61] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#1C3242]">Điều khiển</h2>
            <p>
              <strong className="text-[#1C3242]">Giữ chuột / Space:</strong> Kéo dây để cánh diều
              bay vút lên cao.
            </p>
            <p>
              <strong className="text-[#8F4E0B]">Chuông Gió Vàng:</strong> Gom liên tiếp để nhân
              điểm & nạp Gió Nâng.
            </p>
            <p>
              <strong className="text-[#155A82]">Luồng Khí Nóng:</strong> Bay qua cột gió trắng để
              tự nâng miễn phí.
            </p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Diều đã hạ cánh!'}
          subtitle={
            phase === 'paused'
              ? 'Cánh Diều Lướt Gió · Nhấn Esc hoặc P để tiếp tục'
              : `Bạn đã lướt gió đi xa ${hud.distance} mét`
          }
          rulesHint="Giữ chạm màn hình hoặc Space/↑ để nâng diều; né mây giông, gom chuông gió vàng và nhấn [C] kích hoạt Gió Nâng."
          isNewBest={hud.score > 0 && hud.score > runStartBestRef.current}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Xa nhất', value: `${hud.distance}m`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="light"
          accentClass="bg-[#B83D2B] hover:bg-[#9E3222] text-white"
          onResume={handleResume}
          onRestart={restart}
          onReturnHub={handleExit}
        />
      )}
    </main>
  );
}
