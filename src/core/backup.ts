import { hasPack30Game, PACK30_GAMES } from '../games/pack30/catalog';
import { loadBridgeRecord, type BridgeRecord } from '../games/bridge/storage';
import { loadFireworksRecord, type FireworksRecord } from '../games/fireworks/storage';
import { loadGearsRecord, type GearsRecord } from '../games/gears/storage';
import { loadKiteRecord, type KiteRecord } from '../games/kite/storage';
import { loadKoiRecord, type KoiRecord } from '../games/koi/storage';
import { loadLabyrinthRecord, type LabyrinthRecord } from '../games/labyrinth/storage';
import { STAGES as LANTERN_STAGES } from '../games/lantern/constants';
import { loadMuted, loadRecord, saveMuted, type LanternRecord } from '../games/lantern/storage';
import { loadSlingshotRecord, type SlingshotRecord } from '../games/slingshot/storage';
import { loadStoneRecord, type StoneRecord } from '../games/stones/storage';
import { FRUITS } from '../games/suika/constants';
import { loadSuikaRecord, type SuikaRecord } from '../games/suika/storage';
import { getDailyDateKey, hashString } from './rng';
import {
  loadFavoriteGames,
  loadPack30Record,
  loadRecentGames,
  type Pack30Record,
} from './storage';

export const ORIGINAL_PHYSICS_IDS = [
  'lantern',
  'suika',
  'stones',
  'koi',
  'kite',
  'slingshot',
  'bridge',
  'labyrinth',
  'gears',
  'fireworks',
] as const;

export type OriginalPhysicsId = (typeof ORIGINAL_PHYSICS_IDS)[number];

const ORIGINAL_ID_SET: ReadonlySet<string> = new Set<string>(ORIGINAL_PHYSICS_IDS);

export function isValidPlayableGameId(id: string): boolean {
  return ORIGINAL_ID_SET.has(id) || hasPack30Game(id);
}

/**
 * Deterministically picks 1 Physics Pavilion game and 1 Pack30 Twist game for the given date key.
 */
export function getDailySpotlightPair(dateKey = getDailyDateKey()): {
  physicsId: OriginalPhysicsId;
  pack30Id: string;
} {
  const physIdx = hashString(`spotlight:physics:${dateKey}`) % ORIGINAL_PHYSICS_IDS.length;
  const packIdx = hashString(`spotlight:pack30:${dateKey}`) % PACK30_GAMES.length;
  return {
    physicsId: ORIGINAL_PHYSICS_IDS[physIdx],
    pack30Id: PACK30_GAMES[packIdx].id,
  };
}

export interface HubBackupPayload {
  schema: 'kvvl_backup_v1';
  exportedAt: string;
  muted: boolean;
  favorites: string[];
  recents: string[];
  originals: {
    lantern: LanternRecord;
    suika: SuikaRecord;
    stones: StoneRecord;
    koi: KoiRecord;
    kite: KiteRecord;
    slingshot: SlingshotRecord;
    bridge: BridgeRecord;
    labyrinth: LabyrinthRecord;
    gears: GearsRecord;
    fireworks: FireworksRecord;
  };
  pack30: Record<string, Pack30Record>;
}

export type BackupImportResult =
  | { ok: true; restoredGames: number; favoritesCount: number; muted?: boolean }
  | { ok: false; error: string };

function cleanInt(val: unknown, min = 0, max = 1_000_000_000): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.floor(val)));
}

function safeSetStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

export function exportProgressBackup(): HubBackupPayload {
  const pack30: Record<string, Pack30Record> = {};
  for (const g of PACK30_GAMES) {
    const rec = loadPack30Record(g.id);
    if (rec.bestScore > 0 || rec.dailyBest > 0 || rec.plays > 0) {
      pack30[g.id] = rec;
    }
  }

  return {
    schema: 'kvvl_backup_v1',
    exportedAt: getDailyDateKey(),
    muted: loadMuted(),
    favorites: loadFavoriteGames(),
    recents: loadRecentGames(),
    originals: {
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
    },
    pack30,
  };
}

/**
 * Strictly validates and restores a JSON backup across all 10 legacy physics keys,
 * 60 Pack30 keys, favorites, recents, and mute state without breaking any storage schema.
 */
