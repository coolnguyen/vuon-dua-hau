import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AllHubRecords,
  ArcadeHub,
  type HubViewState,
  type PlayableGameId,
} from './components/ArcadeHub';
import { Pack30GameRunner } from './components/Pack30GameRunner';
import { arcadeAudio } from './core/audio';
import type { BackupImportResult } from './core/backup';
import { loadPack30Record, recordRecentGame, type Pack30Record } from './core/storage';
import { getPack30Game, hasPack30Game, PACK30_GAMES } from './games/pack30/catalog';
import { LanternGame } from './games/lantern/LanternGame';
import { soundEngine } from './games/lantern/audio';
import { loadMuted, loadRecord, saveMuted } from './games/lantern/storage';
import { SuikaGame } from './games/suika/SuikaGame';
import { suikaSoundEngine } from './games/suika/audio';
import { loadSuikaRecord } from './games/suika/storage';
import { StoneGame } from './games/stones/StoneGame';
import { stoneSoundEngine } from './games/stones/audio';
import { loadStoneRecord } from './games/stones/storage';
import { KoiGame } from './games/koi/KoiGame';
import { koiSoundEngine } from './games/koi/audio';
import { loadKoiRecord } from './games/koi/storage';
import { KiteGame } from './games/kite/KiteGame';
import { kiteSoundEngine } from './games/kite/audio';
import { loadKiteRecord } from './games/kite/storage';
import { SlingshotGame } from './games/slingshot/SlingshotGame';
import { slingshotSoundEngine } from './games/slingshot/audio';
import { loadSlingshotRecord } from './games/slingshot/storage';
import { BridgeGame } from './games/bridge/BridgeGame';
import { bridgeSoundEngine } from './games/bridge/audio';
import { loadBridgeRecord } from './games/bridge/storage';
import { LabyrinthGame } from './games/labyrinth/LabyrinthGame';
import { labyrinthSoundEngine } from './games/labyrinth/audio';
import { loadLabyrinthRecord } from './games/labyrinth/storage';
import { GearsGame } from './games/gears/GearsGame';
import { gearsSoundEngine } from './games/gears/audio';
import { loadGearsRecord } from './games/gears/storage';
import { FireworksGame } from './games/fireworks/FireworksGame';
import { fireworksSoundEngine } from './games/fireworks/audio';
import { loadFireworksRecord } from './games/fireworks/storage';

type ActiveGame = 'hub' | PlayableGameId;

const ORIGINAL_GAME_META: Record<
  string,
  { title: string; theme: 'light' | 'dark' }
> = {
  lantern: { title: 'Đèn Lồng Rừng Tre', theme: 'dark' },
  suika: { title: 'Vườn Dưa Hấu', theme: 'light' },
  stones: { title: 'Tháp Đá Cân Bằng', theme: 'light' },
  koi: { title: 'Hồ Cá Koi Đẩy Bóng', theme: 'dark' },
  kite: { title: 'Cánh Diều Lướt Gió', theme: 'light' },
  slingshot: { title: 'Súng Ná Gốm Sứ', theme: 'light' },
  bridge: { title: 'Cầu Tre Nhịp Dẻo', theme: 'light' },
  labyrinth: { title: 'Mê Cung Nghiêng Bi', theme: 'dark' },
  gears: { title: 'Bánh Răng Đồng Hồ', theme: 'dark' },
  fireworks: { title: 'Pháo Hoa Đêm Rằm', theme: 'dark' },
};

const VALID_ORIGINAL_GAMES: ReadonlySet<string> = new Set(Object.keys(ORIGINAL_GAME_META));

function parseRouteFromLocation(): { game: ActiveGame; daily: boolean } {
  if (typeof window === 'undefined') return { game: 'hub', daily: false };
  const params = new URLSearchParams(window.location.search);
  const gameParam = params.get('game');
  if (gameParam && (VALID_ORIGINAL_GAMES.has(gameParam) || hasPack30Game(gameParam))) {
    return {
      game: gameParam,
      daily: hasPack30Game(gameParam) && params.get('daily') === '1',
    };
  }
  if (params.get('autostart') === '1') {
    return { game: 'lantern', daily: false };
  }
  return { game: 'hub', daily: false };
}

function pushRouteToHistory(nextGame: ActiveGame, daily: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('autostart');
    if (nextGame === 'hub') {
      url.searchParams.delete('game');
      url.searchParams.delete('daily');
    } else {
      url.searchParams.set('game', nextGame);
      if (daily && hasPack30Game(nextGame)) {
        url.searchParams.set('daily', '1');
      } else {
        url.searchParams.delete('daily');
      }
    }
    const nextHref = `${url.pathname}${url.search}${url.hash}`;
    const curHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextHref !== curHref) {
      window.history.pushState({ game: nextGame, daily }, '', nextHref);
    }
  } catch {
    // Safely ignore SecurityError in opaque/srcdoc sandboxed iframes
  }
}

