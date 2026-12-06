import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Heart, LayoutGrid, Pause, RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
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
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const pointerTiltRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const frozenRef = useRef<string | null>(null);

  const [hud, setHud] = useState(() => ({
    score: 0,
    stage: 1,
    lives: 3,
    gemsLeft: 3,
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
    setHud((prev) =>
      prev.score === w.score &&
      prev.stage === w.stage &&
      prev.lives === w.lives &&
      prev.gemsLeft === gemsLeft
        ? prev
        : { score: w.score, stage: w.stage, lives: w.lives, gemsLeft },
    );
  }, []);

  const restart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const fresh = createLabyrinthWorld(1);
    worldRef.current = fresh;
    keysRef.current = { left: false, right: false, up: false, down: false };
    pointerTiltRef.current = { active: false, x: 0, y: 0 };
    frozenRef.current = null;
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHud(fresh);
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
      if (c === 'ArrowUp' || c === 'KeyW') keysRef.current.up = true;
      if (c === 'ArrowDown' || c === 'KeyS') keysRef.current.down = true;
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
    };
    const endPointerTilt = () => {
      pointerTiltRef.current.active = false;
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
  }, [onToggleMute, restart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = BOARD_SIZE * dpr;
    canvas.height = BOARD_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = worldRef.current;

      if (phaseRef.current === 'playing') {
        frozenRef.current = null;
        const kx = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        const ky = (keysRef.current.down ? 1 : 0) - (keysRef.current.up ? 1 : 0);
        const tx = kx !== 0 ? kx : pointerTiltRef.current.active ? pointerTiltRef.current.x : 0;
        const ty = ky !== 0 ? ky : pointerTiltRef.current.active ? pointerTiltRef.current.y : 0;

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
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2.2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2.2;
    pointerTiltRef.current = {
      active: true,
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    };
  };

  const displayedBest = Math.max(record.bestScore, hud.score);

  return (
    <main className="h-dvh w-screen overflow-hidden bg-[#2C1E15] text-[#F5E8D5] flex flex-col items-center justify-center p-2 sm:p-4 lg:p-6">
      <div className="w-full h-full max-w-[1240px] flex flex-col gap-2 sm:gap-3 lg:grid lg:grid-cols-[264px_minmax(0,1fr)_228px] lg:items-stretch lg:gap-7">
        {/* MOBILE TOP BAR */}
        <div className="flex lg:hidden items-center justify-between gap-2 w-full max-w-[480px] mx-auto px-2.5 py-1.5 rounded-xl bg-[#3B281C] border border-[#61442F] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="exit-hub-btn-mobile"
              onClick={onExitToHub}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-[#4E3524] border border-[#6E4D36] text-[#F0BE59] cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <div className="font-display text-base font-extrabold tabular-nums">
              {hud.score} · Màn {hud.stage}
            </div>
          </div>
          <div className="flex items-center gap-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hud.lives ? 'text-[#EB6B56] fill-[#EB6B56]' : 'text-[#61442F]'}`} />
            ))}
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="w-9 h-9 ml-1 inline-flex items-center justify-center rounded-lg bg-[#4E3524] border border-[#6E4D36] cursor-pointer"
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
              className="self-start h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-[#F0BE59] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Khu Vườn Vật Lý · Đổi trò</span>
            </button>
            <h1 className="font-display text-2xl font-extrabold tracking-tight whitespace-nowrap">
              Mê Cung Nghiêng Bi
            </h1>
            <p className="text-xs text-[#C7B096]">Bàn gỗ óc chó nghiêng trọng lực & quán tính</p>
          </div>

          <div className="rounded-2xl bg-[#3B281C] border border-[#61442F] p-4">
            <div className="text-xs font-semibold text-[#C7B096]">Điểm số</div>
            <div className="font-display text-4xl font-extrabold tabular-nums mt-0.5 text-[#FFF7EA]">
              {hud.score.toLocaleString('vi-VN')}
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#543A28] flex justify-between text-xs">
              <span className="text-[#C7B096]">Bi dự phòng</span>
              <span className="inline-flex gap-1">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Heart key={i} className={`w-4 h-4 ${i < hud.lives ? 'text-[#EB6B56] fill-[#EB6B56]' : 'text-[#61442F]'}`} />
                ))}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="text-[#C7B096]">Kỷ lục</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#F0BE59] tabular-nums">
                <Trophy className="w-3.5 h-3.5" />
                {displayedBest.toLocaleString('vi-VN')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={onToggleMute}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-xs font-semibold cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#5FE0AF]" />}
              <span>{muted ? 'Im lặng' : 'Âm thanh'}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setPhase('paused')}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-xs font-semibold cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={restart}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#3B281C] hover:bg-[#4C3424] border border-[#61442F] text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Chơi lại</span>
            </button>
          </div>
        </section>

        {/* CENTER BOARD CANVAS */}
        <div className="relative flex-1 min-h-0 min-w-0 w-full flex flex-col items-center justify-center">
          <div
            className="relative rounded-2xl overflow-hidden border-2 border-[#7C573B]"
            style={{
              aspectRatio: '1 / 1',
              width: 'min(100%, 92vw, calc(100dvh - 120px), 520px)',
              maxWidth: '100%',
              maxHeight: 'min(100%, 520px)',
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
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
                updatePointerTilt(e);
              }}
              onPointerMove={(e) => {
                if (phaseRef.current !== 'playing' || !pointerTiltRef.current.active) return;
                updatePointerTilt(e);
              }}
              onPointerUp={() => {
                pointerTiltRef.current.active = false;
              }}
              onPointerCancel={() => {
                pointerTiltRef.current.active = false;
              }}
              className="w-full h-full block touch-none cursor-grab active:cursor-grabbing"
            />
          </div>
        </div>

        {/* DESKTOP RIGHT PANEL */}
        <aside className="hidden lg:flex flex-col gap-3.5 w-full self-center">
          <div className="rounded-2xl bg-[#3B281C] border border-[#61442F] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#C7B096]">
              <span>Mê cung gỗ</span>
              <Compass className="w-4 h-4 text-[#F0BE59]" />
            </div>
            <div className="font-display text-3xl font-extrabold tabular-nums mt-0.5 text-[#FFF7EA]">
              Màn {hud.stage}
            </div>
            <div className="mt-1.5 text-xs text-[#F0BE59] font-semibold">
              Ngọc hổ phách còn: {hud.gemsLeft}
            </div>
          </div>

          <div className="rounded-2xl bg-[#3B281C] border border-[#61442F] p-4 text-xs text-[#C7B096] space-y-2 leading-relaxed">
            <h2 className="font-display text-sm font-bold text-[#FFF7EA]">Cách nghiêng bàn</h2>
            <p><strong className="text-[#FFF7EA]">WASD / Mũi tên:</strong> Nghiêng bàn gỗ để dẫn bi thép lăn qua vách.</p>
            <p><strong className="text-[#FFF7EA]">Giữ & kéo chuột:</strong> Kéo về hướng muốn nghiêng bàn gỗ trực quan.</p>
            <p><strong className="text-[#5FE0AF]">Cổng Ngọc Xanh:</strong> Đưa bi vào lỗ xanh lục và tránh các hố tối.</p>
          </div>
        </aside>
      </div>

      {phase !== 'playing' && (
        <SimpleStatusModal
          mode={phase}
          title={phase === 'paused' ? 'Đang tạm dừng' : 'Bi đã rơi hết!'}
          subtitle={phase === 'paused' ? 'Mê Cung Nghiêng Bi · Nhấn Esc hoặc P để tiếp tục' : `Bạn đã vượt tới Mê Cung Màn ${hud.stage}`}
          isNewBest={hud.score > 0 && hud.score >= record.bestScore}
          stats={[
            { label: 'Điểm', value: hud.score.toLocaleString('vi-VN') },
            { label: 'Màn cao', value: `${hud.stage}`, tone: 'positive' },
            { label: 'Kỷ lục', value: displayedBest.toLocaleString('vi-VN'), tone: 'accent' },
          ]}
          theme="dark"
          accentClass="bg-[#D99B30] hover:bg-[#C28722] text-[#24160D]"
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
