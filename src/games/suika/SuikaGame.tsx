import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  CircleHelp,
  Hand,
  MousePointerClick,
  Pause,
  RotateCcw,
  Trophy,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AIM_KEY_SPEED,
  COMBO_WINDOW,
  FRUITS,
  type GamePhase,
  MAX_SHAKE_CHARGES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { suikaSoundEngine } from './audio';
import {
  createSuikaWorld,
  dropCurrentFruit,
  setAimX,
  stepSuikaWorld,
  type SuikaWorld,
  swapCurrentWithNext,
  triggerCrateShake,
} from './physics';
import { SuikaRenderer } from './renderer';
import { loadSuikaRecord, saveSuikaRecord, type SuikaRecord } from './storage';
import { FruitIcon } from './FruitIcon';
import { type PauseMode, type SuikaRunSummary, SuikaStatusModal } from './StatusModal';

const GAMEOVER_KEY_GUARD_MS = 350;

function readHud(w: SuikaWorld) {
  return {
    score: w.score,
    combo: w.combo,
    highestTier: w.highestTier,
    currentTier: w.currentTier,
    nextTier: w.nextTier,
    swappedThisTurn: w.swappedThisTurn,
    shakeCharges: w.shakeCharges,
    shakeReady: w.shakeCharges > 0 && w.shakeCooldown <= 0 && w.bodies.length > 0,
    bodiesCount: w.bodies.length,
    swapReady: w.dropCooldown <= 0.14,
  };
}

const MUTE_KEY = 'vuon_dua_hau_muted_v1';

function loadMuted() {
  try {
    return (localStorage.getItem(MUTE_KEY) ?? localStorage.getItem('den_long_rung_tre_muted_v1')) === '1';
  } catch {
    return false;
  }
}

