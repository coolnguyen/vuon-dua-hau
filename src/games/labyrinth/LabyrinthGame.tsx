import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Compass, Heart, LayoutGrid, Pause, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { SimpleStatusModal } from '../../components/SimpleStatusModal';
import { labyrinthSoundEngine } from './audio';
import {
  BOARD_SIZE,
  createLabyrinthWorld,
  type LabyrinthWorld,
  stepLabyrinthWorld,
} from './physics';
import { LabyrinthRenderer } from './renderer';
import { type LabyrinthRecord, loadLabyrinthRecord, saveLabyrinthRecord } from './storage';

const GAMEOVER_KEY_GUARD_MS = 350;
const STAGE_TIME_LIMIT = 28;

interface LabyrinthGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
}

export function LabyrinthGame({ muted, onToggleMute, onExitToHub }: LabyrinthGameProps) {
  const [phase, setPhase] = useState<'playing' | 'paused' | 'gameover'>('playing');
  const [record, setRecord] = useState<LabyrinthRecord>(() => loadLabyrinthRecord());

  const worldRef = useRef<LabyrinthWorld>(createLabyrinthWorld(1));
  const rendererRef = useRef<LabyrinthRenderer>(new LabyrinthRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  const recordRef = useRef(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const gameOverAtRef = useRef<number>(0);
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const activePointerIdRef = useRef<number | null>(null);
  const pointerTiltRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });
  const frozenRef = useRef<string | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    stage: 1,
    lives: 3,
    gemsLeft: 3,
    timeLeft: STAGE_TIME_LIMIT,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'labyrinth';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const syncHud = useCallback((w: LabyrinthWorld) => {
    const gemsLeft = w.gems.filter((g) => !g.collected).length;
    const timeLeft = Math.max(0, Math.ceil(STAGE_TIME_LIMIT - w.stageElapsed));
    setHud((prev) =>
      prev.score === w.score &&
      prev.stage === w.stage &&
      prev.lives === w.lives &&
      prev.gemsLeft === gemsLeft &&
      prev.timeLeft === timeLeft
        ? prev
        : { score: w.score, stage: w.stage, lives: w.lives, gemsLeft, timeLeft },
    );
  }, []);

  const handlePause = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    keysRef.current = { left: false, right: false, up: false, down: false };
    pointerTiltRef.current.active = false;
    activePointerIdRef.current = null;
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
    const fresh = createLabyrinthWorld(1);
    worldRef.current = fresh;
    keysRef.current = { left: false, right: false, up: false, down: false };
    activePointerIdRef.current = null;
    pointerTiltRef.current = { active: false, x: 0, y: 0 };
    runStartBestRef.current = recordRef.current.bestScore;
    gameOverAtRef.current = 0;
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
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
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') keysRef.current.up = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') keysRef.current.down = false;
    };
    const onBlur = () => {
      keysRef.current = { left: false, right: false, up: false, down: false };
      pointerTiltRef.current.active = false;
      activePointerIdRef.current = null;
    };
    const endPointerTilt = (e: PointerEvent) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      pointerTiltRef.current.active = false;
      activePointerIdRef.current = null;
    };
    const onVisibility = () => {
      if (document.hidden) onBlur();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', endPointerTilt);
    window.addEventListener('pointercancel', endPointerTilt);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', endPointerTilt);
      window.removeEventListener('pointercancel', endPointerTilt);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handlePause, handleResume, onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(BOARD_SIZE * dpr));
    const pixelH = Math.max(1, Math.round(BOARD_SIZE * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(pixelW / BOARD_SIZE, 0, 0, pixelH / BOARD_SIZE, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        const kx = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        const ky = (keysRef.current.down ? 1 : 0) - (keysRef.current.up ? 1 : 0);
        const kLen = Math.hypot(kx, ky);
        const hasKey = kLen > 0;
        const tx = hasKey
          ? kLen > 1
            ? kx / kLen
            : kx
          : pointerTiltRef.current.active
            ? pointerTiltRef.current.x
            : 0;
        const ty = hasKey
          ? kLen > 1
            ? ky / kLen
            : ky
          : pointerTiltRef.current.active
            ? pointerTiltRef.current.y
            : 0;

        const ev = stepLabyrinthWorld(w, dt, tx, ty);
        rendererRef.current.update(dt);

        if (ev.wallHitSpeed > 45) labyrinthSoundEngine.playWallHit(ev.wallHitSpeed);
        if (ev.gemCollected) labyrinthSoundEngine.playGem();
        if (ev.pitFall) labyrinthSoundEngine.playPitFall();
        if (ev.stageCleared) labyrinthSoundEngine.playGoal();

        if (w.score > recordRef.current.bestScore || w.stage > recordRef.current.bestStage) {
          const up = saveLabyrinthRecord({ bestScore: w.score, bestStage: w.stage });
          recordRef.current = up;
          setRecord(up);
        }

        if (ev.gameOver) {
          gameOverAtRef.current = performance.now();
          pointerTiltRef.current.active = false;
          activePointerIdRef.current = null;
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

  const updatePointerTilt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    let nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2.2;
    let ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2.2;
    const len = Math.hypot(nx, ny);
    if (len > 1) {
      nx /= len;
      ny /= len;
    }
    pointerTiltRef.current = { active: true, x: nx, y: ny };
  };

  const displayedBest = Math.max(record.bestScore, hud.score);
  const lowTime = hud.timeLeft <= 7;

  return (
    <main className="h-dvh w-full overflow-hidden bg-[#2C1E15] text-[#F5E8D5] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6 safe-pt safe-pb safe-px">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-1.5 w-full max-w-[480px] mx-auto px-2 py-1.5 rounded-xl bg-[#3B281C] border border-[#61442F] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="exit-hub-btn-mobile"
              aria-label="Quay về Khu Vườn Vật Lý chọn trò khác"
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onExitToHub();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#4E3524] border border-[#6E4D36] text-[#F0BE59] cursor-pointer shrink-0"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="font-display text-sm sm:text-base font-extrabold tabular-nums truncate">
              {hud.score.toLocaleString('vi-VN')} · M{hud.stage}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-extrabold tabular-nums px-1.5 py-0.5 rounded-md ${
                lowTime ? 'bg-[#5A1F18] text-[#FFA69B]' : 'text-[#F0BE59]'
              }`}
              aria-label={`Còn ${hud.timeLeft} giây`}
            >
              <Clock className="w-3 h-3" aria-hidden="true" />
              <span>{hud.timeLeft}s</span>
            </span>
            <div
              role="img"
              aria-label={`Còn ${hud.lives} trên 3 bi dự phòng`}
              className="flex items-center gap-0.5"
            >
              {Array.from({ length: 3 }).map((_, i) => (
                <Heart
                  key={i}
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${
                    i < hud.lives ? 'text-[#EB6B56] fill-[#EB6B56]' : 'text-[#61442F]'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#4E3524] border border-[#6E4D36] cursor-pointer"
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
              className="w-9 h-9 touch-target inline-flex items-center justify-center rounded-lg bg-[#4E3524] border border-[#6E4D36] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-[#F0BE59] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              Mê Cung Nghiêng Bi
            </h1>
            <p className="text-xs text-[#D5C0A7]">Bàn gỗ óc chó nghiêng trọng lực & quán tính</p>
          </div>

          <div className="rounded-2xl bg-[#3B281C] border border-[#61442F] p-4">
            <div className="text-xs font-semibold text-[#D5C0A7]">Điểm số</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5 text-[#FFF7EA]">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#543A28] flex justify-between text-xs">
              <span className="text-[#D5C0A7]">Bi dự phòng</span>
              <span
                role="img"
                aria-label={`Còn ${hud.lives} trên 3 bi dự phòng`}
                className="inline-flex gap-1"
              >
                {Array.from({ length: 3 }).map((_, i) => (
                  <Heart
                    key={i}
                    aria-hidden="true"
                    className={`w-4 h-4 ${
                      i < hud.lives ? 'text-[#EB6B56] fill-[#EB6B56]' : 'text-[#61442F]'
                    }`}
                  />
                ))}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#D5C0A7]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#F0BE59] tabular-nums">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              aria-pressed={muted}
              onClick={(e) => {
                if (e.detail > 0) e.currentTarget.blur();
                onToggleMute();
              }}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-xs font-semibold cursor-pointer transition-colors"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#5FE0AF]" aria-hidden="true" />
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-xs font-semibold cursor-pointer transition-colors"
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
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-xs font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER BOARD CANVAS */}
        <div
          className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#7C573B]"
            style={{
              aspectRatio: '1 / 1',
              width: 'min(100cqw, 100cqh, 520px)',
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="labyrinth-canvas"
              data-score={hud.score}
              data-stage={hud.stage}
              data-lives={hud.lives}
              aria-label="Mê Cung Nghiêng Bi"
              onPointerDown={(e) => {
                if (phaseRef.current !== 'playing') return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                activePointerIdRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  /* ignore */
                }
                updatePointerTilt(e);
              }}
              onPointerMove={(e) => {
                if (
                  phaseRef.current !== 'playing' ||
                  !pointerTiltRef.current.active ||
                  activePointerIdRef.current !== e.pointerId
                ) {
                  return;
                }
                updatePointerTilt(e);
              }}
              onPointerUp={(e) => {
                if (activePointerIdRef.current !== e.pointerId) return;
                pointerTiltRef.current.active = false;
                activePointerIdRef.current = null;
              }}
              onPointerCancel={(e) => {
                if (activePointerIdRef.current !== e.pointerId) return;
                pointerTiltRef.current.active = false;
                activePointerIdRef.current = null;
              }}
              className="w-full h-full block game-touch-surface cursor-grab active:cursor-grabbing"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#3B281C] border border-[#61442F] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#D5C0A7]">
              <span>Mê cung gỗ</span>
              <Compass className="w-4 h-4 text-[#F0BE59]" aria-hidden="true" />
            </div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#FFF7EA]">
              Màn {hud.stage}
            </div>
            <div className="mt-2 pt-2 border-t border-[#543A28] flex items-center justify-between text-xs">
              <span className="text-[#D5C0A7]">Thời gian màn</span>
              <span
                className={`inline-flex items-center gap-1 font-extrabold tabular-nums ${
                  lowTime ? 'text-[#FFA69B]' : 'text-[#5FE0AF]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {hud.timeLeft}s
              </span>
            </div>
            <div className="mt-1.5 text-xs text-[#F0BE59] font-semibold">
              Ngọc hổ phách còn: {hud.gemsLeft}
            </div>
          </div>

          <div className="rounded-2xl bg-[#3B281C] border border-[#61442F] p-4 text-xs text-[#D5C0A7] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#FFF7EA]">Cách nghiêng bàn</h2>
            <p>
              <strong className="text-[#FFF7EA]">WASD / Mũi tên:</strong> Nghiêng bàn gỗ để dẫn bi
              thép lăn qua vách.
            </p>
            <p>
              <strong className="text-[#FFF7EA]">Giữ & kéo chuột:</strong> Kéo về hướng muốn nghiêng
              bàn gỗ trực quan.
            </p>
            <p>
              <strong className="text-[#5FE0AF]">Cổng Ngọc Xanh:</strong> Đưa bi vào lỗ xanh lục
              trong {STAGE_TIME_LIMIT} giây và tránh hố tối.
            </p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Bi đã rơi hết!'}
          subtitle={
            phase === 'paused'
              ? 'Mê Cung Nghiêng Bi · Nhấn Esc hoặc P để tiếp tục'
              : `Bạn đã vượt tới Mê Cung Màn ${hud.stage}`
          }
          rulesHint={`Dùng WASD/mũi tên hoặc giữ-kéo trên bàn gỗ để nghiêng bi về Cổng Ngọc Xanh trong ${STAGE_TIME_LIMIT} giây, gom ngọc hổ phách và tránh hố tối.`}
          isNewBest={hud.score > 0 && hud.score > runStartBestRef.current}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Màn cao', value: `${hud.stage}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="dark"
          accentClass="bg-[#D99B30] hover:bg-[#C28722] text-[#24160D]"
          onResume={handleResume}
          onRestart={restart}
          onReturnHub={onExitToHub}
        />
      )}
    </main>
  );
}