export function importProgressBackup(rawJson: string): BackupImportResult {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'Dữ liệu sao lưu đang trống.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Định dạng JSON không hợp lệ. Vui lòng kiểm tra lại nội dung.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Cấu trúc bản sao lưu không hợp lệ.' };
  }

  const root = parsed as Record<string, unknown>;
  if (root.schema !== 'kvvl_backup_v1') {
    return { ok: false, error: 'Không đúng định dạng bản sao lưu Khu Vườn Vật Lý (kvvl_backup_v1).' };
  }

  let restoredGames = 0;
  const maxSuikaTier = Math.max(0, FRUITS.length - 1);
  const maxLanternStage = Math.max(1, LANTERN_STAGES.length);

  if (root.originals && typeof root.originals === 'object' && !Array.isArray(root.originals)) {
    const orig = root.originals as Record<string, unknown>;

    if (orig.lantern && typeof orig.lantern === 'object' && !Array.isArray(orig.lantern)) {
      const r = orig.lantern as Record<string, unknown>;
      const clean: LanternRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestStage: cleanInt(r.bestStage, 1, maxLanternStage),
        totalLanternsLit: cleanInt(r.totalLanternsLit, 0),
        bestShotCombo: cleanInt(r.bestShotCombo, 0),
        gamesPlayed: cleanInt(r.gamesPlayed, 0),
      };
      safeSetStorage('den_long_rung_tre_record_v1', JSON.stringify(clean));
      loadRecord(); // Sync module memory cache immediately
      if (clean.bestScore > 0 || clean.gamesPlayed > 0) restoredGames++;
    }

    if (orig.suika && typeof orig.suika === 'object' && !Array.isArray(orig.suika)) {
      const r = orig.suika as Record<string, unknown>;
      const clean: SuikaRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestTier: cleanInt(r.bestTier, 0, maxSuikaTier),
        gamesPlayed: cleanInt(r.gamesPlayed, 0),
        watermelonsCreated: cleanInt(r.watermelonsCreated, 0),
      };
      safeSetStorage('vuon_dua_hau_record_v1', JSON.stringify(clean));
      loadSuikaRecord();
      if (clean.bestScore > 0 || clean.gamesPlayed > 0) restoredGames++;
    }

    if (orig.stones && typeof orig.stones === 'object' && !Array.isArray(orig.stones)) {
      const r = orig.stones as Record<string, unknown>;
      const clean: StoneRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestHeight: cleanInt(r.bestHeight, 0),
        bestStreak: cleanInt(r.bestStreak, 0),
        gamesPlayed: cleanInt(r.gamesPlayed, 0),
      };
      safeSetStorage('thap_da_can_bang_record_v1', JSON.stringify(clean));
      loadStoneRecord();
      if (clean.bestScore > 0 || clean.gamesPlayed > 0) restoredGames++;
    }

    if (orig.koi && typeof orig.koi === 'object' && !Array.isArray(orig.koi)) {
      const r = orig.koi as Record<string, unknown>;
      const clean: KoiRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestRound: cleanInt(r.bestRound, 1, 9999),
        orbsPocketed: cleanInt(r.orbsPocketed, 0),
      };
      safeSetStorage('ho_ca_koi_record_v1', JSON.stringify(clean));
      loadKoiRecord();
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.kite && typeof orig.kite === 'object' && !Array.isArray(orig.kite)) {
      const r = orig.kite as Record<string, unknown>;
      const clean: KiteRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestDistance: cleanInt(r.bestDistance, 0),
      };
      safeSetStorage('canh_dieu_luot_gio_record_v1', JSON.stringify(clean));
      loadKiteRecord();
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.slingshot && typeof orig.slingshot === 'object' && !Array.isArray(orig.slingshot)) {
      const r = orig.slingshot as Record<string, unknown>;
      const clean: SlingshotRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestStage: cleanInt(r.bestStage, 1, 9999),
      };
      safeSetStorage('khu_vuon_slingshot_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.bridge && typeof orig.bridge === 'object' && !Array.isArray(orig.bridge)) {
      const r = orig.bridge as Record<string, unknown>;
      const clean: BridgeRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestCombo: cleanInt(r.bestCombo, 0),
      };
      safeSetStorage('khu_vuon_bridge_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.labyrinth && typeof orig.labyrinth === 'object' && !Array.isArray(orig.labyrinth)) {
      const r = orig.labyrinth as Record<string, unknown>;
      const clean: LabyrinthRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestStage: cleanInt(r.bestStage, 1, 9999),
      };
      safeSetStorage('khu_vuon_labyrinth_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.gears && typeof orig.gears === 'object' && !Array.isArray(orig.gears)) {
      const r = orig.gears as Record<string, unknown>;
      const clean: GearsRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestDelivered: cleanInt(r.bestDelivered, 0),
      };
      safeSetStorage('khu_vuon_gears_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.fireworks && typeof orig.fireworks === 'object' && !Array.isArray(orig.fireworks)) {
      const r = orig.fireworks as Record<string, unknown>;
      const clean: FireworksRecord = {
        bestScore: cleanInt(r.bestScore, 0),
        bestChain: cleanInt(r.bestChain, 0),
        bestWave: cleanInt(r.bestWave, 1, 9999),
      };
      safeSetStorage('khu_vuon_fireworks_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }
  }

  const today = getDailyDateKey();
  if (root.pack30 && typeof root.pack30 === 'object' && !Array.isArray(root.pack30)) {
    const pMap = root.pack30 as Record<string, unknown>;
    for (const [id, rawVal] of Object.entries(pMap)) {
      if (!hasPack30Game(id) || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) {
        continue;
      }
      const r = rawVal as Record<string, unknown>;
      const dateStr = typeof r.dailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dailyDate)
        ? r.dailyDate
        : today;
      const clean: Pack30Record = {
        bestScore: cleanInt(r.bestScore, 0),
        dailyBest: dateStr === today ? cleanInt(r.dailyBest, 0) : 0,
        dailyDate: today,
        plays: cleanInt(r.plays, 0),
      };
      safeSetStorage(`kvvl_p30_rec_v1_${id}`, JSON.stringify(clean));
      if (clean.bestScore > 0 || clean.plays > 0) restoredGames++;
    }
  }

  let favoritesCount = loadFavoriteGames().length;
  if (Array.isArray(root.favorites)) {
    const uniqFavs = Array.from(
      new Set(
        root.favorites.filter(
          (id): id is string => typeof id === 'string' && isValidPlayableGameId(id),
        ),
      ),
    );
    safeSetStorage('kvvl_hub_favorites_v1', JSON.stringify(uniqFavs));
    favoritesCount = uniqFavs.length;
  }

  if (Array.isArray(root.recents)) {
    const uniqRecents = Array.from(
      new Set(
        root.recents.filter(
          (id): id is string => typeof id === 'string' && isValidPlayableGameId(id),
        ),
      ),
    ).slice(0, 6);
    safeSetStorage('kvvl_hub_recents_v1', JSON.stringify(uniqRecents));
  }

  let nextMuted: boolean | undefined;
  if (typeof root.muted === 'boolean') {
    saveMuted(root.muted);
    nextMuted = root.muted;
  }

  return { ok: true, restoredGames, favoritesCount, muted: nextMuted };
}
