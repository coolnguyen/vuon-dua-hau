import { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, LayoutGrid, Pause, RotateCcw, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { SimpleStatusModal } from '../../components/SimpleStatusModal';
import { fireworksSoundEngine } from './audio';
import {
  createFireworksWorld,
  type FireworksWorld,
  launchMortarShell,
  NIGHT_HEIGHT,
  NIGHT_WIDTH,
  stepFireworksWorld,
  toggleGrandShell,
} from './physics';
import { FireworksRenderer } from './renderer';
import { type FireworksRecord, loadFireworksRecord, saveFireworksRecord } from './storage';

const GAMEOVER_KEY_GUARD_MS = 350;

interface FireworksGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function FireworksGame({ muted, onToggleMute, onExitToHub }: FireworksGameProps) {
  const [phase, setPhase] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [record, setRecord] = useState<FireworksRecord>(() => loadFireworksRecord());

  const worldRef = useRef<FireworksWorld>(createFireworksWorld(1));
  const rendererRef = useRef<FireworksRenderer>(new FireworksRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const recordRef = useRef(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const gameOverAtRef = useRef<number>(0);
  const aimRef = useRef({ x: NIGHT_WIDTH / 2, y: 176 });
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const frozenRef = useRef<string | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    wave: 1,
    shellsLeft: 3,
    ignited: 0,
    quota: 7,
    grandCharges: 1,
    grandSelected: false,
    maxChain: 0,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'fireworks';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const syncHud = useCallback((w: FireworksWorld) => {
    setHud((prev) =>
      prev.score === w.score &&
      prev.wave === w.wave &&
      prev.shellsLeft === w.shellsLeft &&
      prev.ignited === w.ignitedInWave &&
      prev.quota === w.quota &&
      prev.grandCharges === w.grandCharges &&
      prev.grandSelected === w.grandSelected &&
      prev.maxChain === w.maxChain
        ? prev
        : {
            score: w.score,
            wave: w.wave,
            shellsLeft: w.shellsLeft,
            ignited: w.ignitedInWave,
            quota: w.quota,
            grandCharges: w.grandCharges,
            grandSelected: w.grandSelected,
            maxChain: w.maxChain,
          },
    );
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    keysRef.current = { left: false, right: false, up: false, down: false };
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
    const fresh = createFireworksWorld(1);
    worldRef.current = fresh;
    keysRef.current = { left: false, right: false, up: false, down: false };
    aimRef.current = { x: NIGHT_WIDTH / 2, y: 176 };
    runStartBestRef.current = recordRef.current.bestScore;
    gameOverAtRef.current = 0;
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
  }, [syncHud]);

  const handleToggleGrand = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    if (toggleGrandShell(worldRef.current)) {
      syncHud(worldRef.current);
    }
  }, [syncHud]);

  const fireAt = useCallback(
    (x: number, y: number) => {
      if (phaseRef.current !== 'playing') return;
      if (launchMortarShell(worldRef.current, x, y)) {
        fireworksSoundEngine.playLaunch();
        syncHud(worldRef.current);
      }
    },
    [syncHud],
  );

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
        handleToggleGrand();
        return;
      }
      if (c === 'ArrowLeft' || c === 'KeyA') {
        e.preventDefault();
        keysRef.current.left = true;
      }
      if (c === 'ArrowRight' || c === 'KeyD') {
        e.preventDefault();
        keysRef.current.right = true;
      }
      if (c === 'ArrowUp' || c === 'KeyW') {
        e.preventDefault();
        keysRef.current.up = true;
      }
      if (c === 'ArrowDown' || c === 'KeyS') {
        e.preventDefault();
        keysRef.current.down = true;
      }
      if ((c === 'Space' || c === 'Enter') && !e.repeat) {
        if (onButton) return;
        e.preventDefault();
        fireAt(aimRef.current.x, aimRef.current.y);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') keysRef.current.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keysRef.current.down = false;
    };
    const onBlur = () => {
      keysRef.current = { left: false, right: false, up: false, down: false };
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
  }, [fireAt, handlePause, handleResume, handleToggleGrand, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(NIGHT_WIDTH * dpr));
    const pixelH = Math.max(1, Math.round(NIGHT_HEIGHT * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(pixelW / NIGHT_WIDTH, 0, 0, pixelH / NIGHT_HEIGHT, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        const dx = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        const dy = (keysRef.current.down ? 1 : 0) - (keysRef.current.up ? 1 : 0);
        const len = Math.hypot(dx, dy);
        if (len > 0) {
          const nx = len > 1 ? dx / len : dx;
          const ny = len > 1 ? dy / len : dy;
          aimRef.current.x = Math.max(36, Math.min(NIGHT_WIDTH - 36, aimRef.current.x + nx * 320 * dt));
          aimRef.current.y = Math.max(46, Math.min(335, aimRef.current.y + ny * 320 * dt));
        }

        const ev = stepFireworksWorld(w, dt);
        rendererRef.current.update(dt);

        if (ev.bursts > 0) fireworksSoundEngine.playBurst(Math.max(1, w.currentChain));
        if (ev.waveCleared) fireworksSoundEngine.playWaveClear();

        if (
          w.score > recordRef.current.bestScore ||
          w.maxChain > recordRef.current.bestChain ||
          w.wave > recordRef.current.bestWave
        ) {
          const up = saveFireworksRecord({
            bestScore: w.score,
            bestChain: w.maxChain,
            bestWave: w.wave,
          });
          recordRef.current = up;
          setRecord(up);
        }

        if (ev.gameOver) {
          gameOverAtRef.current = performance.now();
          keysRef.current = { left: false, right: false, up: false, down: false };
          phaseRef.current = 'gameover';
          document.body.dataset.state = 'gameover';
          setPhase('gameover');
        }

        syncHud(w);
        rendererRef.current.render(ctx, w, aimRef.current);
      } else if (frozenRef.current !== phaseRef.current) {
        frozenRef.current = phaseRef.current;
        rendererRef.current.render(ctx, w, aimRef.current);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [syncHud]);

  const displayedBest = Math.max(record.bestScore, hud.score);

  return (
    <main className="h-dvh w-full overflow-hidden bg-[#090E21] text-[#F5F2FF] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[560px] mx-auto px-2 py-1.5 rounded-xl bg-[#151E3F] border border-[#2D3C75] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onExitToHub();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#202D5C] border border-[#354685] text-[#FFD166] cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="font-display text-sm sm:text-base font-extrabold tabular-nums truncate">
              {hud.score.toLocaleString('vi-VN')} · {hud.ignited}/{hud.quota}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-xs font-bold text-[#FFD166] tabular-nums mr-0.5">
              Pháo {hud.shellsLeft}
            </span>
            <button
              type="button"
              disabled={hud.grandCharges <= 0 && !hud.grandSelected}
              aria-pressed={hud.grandSelected}
              aria-label={`Chọn Pháo Đại Bông (còn ${hud.grandCharges})`}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                handleToggleGrand();
              }}
              className={`h-9 px-2 inline-flex items-center gap-1 rounded-lg border text-xs font-bold disabled:opacity-40 cursor-pointer ${
                hud.grandSelected
                  ? 'bg-[#FFD166] text-[#0E1329] border-[#FFD166]'
                  : 'bg-[#202D5C] border-[#354685]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hud.grandCharges}</span>
            </button>
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#202D5C] border border-[#354685] cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#202D5C] border border-[#354685] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#151E3F] hover:bg-[#1E2A57] border border-[#2D3C75] text-[#FFD166] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Pháo Hoa Đêm Rằm</h1>
            <p className="text-xs text-[#AEBBE3]">Bắn pháo cối kích nổ phản ứng dây chuyền</p>
          </div>

          <div className="rounded-2xl bg-[#151E3F] border border-[#2D3C75] p-4">
            <div className="text-xs font-semibold text-[#AEBBE3]">Điểm lễ hội</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5 text-[#FFFDF5]">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#263466] flex justify-between text-xs">
              <span className="text-[#AEBBE3]">Quả pháo còn lại</span>
              <span className="font-bold text-[#FFD166] tabular-nums">{hud.shellsLeft} quả</span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#AEBBE3]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#FF9F43] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={hud.grandCharges <= 0 && !hud.grandSelected}
            aria-pressed={hud.grandSelected}
            aria-label={`Chọn Pháo Đại Bông (còn ${hud.grandCharges}, phím C)`}
            onClick={(e) => {
              if (e.detail > 0) e.currentTarget.blur();
              handleToggleGrand();
            }}
            className={`w-full rounded-2xl border px-4 py-3 text-left cursor-pointer disabled:opacity-45 transition-colors ${
              hud.grandSelected
                ? 'bg-[#FFD166] border-[#FFE399] text-[#0D1226]'
                : 'bg-[#151E3F] hover:bg-[#1E2A57] border-[#2D3C75] text-[#F5F2FF]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Flame className="w-4 h-4" aria-hidden="true" />
                <span>Pháo Đại Bông [C]</span>
              </span>
              <span className="text-xs font-extrabold tabular-nums">{hud.grandCharges}</span>
            </div>
            <div
              className={`mt-1 text-[11px] ${hud.grandSelected ? 'text-[#2B2006]' : 'text-[#AEBBE3]'}`}
            >
              {hud.grandSelected
                ? 'Đã nạp! Bán kính sóng nổ cực đại'
                : 'Tăng 1.45× bán kính sóng kích nổ dây chuyền'}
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#151E3F] hover:bg-[#1E2A57] border border-[#2D3C75] text-xs font-semibold cursor-pointer transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#4ECDC4]" aria-hidden="true" />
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#151E3F] hover:bg-[#1E2A57] border border-[#2D3C75] text-xs font-semibold cursor-pointer transition-colors"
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#151E3F] hover:bg-[#1E2A57] border border-[#2D3C75] text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER NIGHT SKY CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#344687]"
            style={{
              aspectRatio: `${NIGHT_WIDTH} / ${NIGHT_HEIGHT}`,
              width: `min(100cqw, calc(100cqh * ${NIGHT_WIDTH} / ${NIGHT_HEIGHT}), 660px)`,
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="fireworks-canvas"
              data-score={hud.score}
              data-wave={hud.wave}
              data-shells={hud.shellsLeft}
              aria-label="Pháo Hoa Đêm Rằm"
              onPointerMove={(e) => {
                if (phaseRef.current !== 'playing') return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                aimRef.current = {
                  x: ((e.clientX - rect.left) / rect.width) * NIGHT_WIDTH,
                  y: ((e.clientY - rect.top) / rect.height) * NIGHT_HEIGHT,
                };
              }}
              onPointerDown={(e) => {
                if (phaseRef.current !== 'playing') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                const x = ((e.clientX - rect.left) / rect.width) * NIGHT_WIDTH;
                const y = ((e.clientY - rect.top) / rect.height) * NIGHT_HEIGHT;
                aimRef.current = { x, y };
                fireAt(x, y);
              }}
              className="w-full h-full block game-touch-surface cursor-crosshair"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#151E3F] border border-[#2D3C75] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#AEBBE3]">
              <span>Đợt lễ hội</span>
              <Sparkles className="w-4 h-4 text-[#FFD166]" aria-hidden="true" />
            </div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#FFFDF5]">
              Đợt {hud.wave}
            </div>
            <div className="mt-1.5 text-xs font-bold text-[#4ECDC4] tabular-nums">
              Đã nở: {hud.ignited} / {hud.quota} hoa pháo
            </div>
            <div className="mt-1 text-[11px] text-[#AEBBE3] tabular-nums">
              Chuỗi nổ dài nhất: ×{Math.max(1, hud.maxChain)}
            </div>
          </div>

          <div className="rounded-2xl bg-[#151E3F] border border-[#2D3C75] p-4 text-xs text-[#AEBBE3] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#FFFDF5]">Cách bắn pháo</h2>
            <p>
              <strong className="text-[#FFFDF5]">Nhấp bầu trời / Space:</strong> Bắn quả pháo cối nổ
              ngay vị trí hồng tâm.
            </p>
            <p>
              <strong className="text-[#FFD166]">Phản ứng dây chuyền:</strong> Sóng nổ chạm hạt sáng
              sẽ kích nổ tiếp nối nhân điểm cực lớn.
            </p>
            <p>
              <strong className="text-[#4ECDC4]">Đạt chỉ tiêu đợt:</strong> Đủ số hoa pháo sẽ mở
              sang Đợt đêm hội kế tiếp.
            </p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Hạ màn đêm hội!'}
          subtitle={
            phase === 'paused'
              ? 'Pháo Hoa Đêm Rằm · Nhấn Esc hoặc P để tiếp tục'
              : `Bạn đã thắp sáng bầu trời tới Đợt ${hud.wave}`
          }
          rulesHint="Chạm bầu trời hoặc di chuyển hồng tâm bằng WASD/mũi tên rồi nhấn Space để bắn pháo kích nổ dây chuyền; nhấn [C] nạp Pháo Đại Bông."
          isNewBest={hud.score > 0 && hud.score > runStartBestRef.current}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Chuỗi dài nhất', value: `×${Math.max(1, hud.maxChain)}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="dark"
          accentClass="bg-[#FFD166] hover:bg-[#F2C04E] text-[#0D1226]"
          onResume={handleResume}
          onRestart={restart}
          onReturnHub={onExitToHub}
        />
      )}
    </main>
  );
}