export function SuikaGame() {
  const [muted, setMuted] = useState(loadMuted);
  const [pauseMode, setPauseMode] = useState<PauseMode>('paused');
  const onToggleMute = useCallback(() => setMuted(value => !value), []);
  useEffect(() => {
    suikaSoundEngine.setMuted(muted);
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // Muting still works when local storage is unavailable.
    }
  }, [muted]);

  const [phase, setPhase] = useState<GamePhase>('playing');
  const [record, setRecord] = useState<SuikaRecord>(() => loadSuikaRecord());
  const [toastText, setToastText] = useState<string | null>(null);

  const worldRef = useRef<SuikaWorld | null>(null);
  if (worldRef.current === null) worldRef.current = createSuikaWorld();
  const [renderer] = useState(() => new SuikaRenderer());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const comboBarRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<GamePhase>('playing');
  const recordRef = useRef<SuikaRecord>(record);
  const runStartBestRef = useRef<number>(record.bestScore);
  const watermelonsPersistedRef = useRef<number>(0);
  const gameOverAtRef = useRef<number>(0);
  const pendingEndRef = useRef<boolean>(false);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const activePointerIdRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const endBeatTimerRef = useRef<number | null>(null);
  const lastComboRatioRef = useRef<number>(-1);

  const [hud, setHud] = useState(() => readHud(worldRef.current!));
  const hudRef = useRef(hud);

  const [runSummary, setRunSummary] = useState<SuikaRunSummary>(() => ({
    score: 0,
    bestScore: record.bestScore,
    isNewBest: false,
    highestTier: 0,
    mergesCount: 0,
    maxCombo: 1,
    watermelonUnlocked: false,
  }));

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.game = 'suika';
  }, [phase]);

  useEffect(() => {
    recordRef.current = record;
  }, [record]);

  const clearTimers = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (endBeatTimerRef.current !== null) {
      window.clearTimeout(endBeatTimerRef.current);
      endBeatTimerRef.current = null;
    }
    pendingEndRef.current = false;
  }, []);

  const showToast = useCallback((msg: string, ms = 2400) => {
    setToastText(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, ms);
  }, []);

  const syncHudFromWorld = useCallback((w: SuikaWorld) => {
    // Most frames only move bodies. Skip React updates until a displayed value changes.
    const prev = hudRef.current;
    if (
      prev.score === w.score &&
      prev.combo === w.combo &&
      prev.highestTier === w.highestTier &&
      prev.currentTier === w.currentTier &&
      prev.nextTier === w.nextTier &&
      prev.swappedThisTurn === w.swappedThisTurn &&
      prev.shakeCharges === w.shakeCharges &&
      prev.shakeReady === (w.shakeCharges > 0 && w.shakeCooldown <= 0 && w.bodies.length > 0) &&
      prev.swapReady === (w.dropCooldown <= 0.14) &&
      prev.bodiesCount === w.bodies.length
    ) return;

    hudRef.current = readHud(w);
    setHud(hudRef.current);
  }, []);

  const buildSummary = useCallback((w: SuikaWorld): SuikaRunSummary => {
    const prevBest = recordRef.current.bestScore;
    return {
      score: w.score,
      bestScore: Math.max(prevBest, w.score),
      isNewBest: w.score > 0 && w.score > runStartBestRef.current,
      highestTier: w.highestTier,
      mergesCount: w.mergesCount,
      maxCombo: Math.max(1, w.maxCombo),
      watermelonUnlocked: w.watermelonUnlocked,
    };
  }, []);

  const startNewRun = useCallback(() => {
    clearTimers();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysHeldRef.current.clear();
    activePointerIdRef.current = null;

    const fresh = createSuikaWorld();
    worldRef.current = fresh;
    renderer.resetEffects();
    runStartBestRef.current = recordRef.current.bestScore;
    watermelonsPersistedRef.current = 0;
    gameOverAtRef.current = 0;
    lastComboRatioRef.current = -1;
    setToastText(null);

    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    syncHudFromWorld(fresh);
  }, [clearTimers, renderer, syncHudFromWorld]);

  const handlePause = useCallback((mode: PauseMode = 'paused') => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver || pendingEndRef.current) {
      return;
    }
    keysHeldRef.current.clear();
    activePointerIdRef.current = null;
    setToastText(null);
    setPauseMode(mode);
    setRunSummary(buildSummary(worldRef.current));
    phaseRef.current = 'paused';
    document.body.dataset.state = 'paused';
    setPhase('paused');
  }, [buildSummary]);

  const handleResume = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    keysHeldRef.current.clear();
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const handleDrop = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    const dropped = dropCurrentFruit(w);
    if (dropped) {
      suikaSoundEngine.playDrop(dropped.tier);
      renderer.spawnDropPuff(dropped.x, dropped.y, dropped.tier);
      syncHudFromWorld(w);
    }
  }, [renderer, syncHudFromWorld]);

  const handleSwap = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    if (swapCurrentWithNext(w)) {
      suikaSoundEngine.playSwap();
      syncHudFromWorld(w);
    }
  }, [renderer, syncHudFromWorld]);

  const handleShake = useCallback(() => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    const w = worldRef.current;
    if (triggerCrateShake(w)) {
      suikaSoundEngine.playCrateShake();
      renderer.spawnShakeFX();
      syncHudFromWorld(w);
    }
  }, [renderer, syncHudFromWorld]);

  const clientXToWorldX = useCallback((clientX: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
  }, []);

  // Unified Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const code = e.code;
      const curPhase = phaseRef.current;
      const onButton =
        e.target instanceof HTMLElement && e.target.closest('button, a, [role="button"]') !== null;

      if (code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        onToggleMute();
        return;
      }

      if (curPhase === 'paused') {
        if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
          e.preventDefault();
          handleResume();
        } else if (code === 'KeyR' && !e.repeat) {
          e.preventDefault();
          setPauseMode('restart');
        }
        return;
      }

      if (curPhase === 'gameover') {
        if ((code === 'Enter' || code === 'Space' || code === 'KeyR') && !e.repeat) {
          if (performance.now() - gameOverAtRef.current < GAMEOVER_KEY_GUARD_MS) return;
          if ((code === 'Enter' || code === 'Space') && onButton) return;
          e.preventDefault();
          startNewRun();
        }
        return;
      }

      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        e.preventDefault();
        handlePause();
        return;
      }
      if (code === 'KeyR' && !e.repeat) {
        e.preventDefault();
        handlePause('restart');
        return;
      }
      if (code === 'KeyC' && !e.repeat) {
        e.preventDefault();
        handleSwap();
        return;
      }
      if (code === 'KeyS' && !e.repeat) {
        e.preventDefault();
        handleShake();
        return;
      }
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        keysHeldRef.current.add(code);
        return;
      }
      if ((code === 'Space' || code === 'Enter' || code === 'ArrowDown') && !e.repeat) {
        if ((code === 'Space' || code === 'Enter') && onButton) return;
        e.preventDefault();
        handleDrop();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const onBlurOrHide = () => {
      keysHeldRef.current.clear();
      activePointerIdRef.current = null;
    };

    const onVisibilityChange = () => {
      if (document.hidden) handlePause();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleDrop, handlePause, handleResume, handleShake, handleSwap, onToggleMute, startNewRun]);

  useEffect(() => clearTimers, [clearTimers]);

  // Only schedule frames while a round is active.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2);
    const pixelW = Math.max(1, Math.round(WORLD_WIDTH * dpr));
    const pixelH = Math.max(1, Math.round(WORLD_HEIGHT * dpr));
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }
    ctx.setTransform(pixelW / WORLD_WIDTH, 0, 0, pixelH / WORLD_HEIGHT, 0, 0);

    if (phase !== 'playing') {
      renderer.render(ctx, worldRef.current, phase === 'paused');
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const curPhase = phaseRef.current;
      const w = worldRef.current;

      if (curPhase !== 'playing') return;

      const keys = keysHeldRef.current;
      const moveLeft = keys.has('ArrowLeft') || keys.has('KeyA');
      const moveRight = keys.has('ArrowRight') || keys.has('KeyD');
      if (moveLeft && !moveRight) {
        setAimX(w, w.aimX - AIM_KEY_SPEED * rawDt);
      } else if (moveRight && !moveLeft) {
        setAimX(w, w.aimX + AIM_KEY_SPEED * rawDt);
      }

      const step = stepSuikaWorld(w, rawDt);
      renderer.updateEffects(rawDt);

      // Zero-re-render combo timer progress bar update (only write DOM when changed)
      if (comboBarRef.current) {
        const ratio = w.combo >= 2 ? Math.max(0, Math.min(1, w.comboTimer / COMBO_WINDOW)) : 0;
        if (Math.abs(ratio - lastComboRatioRef.current) > 0.005) {
          lastComboRatioRef.current = ratio;
          comboBarRef.current.style.transform = `scaleX(${ratio})`;
        }
      }

      for (const b of step.bumps) {
        suikaSoundEngine.playBump(b.impactSpeed);
        renderer.spawnBumpDust(b.x, b.y, b.impactSpeed);
      }

      for (const m of step.merges) {
        suikaSoundEngine.playMerge(m.newTier, m.combo);
        renderer.spawnMergeFX(m);
        if (m.firstWatermelon) {
          suikaSoundEngine.playMilestoneFanfare(true);
          showToast('Chúc mừng! Bạn đã tạo ra Dưa Hấu khổng lồ!', 3000);
        } else if (m.isDoubleWatermelon) {
          suikaSoundEngine.playMilestoneFanfare(true);
          showToast('Siêu Dưa Hấu kép! +200 điểm thưởng!', 2800);
        } else if (m.milestoneTier !== null) {
          suikaSoundEngine.playMilestoneFanfare(false);
          showToast(`Quả mới · ${FRUITS[m.milestoneTier].name}!`, 2400);
        }
      }

      if (step.earnedShakeCharge) {
        showToast('Bạn nhận thêm một lượt lắc hộp!', 2200);
      }

      if (step.dangerRatio > 0.35) {
        suikaSoundEngine.playDangerTick(step.dangerRatio);
      }

      const newMelons = Math.max(0, w.watermelonsInRun - watermelonsPersistedRef.current);
      if (
        w.score > recordRef.current.bestScore ||
        w.highestTier > recordRef.current.bestTier ||
        newMelons > 0
      ) {
        const updated = saveSuikaRecord({
          bestScore: w.score,
          bestTier: w.highestTier,
          watermelonsCreated: recordRef.current.watermelonsCreated + newMelons,
        });
        watermelonsPersistedRef.current = w.watermelonsInRun;
        recordRef.current = updated;
        setRecord(updated);
      }

      if (step.gameOverTriggered) {
        pendingEndRef.current = true;
        suikaSoundEngine.playGameOver();
        const remainingMelons = Math.max(0, w.watermelonsInRun - watermelonsPersistedRef.current);
        const updated = saveSuikaRecord({
          bestScore: w.score,
          bestTier: w.highestTier,
          gamesPlayed: recordRef.current.gamesPlayed + 1,
          watermelonsCreated: recordRef.current.watermelonsCreated + remainingMelons,
        });
        watermelonsPersistedRef.current = w.watermelonsInRun;
        recordRef.current = updated;
        setRecord(updated);

        const frozen = buildSummary(w);
        endBeatTimerRef.current = window.setTimeout(() => {
          pendingEndRef.current = false;
          if (phaseRef.current === 'playing' && worldRef.current.isGameOver) {
            gameOverAtRef.current = performance.now();
            setRunSummary(frozen);
            phaseRef.current = 'gameover';
            document.body.dataset.state = 'gameover';
            setPhase('gameover');
          }
        }, 420);
      }

      syncHudFromWorld(w);
      renderer.render(ctx, w, true);

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [phase, renderer, buildSummary, showToast, syncHudFromWorld]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    if (!e.isPrimary) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    const x = clientXToWorldX(e.clientX);
    if (x !== null) {
      setAimX(worldRef.current, x);
    }
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture error
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    if (e.pointerType === 'mouse' || activePointerIdRef.current === e.pointerId) {
      const x = clientXToWorldX(e.clientX);
      if (x !== null) {
        setAimX(worldRef.current, x);
      }
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing' || worldRef.current.isGameOver) return;
    if (activePointerIdRef.current !== e.pointerId) return;
    const x = clientXToWorldX(e.clientX);
    if (x !== null) {
      setAimX(worldRef.current, x);
    }
    activePointerIdRef.current = null;
    handleDrop();
  };

  const handleCanvasPointerCancel = () => {
    activePointerIdRef.current = null;
  };

  const displayedBest = Math.max(record.bestScore, hud.score);
  const nextFruit = FRUITS[hud.nextTier] ?? FRUITS[0];
  const canSwap =
    phase === 'playing' && hud.swapReady && !hud.swappedThisTurn && hud.currentTier !== hud.nextTier;
  const canShake = phase === 'playing' && hud.shakeReady;

  const swapLabel = hud.swappedThisTurn ? 'Đã đổi' : 'Đổi quả';
  const soundLabel = muted ? 'Bật âm thanh' : 'Tắt âm thanh';

  return (
    <main className="garden" onClick={event => {
      // Keep keyboard activation for tab navigation, release pointer-clicked buttons for Space.
      if (event.detail && document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
    }}>
      <div className="game-layout">
        <div className="dashboard">
          <h1 className="logo">
            <img src="./melon.svg" alt="" />
            <span>Vườn</span> <strong>Dưa Hấu</strong>
          </h1>
          <section className="scoreboard panel" data-long-score={displayedBest >= 10000} aria-label="Bảng điểm">
            <div className="points">
              <span>Điểm</span>
              <strong data-testid="suika-hud-score">{hud.score.toLocaleString('vi-VN')}</strong>
            </div>
            <div className="best">
              <Trophy size={21} fill="#ffc744" stroke="#a9581c" aria-hidden="true" />
              <span>Kỷ lục</span>
              <strong>{displayedBest.toLocaleString('vi-VN')}</strong>
            </div>
          </section>
          <div className="controls" role="group" aria-label="Điều khiển">
            <button aria-label={soundLabel} title={soundLabel + ' (M)'} aria-pressed={muted} onClick={onToggleMute}>
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button aria-label="Tạm dừng" title="Tạm dừng (P)" onClick={() => handlePause()}>
              <Pause fill="currentColor" />
            </button>
            <button aria-label="Chơi lại" title="Chơi lại (R)" onClick={() => handlePause('restart')}>
              <RotateCcw />
            </button>
            <button aria-label="Cách chơi" title="Cách chơi" onClick={() => handlePause('help')}>
              <CircleHelp />
            </button>
          </div>
        </div>

        <div className="board" style={{ aspectRatio: WORLD_WIDTH / WORLD_HEIGHT }}>
          <canvas
            ref={canvasRef}
            data-testid="suika-canvas"
            data-score={hud.score}
            data-fruits={hud.bodiesCount}
            data-highest-tier={hud.highestTier}
            data-shakes={hud.shakeCharges}
            data-current-tier={hud.currentTier}
            data-next-tier={hud.nextTier}
            aria-label="Thả và ghép trái cây. Dùng phím mũi tên để ngắm và phím cách để thả."
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerCancel}
          />
          {hud.bodiesCount === 0 && hud.score === 0 && (
            <div className="hint">
              <span className="mouse"><MousePointerClick /> Nhấp để thả quả</span>
              <span className="touch"><Hand /> Kéo và thả quả</span>
            </div>
          )}
          <div className="combo" hidden={hud.combo < 2}>
            Combo ×{hud.combo}
            <div ref={comboBarRef} />
          </div>
          {toastText && phase === 'playing' && <div role="status" className="toast">{toastText}</div>}
        </div>

        <section className="supply panel" aria-label="Hỗ trợ">
          <div className="preview" aria-label={'Quả tiếp theo · ' + nextFruit.name}>
            <span>Tiếp theo</span>
            <div className="fruit-orbit">
              <FruitIcon key={hud.nextTier} tier={hud.nextTier} size={100} />
            </div>
            <strong>{nextFruit.name}</strong>
          </div>
          <button className="action green" disabled={!canSwap} data-testid="swap-fruit-btn"
            onClick={handleSwap} title={hud.currentTier === hud.nextTier ? 'Hai quả giống nhau' : 'Đổi với quả tiếp theo (C)'}>
            <ArrowLeftRight /> {swapLabel} <kbd>C</kbd>
          </button>
          <button className="action gold" disabled={!canShake} data-testid="shake-crate-btn"
            aria-label={'Lắc hộp, còn ' + hud.shakeCharges + ' trên ' + MAX_SHAKE_CHARGES + ' lượt'}
            onClick={handleShake} title="Lắc hộp (S)">
            <Vibrate /> Lắc hộp <span className="charges">{hud.shakeCharges}</span>
          </button>
        </section>
      </div>
      <ol className="evolution panel" aria-label="Thứ tự ghép quả">
        {FRUITS.map(fruit => (
          <li key={fruit.tier} title={fruit.name} aria-label={fruit.name}
            aria-current={hud.highestTier === fruit.tier && hud.bodiesCount > 0 ? 'step' : undefined}>
            <FruitIcon tier={fruit.tier} size={58} />
            {fruit.tier < FRUITS.length - 1 && <ChevronRight className="arrow" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      {phase !== 'playing' && (
        <SuikaStatusModal
          key={phase === 'paused' ? pauseMode : phase}
          mode={phase === 'paused' ? pauseMode : 'gameover'}
          summary={runSummary}
          onResume={handleResume}
          onRestart={startNewRun}
          onConfirmRestart={() => setPauseMode('restart')}
        />
      )}
    </main>
  );
}
