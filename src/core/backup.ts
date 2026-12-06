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

export interface BackupImportOptions {
  /** 'overwrite' replaces stored records; 'merge' keeps the highest records across local and backup */
  mode?: 'overwrite' | 'merge';
}

/**
 * Strictly validates and restores a JSON backup across all 10 legacy physics keys,
 * 60 Pack30 keys, favorites, recents, and mute state without breaking any storage schema.
 */
export function importProgressBackup(
  rawJson: string,
  options?: BackupImportOptions,
): BackupImportResult {
  const merge = options?.mode === 'merge';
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
      const cur = merge ? loadRecord() : null;
      const clean: LanternRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestStage: Math.max(cur?.bestStage ?? 1, cleanInt(r.bestStage, 1, maxLanternStage)),
        totalLanternsLit: Math.max(cur?.totalLanternsLit ?? 0, cleanInt(r.totalLanternsLit, 0)),
        bestShotCombo: Math.max(cur?.bestShotCombo ?? 0, cleanInt(r.bestShotCombo, 0)),
        gamesPlayed: Math.max(cur?.gamesPlayed ?? 0, cleanInt(r.gamesPlayed, 0)),
      };
      safeSetStorage('den_long_rung_tre_record_v1', JSON.stringify(clean));
      loadRecord(); // Sync module memory cache immediately
      if (clean.bestScore > 0 || clean.gamesPlayed > 0) restoredGames++;
    }

    if (orig.suika && typeof orig.suika === 'object' && !Array.isArray(orig.suika)) {
      const r = orig.suika as Record<string, unknown>;
      const cur = merge ? loadSuikaRecord() : null;
      const clean: SuikaRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestTier: Math.max(cur?.bestTier ?? 0, cleanInt(r.bestTier, 0, maxSuikaTier)),
        gamesPlayed: Math.max(cur?.gamesPlayed ?? 0, cleanInt(r.gamesPlayed, 0)),
        watermelonsCreated: Math.max(cur?.watermelonsCreated ?? 0, cleanInt(r.watermelonsCreated, 0)),
      };
      safeSetStorage('vuon_dua_hau_record_v1', JSON.stringify(clean));
      loadSuikaRecord();
      if (clean.bestScore > 0 || clean.gamesPlayed > 0) restoredGames++;
    }

    if (orig.stones && typeof orig.stones === 'object' && !Array.isArray(orig.stones)) {
      const r = orig.stones as Record<string, unknown>;
      const cur = merge ? loadStoneRecord() : null;
      const clean: StoneRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestHeight: Math.max(cur?.bestHeight ?? 0, cleanInt(r.bestHeight, 0)),
        bestStreak: Math.max(cur?.bestStreak ?? 0, cleanInt(r.bestStreak, 0)),
        gamesPlayed: Math.max(cur?.gamesPlayed ?? 0, cleanInt(r.gamesPlayed, 0)),
      };
      safeSetStorage('thap_da_can_bang_record_v1', JSON.stringify(clean));
      loadStoneRecord();
      if (clean.bestScore > 0 || clean.gamesPlayed > 0) restoredGames++;
    }

    if (orig.koi && typeof orig.koi === 'object' && !Array.isArray(orig.koi)) {
      const r = orig.koi as Record<string, unknown>;
      const cur = merge ? loadKoiRecord() : null;
      const clean: KoiRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestRound: Math.max(cur?.bestRound ?? 1, cleanInt(r.bestRound, 1, 9999)),
        orbsPocketed: Math.max(cur?.orbsPocketed ?? 0, cleanInt(r.orbsPocketed, 0)),
      };
      safeSetStorage('ho_ca_koi_record_v1', JSON.stringify(clean));
      loadKoiRecord();
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.kite && typeof orig.kite === 'object' && !Array.isArray(orig.kite)) {
      const r = orig.kite as Record<string, unknown>;
      const cur = merge ? loadKiteRecord() : null;
      const clean: KiteRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestDistance: Math.max(cur?.bestDistance ?? 0, cleanInt(r.bestDistance, 0)),
      };
      safeSetStorage('canh_dieu_luot_gio_record_v1', JSON.stringify(clean));
      loadKiteRecord();
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.slingshot && typeof orig.slingshot === 'object' && !Array.isArray(orig.slingshot)) {
      const r = orig.slingshot as Record<string, unknown>;
      const cur = merge ? loadSlingshotRecord() : null;
      const clean: SlingshotRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestStage: Math.max(cur?.bestStage ?? 1, cleanInt(r.bestStage, 1, 9999)),
      };
      safeSetStorage('khu_vuon_slingshot_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.bridge && typeof orig.bridge === 'object' && !Array.isArray(orig.bridge)) {
      const r = orig.bridge as Record<string, unknown>;
      const cur = merge ? loadBridgeRecord() : null;
      const clean: BridgeRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestCombo: Math.max(cur?.bestCombo ?? 0, cleanInt(r.bestCombo, 0)),
      };
      safeSetStorage('khu_vuon_bridge_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.labyrinth && typeof orig.labyrinth === 'object' && !Array.isArray(orig.labyrinth)) {
      const r = orig.labyrinth as Record<string, unknown>;
      const cur = merge ? loadLabyrinthRecord() : null;
      const clean: LabyrinthRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestStage: Math.max(cur?.bestStage ?? 1, cleanInt(r.bestStage, 1, 9999)),
      };
      safeSetStorage('khu_vuon_labyrinth_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.gears && typeof orig.gears === 'object' && !Array.isArray(orig.gears)) {
      const r = orig.gears as Record<string, unknown>;
      const cur = merge ? loadGearsRecord() : null;
      const clean: GearsRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestDelivered: Math.max(cur?.bestDelivered ?? 0, cleanInt(r.bestDelivered, 0)),
      };
      safeSetStorage('khu_vuon_gears_record_v1', JSON.stringify(clean));
      if (clean.bestScore > 0) restoredGames++;
    }

    if (orig.fireworks && typeof orig.fireworks === 'object' && !Array.isArray(orig.fireworks)) {
      const r = orig.fireworks as Record<string, unknown>;
      const cur = merge ? loadFireworksRecord() : null;
      const clean: FireworksRecord = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        bestChain: Math.max(cur?.bestChain ?? 0, cleanInt(r.bestChain, 0)),
        bestWave: Math.max(cur?.bestWave ?? 1, cleanInt(r.bestWave, 1, 9999)),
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
      const dateStr =
        typeof r.dailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dailyDate)
          ? r.dailyDate
          : '';
      const cur = merge ? loadPack30Record(id) : null;
      const incomingDaily = dateStr === today ? cleanInt(r.dailyBest, 0) : 0;
      const clean: Pack30Record = {
        bestScore: Math.max(cur?.bestScore ?? 0, cleanInt(r.bestScore, 0)),
        dailyBest: Math.max(cur?.dailyBest ?? 0, incomingDaily),
        dailyDate: today,
        plays: Math.max(cur?.plays ?? 0, cleanInt(r.plays, 0)),
      };
      safeSetStorage(`kvvl_p30_rec_v1_${id}`, JSON.stringify(clean));
      if (clean.bestScore > 0 || clean.dailyBest > 0 || clean.plays > 0) restoredGames++;
    }
  }

  let favoritesCount = loadFavoriteGames().length;
  if (Array.isArray(root.favorites)) {
    const incomingFavs = root.favorites.filter(
      (id): id is string => typeof id === 'string' && isValidPlayableGameId(id),
    );
    const uniqFavs = Array.from(
      new Set(merge ? [...loadFavoriteGames(), ...incomingFavs] : incomingFavs),
    );
    safeSetStorage('kvvl_hub_favorites_v1', JSON.stringify(uniqFavs));
    favoritesCount = uniqFavs.length;
  }

  if (Array.isArray(root.recents)) {
    const incomingRecents = root.recents.filter(
      (id): id is string => typeof id === 'string' && isValidPlayableGameId(id),
    );
    const uniqRecents = Array.from(
      new Set(merge ? [...loadRecentGames(), ...incomingRecents] : incomingRecents),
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