function syncAllAudioMuted(m: boolean): void {
  soundEngine.setMuted(m);
  suikaSoundEngine.setMuted(m);
  stoneSoundEngine.setMuted(m);
  koiSoundEngine.setMuted(m);
  kiteSoundEngine.setMuted(m);
  slingshotSoundEngine.setMuted(m);
  bridgeSoundEngine.setMuted(m);
  labyrinthSoundEngine.setMuted(m);
  gearsSoundEngine.setMuted(m);
  fireworksSoundEngine.setMuted(m);
  arcadeAudio.setMuted(m);
}

function loadAllRecords(): AllHubRecords {
  const pack30: Record<string, Pack30Record> = {};
  for (const g of PACK30_GAMES) {
    pack30[g.id] = loadPack30Record(g.id);
  }
  return {
    lantern: loadRecord(),
    suika: loadSuikaRecord(),
    stones: loadStoneRecord(),
    koi: loadKoiRecord(),
    kite: loadKiteRecord(),
    slingshot: loadSlingshotRecord(),
    bridge: loadBridgeRecord(),
    labyrinth: loadLabyrinthRecord(),
    gears: loadGearsRecord(),
    fireworks: loadFireworksRecord(),
    pack30,
  };
}

export default function App() {
  const [route, setRoute] = useState<{ game: ActiveGame; daily: boolean }>(parseRouteFromLocation);
  const activeGame = route.game;

  const [muted, setMuted] = useState<boolean>(() => {
    const m = loadMuted();
    syncAllAudioMuted(m);
    return m;
  });

  const [records, setRecords] = useState<AllHubRecords>(() => loadAllRecords());

  // Preserve Hub filter, sort, search query, and scroll position across Hub <-> Game navigation
  const hubViewRef = useRef<HubViewState>({
    activeCategory: 'all',
    sortMode: 'default',
    query: '',
    scrollTop: 0,
  });

  const handleHubViewChange = useCallback((next: HubViewState) => {
    hubViewRef.current = next;
  }, []);

  useEffect(() => {
    document.body.dataset.game = activeGame;
    if (activeGame === 'hub') {
      document.body.dataset.state = 'title';
      document.documentElement.dataset.theme = 'dark';
      document.title = 'Khu Vườn Vật Lý — 70 Trò Chơi Vật Lý & Arcade Offline';
      setRecords(loadAllRecords());
    } else {
      recordRecentGame(activeGame);
      const orig = ORIGINAL_GAME_META[activeGame];
      const pack = orig ? null : getPack30Game(activeGame);
      const theme = orig?.theme ?? pack?.theme ?? 'dark';
      const title = orig?.title ?? pack?.title ?? 'Trò chơi';
      document.documentElement.dataset.theme = theme;
      document.title = route.daily
        ? `${title} (Thử thách ngày) · Khu Vườn Vật Lý`
        : `${title} · Khu Vườn Vật Lý`;
    }
  }, [activeGame, route.daily]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      syncAllAudioMuted(next);
      saveMuted(next);
      return next;
    });
  }, []);

  const handleSelectGame = useCallback(
    (game: PlayableGameId, options?: { daily?: boolean }) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const daily = Boolean(options?.daily) && hasPack30Game(game);
      pushRouteToHistory(game, daily);
      setRoute({ game, daily });
    },
    [],
  );

  const handleExitToHub = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    pushRouteToHistory('hub', false);
    setRoute({ game: 'hub', daily: false });
  }, []);

  const handleBackupRestored = useCallback(
    (res: Extract<BackupImportResult, { ok: true }>) => {
      setRecords(loadAllRecords());
      if (typeof res.muted === 'boolean') {
        syncAllAudioMuted(res.muted);
        setMuted(res.muted);
      }
    },
    [],
  );

  const commonProps = {
    muted,
    onToggleMute: handleToggleMute,
    onExitToHub: handleExitToHub,
  };

  if (activeGame === 'lantern') return <LanternGame {...commonProps} />;
  if (activeGame === 'suika') return <SuikaGame {...commonProps} />;
  if (activeGame === 'stones') return <StoneGame {...commonProps} />;
  if (activeGame === 'koi') return <KoiGame {...commonProps} />;
  if (activeGame === 'kite') return <KiteGame {...commonProps} />;
  if (activeGame === 'slingshot') return <SlingshotGame {...commonProps} />;
  if (activeGame === 'bridge') return <BridgeGame {...commonProps} />;
  if (activeGame === 'labyrinth') return <LabyrinthGame {...commonProps} />;
  if (activeGame === 'gears') return <GearsGame {...commonProps} />;
  if (activeGame === 'fireworks') return <FireworksGame {...commonProps} />;

  const pack30Game = getPack30Game(activeGame);
  if (pack30Game) {
    return (
      <Pack30GameRunner
        game={pack30Game}
        initialDaily={route.daily}
        onSelectGame={handleSelectGame}
        {...commonProps}
      />
    );
  }

  return (
    <ArcadeHub
      records={records}
      muted={muted}
      onToggleMute={handleToggleMute}
      onSelectGame={handleSelectGame}
      onBackupRestored={handleBackupRestored}
      initialViewState={hubViewRef.current}
      onViewStateChange={handleHubViewChange}
    />
  );
}
