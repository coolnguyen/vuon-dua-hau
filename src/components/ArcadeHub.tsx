import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  Play,
  Search,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getDailySpotlightPair, type BackupImportResult } from '../core/backup';
import { ARCADE_COLLECTION_VERSION, computeArcadeMasterySummary, ensureReadableTextHex, getContrastTextHex, getMedalTier, MEDAL_META_MAP } from '../core/progression';
import { getDailyDateKey } from '../core/rng';
import {
  loadFavoriteGames,
  loadRecentGames,
  normalizeViText,
  toggleFavoriteGame,
  type Pack30Record,
} from '../core/storage';
import { STAGES } from '../games/lantern/constants';
import type { LanternRecord } from '../games/lantern/storage';
import { FRUITS } from '../games/suika/constants';
import type { SuikaRecord } from '../games/suika/storage';
import type { StoneRecord } from '../games/stones/storage';
import type { KoiRecord } from '../games/koi/storage';
import type { KiteRecord } from '../games/kite/storage';
import type { SlingshotRecord } from '../games/slingshot/storage';
import type { BridgeRecord } from '../games/bridge/storage';
import type { LabyrinthRecord } from '../games/labyrinth/storage';
import type { GearsRecord } from '../games/gears/storage';
import type { FireworksRecord } from '../games/fireworks/storage';
import { getPack30Game, PACK30_CATEGORY_META, PACK30_GAMES } from '../games/pack30/catalog';
import type { Pack30Category, Pack30GameDef } from '../games/pack30/types';
import { GamePreviewArt } from './GamePreviewArt';
import { GuideModal } from './GuideModal';
import { Pack30PreviewArt } from './Pack30PreviewArt';

export type OriginalPhysicsGameId =
  | 'lantern'
  | 'suika'
  | 'stones'
  | 'koi'
  | 'kite'
  | 'slingshot'
  | 'bridge'
  | 'labyrinth'
  | 'gears'
  | 'fireworks';

export type PlayableGameId = OriginalPhysicsGameId | string;

export interface AllHubRecords {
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
  pack30: Record<string, Pack30Record>;
}

export type HubCategoryFilter = 'all' | 'favorites' | 'physics' | Pack30Category;
export type HubSortMode = 'default' | 'unmedaled' | 'bestScore' | 'difficulty';

export interface HubViewState {
  activeCategory: HubCategoryFilter;
  sortMode: HubSortMode;
  query: string;
  scrollTop: number;
}

interface ArcadeHubProps {
  records: AllHubRecords;
  muted: boolean;
  onToggleMute: () => void;
  onSelectGame: (game: PlayableGameId, options?: { daily?: boolean }) => void;
  onBackupRestored?: (res: Extract<BackupImportResult, { ok: true }>) => void;
  initialViewState?: HubViewState;
  onViewStateChange?: (state: HubViewState) => void;
}

const DIFFICULTY_RANK: Record<string, number> = {
  Dễ: 1,
  Vừa: 2,
  Khó: 3,
  'Thử thách': 3,
  'Cao thủ': 4,
};

interface OriginalCardSpec {
  id: OriginalPhysicsGameId;
  order: number;
  code: string;
  genre: string;
  difficulty: 'Dễ' | 'Vừa' | 'Khó';
  title: string;
  blurb: string;
  cta: string;
  bestScore: number;
  secondaryStat: string;
  accentHex: string;
  surfaceHex: string;
  surfaceClass: string;
  borderClass: string;
  titleClass: string;
  mutedClass: string;
  dividerClass: string;
  trophyClass: string;
  buttonClass: string;
  artBorderClass: string;
}

export function ArcadeHub({
  records,
  muted,
  onToggleMute,
  onSelectGame,
  onBackupRestored,
  initialViewState,
  onViewStateChange,
}: ArcadeHubProps) {
  const [activeCategory, setActiveCategory] = useState<HubCategoryFilter>(
    initialViewState?.activeCategory ?? 'all',
  );
  const [sortMode, setSortMode] = useState<HubSortMode>(
    initialViewState?.sortMode ?? 'default',
  );
  const [query, setQuery] = useState(initialViewState?.query ?? '');
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteGames());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentGames());
  const [guideOpen, setGuideOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const scrollTopRef = useRef<number>(initialViewState?.scrollTop ?? 0);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const handleToggleFavorite = (gameId: string) => {
    setFavorites(toggleFavoriteGame(gameId));
  };

  const handleCloseGuide = useCallback(() => setGuideOpen(false), []);

  // Restore scroll position when returning to Hub
  useEffect(() => {
    const el = mainScrollRef.current;
    if (el && scrollTopRef.current > 0) {
      el.scrollTop = scrollTopRef.current;
    }
  }, []);

  // Keep parent view state in sync
  useEffect(() => {
    onViewStateChange?.({
      activeCategory,
      sortMode,
      query,
      scrollTop: scrollTopRef.current,
    });
  }, [activeCategory, sortMode, query, onViewStateChange]);

  const handleMainScroll = useCallback(() => {
    if (!mainScrollRef.current) return;
    scrollTopRef.current = mainScrollRef.current.scrollTop;
    onViewStateChange?.({
      activeCategory,
      sortMode,
      query,
      scrollTop: scrollTopRef.current,
    });
  }, [activeCategory, sortMode, query, onViewStateChange]);

  useEffect(() => {
    const keyMap: Record<string, OriginalPhysicsGameId> = {
      Digit1: 'lantern',
      Digit2: 'suika',
      Digit3: 'stones',
      Digit4: 'koi',
      Digit5: 'kite',
      Digit6: 'slingshot',
      Digit7: 'bridge',
      Digit8: 'labyrinth',
      Digit9: 'gears',
      Digit0: 'fireworks',
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || guideOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === '/' && !inInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.code === 'Escape' && inInput) {
        if (targetEl === searchInputRef.current) {
          setQuery('');
        }
        targetEl?.blur();
        return;
      }

      if (inInput) return;

      if (e.key === '?' || e.code === 'KeyH') {
        e.preventDefault();
        setGuideOpen(true);
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        onToggleMute();
        return;
      }
      const target = keyMap[e.code];
      if (target) {
        e.preventDefault();
        onSelectGame(target);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen, onSelectGame, onToggleMute]);

  const suikaTopFruit = FRUITS[records.suika.bestTier] ?? FRUITS[0];

  const originalCards: OriginalCardSpec[] = useMemo(
    () => [
      {
        id: 'lantern',
        order: 1,
        code: '01',
        genre: 'Vật lý · Bắn bi dội',
        difficulty: 'Vừa',
        title: 'Đèn Lồng Rừng Tre',
        blurb: 'Bắn bi dội thắp sáng đèn hoa sen qua 5 khu vườn đêm trăng.',
        cta: 'Chơi Đèn Lồng',
        bestScore: records.lantern.bestScore,
        secondaryStat: `Màn ${Math.max(1, records.lantern.bestStage)}/${STAGES.length}`,
        accentHex: '#F5AA33',
        surfaceHex: '#132330',
        surfaceClass: 'bg-[#132330]',
        borderClass: 'border-[#2D4D62] hover:border-[#F5AA33]',
        titleClass: 'text-[#F6F1E5]',
        mutedClass: 'text-[#A6C0D0]',
        dividerClass: 'border-[#223B4D]',
        trophyClass: 'text-[#F2BE5A]',
        buttonClass: 'bg-[#F5AA33] hover:bg-[#E59922] text-[#101D26]',
        artBorderClass: 'border-[#274659]',
      },
      {
        id: 'suika',
        order: 2,
        code: '02',
        genre: 'Vật lý · Ghép trái cây',
        difficulty: 'Dễ',
        title: 'Vườn Dưa Hấu',
        blurb: 'Thả và ghép 11 loại quả nảy mềm tạo Dưa Hấu khổng lồ.',
        cta: 'Chơi Dưa Hấu',
        bestScore: records.suika.bestScore,
        secondaryStat: suikaTopFruit.name,
        accentHex: '#256D43',
        surfaceHex: '#FCF8F1',
        surfaceClass: 'bg-[#FCF8F1]',
        borderClass: 'border-[#CEB187] hover:border-[#256D43]',
        titleClass: 'text-[#2C1E14]',
        mutedClass: 'text-[#5C4735]',
        dividerClass: 'border-[#DFCBAF]',
        trophyClass: 'text-[#824A0B]',
        buttonClass: 'bg-[#256D43] hover:bg-[#1D5836] text-white',
        artBorderClass: 'border-[#D4B890]',
      },
      {
        id: 'stones',
        order: 3,
        code: '03',
        genre: 'Vật lý · Con lắc',
        difficulty: 'Vừa',
        title: 'Tháp Đá Cân Bằng',
        blurb: 'Canh dây lắc thả đá cuội vượt gió sớm, xếp tháp đá vững chãi.',
        cta: 'Chơi Tháp Đá',
        bestScore: records.stones.bestScore,
        secondaryStat: records.stones.bestHeight > 0 ? `${records.stones.bestHeight} tầng` : 'Phím [3]',
        accentHex: '#B83D2C',
        surfaceHex: '#EEF3F0',
        surfaceClass: 'bg-[#EEF3F0]',
        borderClass: 'border-[#ADC3BC] hover:border-[#B83D2C]',
        titleClass: 'text-[#1E2D33]',
        mutedClass: 'text-[#43585F]',
        dividerClass: 'border-[#C2D3CD]',
        trophyClass: 'text-[#7F470B]',
        buttonClass: 'bg-[#B33B2A] hover:bg-[#993021] text-white',
        artBorderClass: 'border-[#B2C6BF]',
      },
      {
        id: 'koi',
        order: 4,
        code: '04',
        genre: 'Vật lý · Bida hồ nước',
        difficulty: 'Vừa',
        title: 'Hồ Cá Koi Đẩy Bóng',
        blurb: 'Kéo phóng cá Koi đụng ngọc sen vào hố đá với tia ngắm quỹ đạo.',
        cta: 'Chơi Hồ Cá Koi',
        bestScore: records.koi.bestScore,
        secondaryStat: `Vòng ${Math.max(1, records.koi.bestRound)}`,
        accentHex: '#F25C3B',
        surfaceHex: '#0F2F2E',
        surfaceClass: 'bg-[#0F2F2E]',
        borderClass: 'border-[#25625D] hover:border-[#F25C3B]',
        titleClass: 'text-[#F0FAF7]',
        mutedClass: 'text-[#9CD0C8]',
        dividerClass: 'border-[#1E4F4C]',
        trophyClass: 'text-[#F5B82E]',
        buttonClass: 'bg-[#F25C3B] hover:bg-[#E04F2E] text-[#140B08]',
        artBorderClass: 'border-[#245C58]',
      },
      {
        id: 'kite',
        order: 5,
        code: '05',
        genre: 'Vật lý · Khí động lực',
        difficulty: 'Vừa',
        title: 'Cánh Diều Lướt Gió',
        blurb: 'Giữ dây đón luồng khí nóng gom chuông gió vàng vượt mây dông.',
        cta: 'Chơi Cánh Diều',
        bestScore: records.kite.bestScore,
        secondaryStat: records.kite.bestDistance > 0 ? `${records.kite.bestDistance}m` : 'Phím [5]',
        accentHex: '#B83D2B',
        surfaceHex: '#F2F9FD',
        surfaceClass: 'bg-[#F2F9FD]',
        borderClass: 'border-[#9CC3DC] hover:border-[#B83D2B]',
        titleClass: 'text-[#1C3242]',
        mutedClass: 'text-[#3F5D70]',
        dividerClass: 'border-[#C4DFEF]',
        trophyClass: 'text-[#82470A]',
        buttonClass: 'bg-[#B83D2B] hover:bg-[#9E3222] text-white',
        artBorderClass: 'border-[#A2C7DF]',
      },
      {
        id: 'slingshot',
        order: 6,
        code: '06',
        genre: 'Vật lý · Quỹ đạo',
        difficulty: 'Khó',
        title: 'Súng Ná Gốm Sứ',
        blurb: 'Kéo ná bắn đá đánh sập tháp gỗ domino và làm vỡ bình vàng.',
        cta: 'Chơi Súng Ná',
        bestScore: records.slingshot.bestScore,
        secondaryStat: `Màn ${Math.max(1, records.slingshot.bestStage)}`,
        accentHex: '#AD462B',
        surfaceHex: '#FDF2E5',
        surfaceClass: 'bg-[#FDF2E5]',
        borderClass: 'border-[#CF9B71] hover:border-[#AD462B]',
        titleClass: 'text-[#351F14]',
        mutedClass: 'text-[#623D2A]',
        dividerClass: 'border-[#E2C2A1]',
        trophyClass: 'text-[#80480B]',
        buttonClass: 'bg-[#AD462B] hover:bg-[#943A22] text-white',
        artBorderClass: 'border-[#CF9B71]',
      },
      {
        id: 'bridge',
        order: 7,
        code: '07',
        genre: 'Vật lý · Đàn hồi',
        difficulty: 'Vừa',
        title: 'Cầu Tre Nhịp Dẻo',
        blurb: 'Hất ngọc bích vào giỏ cao, né đá đen nguyền rủa rơi bất ngờ.',
        cta: 'Chơi Cầu Tre',
        bestScore: records.bridge.bestScore,
        secondaryStat: records.bridge.bestCombo > 0 ? `Combo ×${records.bridge.bestCombo}` : 'Phím [7]',
        accentHex: '#4E6B2C',
        surfaceHex: '#FBF5E8',
        surfaceClass: 'bg-[#FBF5E8]',
        borderClass: 'border-[#C6AE82] hover:border-[#4E6B2C]',
        titleClass: 'text-[#2E2A1E]',
        mutedClass: 'text-[#5A513B]',
        dividerClass: 'border-[#DFCCAA]',
        trophyClass: 'text-[#7D4B0A]',
        buttonClass: 'bg-[#4E6B2C] hover:bg-[#3F5723] text-white',
        artBorderClass: 'border-[#C6AE82]',
      },
      {
        id: 'labyrinth',
        order: 8,
        code: '08',
        genre: 'Vật lý · Trọng lực',
        difficulty: 'Khó',
        title: 'Mê Cung Nghiêng Bi',
        blurb: 'Nghiêng bàn gỗ óc chó dẫn bi thép qua hố tối trước khi hết 28s.',
        cta: 'Chơi Mê Cung',
        bestScore: records.labyrinth.bestScore,
        secondaryStat: `Màn ${Math.max(1, records.labyrinth.bestStage)}`,
        accentHex: '#D99B30',
        surfaceHex: '#3B281C',
        surfaceClass: 'bg-[#3B281C]',
        borderClass: 'border-[#61442F] hover:border-[#EAB64D]',
        titleClass: 'text-[#FFF7EA]',
        mutedClass: 'text-[#D4BFA8]',
        dividerClass: 'border-[#543A28]',
        trophyClass: 'text-[#F0BE59]',
        buttonClass: 'bg-[#D99B30] hover:bg-[#C28722] text-[#24160D]',
        artBorderClass: 'border-[#6E4D36]',
      },
      {
        id: 'gears',
        order: 9,
        code: '09',
        genre: 'Vật lý · Bánh răng',
        difficulty: 'Vừa',
        title: 'Bánh Răng Đồng Hồ',
        blurb: 'Đảo chiều 5 bánh răng đồng dẫn bi bạc và vàng vào ống chuông.',
        cta: 'Chơi Bánh Răng',
        bestScore: records.gears.bestScore,
        secondaryStat: records.gears.bestDelivered > 0 ? `${records.gears.bestDelivered} bi` : 'Phím [9]',
        accentHex: '#D9A13B',
        surfaceHex: '#1D2636',
        surfaceClass: 'bg-[#1D2636]',
        borderClass: 'border-[#32415A] hover:border-[#F2C96B]',
        titleClass: 'text-[#FFF8E8]',
        mutedClass: 'text-[#A8B7CC]',
        dividerClass: 'border-[#2E3C54]',
        trophyClass: 'text-[#F2C96B]',
        buttonClass: 'bg-[#D9A13B] hover:bg-[#C28D2D] text-[#141A24]',
        artBorderClass: 'border-[#3B4C69]',
      },
      {
        id: 'fireworks',
        order: 10,
        code: '10',
        genre: 'Vật lý · Dây chuyền',
        difficulty: 'Dễ',
        title: 'Pháo Hoa Đêm Rằm',
        blurb: 'Bắn pháo cối parabol kích sóng nổ dây chuyền vượt chỉ tiêu mỗi đợt.',
        cta: 'Chơi Pháo Hoa',
        bestScore: records.fireworks.bestScore,
        secondaryStat: `Đợt ${Math.max(1, records.fireworks.bestWave)}`,
        accentHex: '#FFD166',
        surfaceHex: '#151E3F',
        surfaceClass: 'bg-[#151E3F]',
        borderClass: 'border-[#2D3C75] hover:border-[#FFD166]',
        titleClass: 'text-[#FFFDF5]',
        mutedClass: 'text-[#A8B6E0]',
        dividerClass: 'border-[#263466]',
        trophyClass: 'text-[#FFD166]',
        buttonClass: 'bg-[#FFD166] hover:bg-[#F2C04E] text-[#0D1226]',
        artBorderClass: 'border-[#354685]',
      },
    ],
    [records, suikaTopFruit.name],
  );

  // Player progress summary across all 70 games
  const progressSummary = useMemo(() => {
    let playedCount = 0;
    let medalCount = 0;
    let totalScore = 0;
    for (const c of originalCards) {
      if (c.bestScore > 0) playedCount++;
      if (getMedalTier(c.bestScore) !== 'none') medalCount++;
      totalScore += c.bestScore;
    }
    for (const g of PACK30_GAMES) {
      const rec = records.pack30[g.id];
      const best = rec?.bestScore ?? 0;
      if (best > 0 || (rec?.plays ?? 0) > 0) playedCount++;
      if (getMedalTier(best) !== 'none') medalCount++;
      totalScore += best;
    }
    return { playedCount, medalCount, totalScore };
  }, [originalCards, records.pack30]);

  // Resolve recently played metadata for quick-resume strip
  const recentEntries = useMemo(() => {
    const origMap = new Map(
      originalCards.map((c) => [c.id, { id: c.id, title: c.title, accentHex: c.accentHex }]),
    );
    const packMap = new Map(
      PACK30_GAMES.map((g) => [g.id, { id: g.id, title: g.title, accentHex: g.accentHex }]),
    );
    return recentIds
      .map((id) => origMap.get(id as OriginalPhysicsGameId) ?? packMap.get(id))
      .filter((item): item is { id: string; title: string; accentHex: string } => Boolean(item));
  }, [originalCards, recentIds]);

  const normalizedQuery = useMemo(() => normalizeViText(query), [query]);

  const visibleOriginals = useMemo(() => {
    const allowCategory =
      activeCategory === 'all' || activeCategory === 'physics' || activeCategory === 'favorites';
    if (!allowCategory) return [];

    const filtered = originalCards.filter((c) => {
      if (activeCategory === 'favorites' && !favoriteSet.has(c.id)) return false;
      if (!normalizedQuery) return true;
      const haystack = normalizeViText(
        `#${c.code} ${c.code} ${c.order} ${c.id} ${c.title} ${c.genre} ${c.blurb} ${c.difficulty}`,
      );
      return haystack.includes(normalizedQuery);
    });

    if (sortMode === 'unmedaled') {
      return [...filtered].sort((a, b) => {
        const aMed = getMedalTier(a.bestScore) !== 'none' ? 1 : 0;
        const bMed = getMedalTier(b.bestScore) !== 'none' ? 1 : 0;
        return aMed - bMed || a.bestScore - b.bestScore || a.order - b.order;
      });
    }
    if (sortMode === 'bestScore') {
      return [...filtered].sort((a, b) => b.bestScore - a.bestScore || a.order - b.order);
    }
    if (sortMode === 'difficulty') {
      return [...filtered].sort(
        (a, b) =>
          (DIFFICULTY_RANK[b.difficulty] ?? 2) - (DIFFICULTY_RANK[a.difficulty] ?? 2) ||
          a.order - b.order,
      );
    }
    return filtered;
  }, [activeCategory, favoriteSet, normalizedQuery, originalCards, sortMode]);

  const visiblePack30 = useMemo(() => {
    if (activeCategory === 'physics') return [];

    const filtered = PACK30_GAMES.filter((g) => {
      if (activeCategory === 'favorites' && !favoriteSet.has(g.id)) return false;
      if (activeCategory !== 'all' && activeCategory !== 'favorites' && g.category !== activeCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      const displayNum = String(g.number + 10).padStart(2, '0');
      const haystack = normalizeViText(
        `#${displayNum} ${displayNum} ma #${displayNum} ${g.id} ${g.title} ${g.categoryLabel} ${g.rule5s} ${g.twist} ${g.difficulty}`,
      );
      return haystack.includes(normalizedQuery);
    });

    if (sortMode === 'unmedaled') {
      return [...filtered].sort((a: Pack30GameDef<any>, b: Pack30GameDef<any>) => {
        const bestA = records.pack30[a.id]?.bestScore ?? 0;
        const bestB = records.pack30[b.id]?.bestScore ?? 0;
        const aMed = getMedalTier(bestA) !== 'none' ? 1 : 0;
        const bMed = getMedalTier(bestB) !== 'none' ? 1 : 0;
        return aMed - bMed || bestA - bestB || a.number - b.number;
      });
    }
    if (sortMode === 'bestScore') {
      return [...filtered].sort(
        (a: Pack30GameDef<any>, b: Pack30GameDef<any>) =>
          (records.pack30[b.id]?.bestScore ?? 0) - (records.pack30[a.id]?.bestScore ?? 0) ||
          a.number - b.number,
      );
    }
    if (sortMode === 'difficulty') {
      return [...filtered].sort(
        (a, b) =>
          (DIFFICULTY_RANK[b.difficulty] ?? 2) - (DIFFICULTY_RANK[a.difficulty] ?? 2) ||
          a.number - b.number,
      );
    }
    return filtered;
  }, [activeCategory, favoriteSet, normalizedQuery, records.pack30, sortMode]);

  const totalVisible = visibleOriginals.length + visiblePack30.length;
  const todayKey = getDailyDateKey();

  const spotlight = useMemo(() => {
    const pair = getDailySpotlightPair(todayKey);
    const phys = originalCards.find((c) => c.id === pair.physicsId) ?? originalCards[0];
    const pack = getPack30Game(pair.pack30Id) ?? PACK30_GAMES[0];
    return { phys, pack };
  }, [originalCards, todayKey]);

  const handleLaunchRandom = () => {
    const pool: PlayableGameId[] = [
      ...visibleOriginals.map((c) => c.id),
      ...visiblePack30.map((g) => g.id),
    ];
    const source =
      pool.length > 0
        ? pool
        : [...originalCards.map((c) => c.id), ...PACK30_GAMES.map((g) => g.id)];
    const pick = source[Math.floor(Math.random() * source.length)];
    if (pick) onSelectGame(pick);
  };

  const totalGameCount = originalCards.length + PACK30_GAMES.length;
  const masterySummary = useMemo(
    () =>
      computeArcadeMasterySummary([
        ...originalCards.map((c) => ({ id: c.id, bestScore: c.bestScore })),
        ...PACK30_GAMES.map((g) => ({ id: g.id, bestScore: records.pack30[g.id]?.bestScore ?? 0 })),
      ]),
    [originalCards, records.pack30],
  );

  useEffect(() => {
    const onHubKeyDown = (ev: globalThis.KeyboardEvent) => {
      if (guideOpen) return;
      const target = ev.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (ev.key === '/' && !inInput && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (ev.key === 'Escape' && (query || activeCategory !== 'all')) {
        ev.preventDefault();
        setQuery('');
        setActiveCategory('all');
        searchInputRef.current?.blur();
        return;
      }
      if ((ev.key === 'r' || ev.key === 'R') && !inInput && !ev.ctrlKey && !ev.metaKey) {
        ev.preventDefault();
        handleLaunchRandom();
      }
    };
    window.addEventListener('keydown', onHubKeyDown);
    return () => window.removeEventListener('keydown', onHubKeyDown);
  });

  const filterTabs: { id: HubCategoryFilter; label: string; count: number }[] = [
    { id: 'all', label: 'Tất cả', count: totalGameCount },
    { id: 'favorites', label: 'Yêu thích', count: favorites.length },
    { id: 'physics', label: 'Vật lý 2D', count: originalCards.length },
    ...PACK30_CATEGORY_META,
  ];

  const isFiltered = Boolean(normalizedQuery) || activeCategory !== 'all';

  return (
    <main
      ref={mainScrollRef}
      onScroll={handleMainScroll}
      className="h-dvh w-full overflow-y-auto overflow-x-hidden pavilion-bg flex flex-col safe-px safe-pt safe-pb sm:px-6 sm:py-5 lg:px-8 lg:py-6"
    >
      {/* Header */}
      <header className="w-full max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl sm:text-3xl font-extrabold text-[#F6F1E5] tracking-tight leading-tight">
              Khu Vườn Vật Lý · {totalGameCount} Trò Chơi Offline
            </h1>
            <span className="px-2 py-0.5 rounded-md bg-[#162B3A] border border-[#32546B] text-[11px] font-mono font-semibold text-[#F5C562] tabular-nums">
              v{ARCADE_COLLECTION_VERSION} · {masterySummary.goldOrHigherCount} Vàng+
            </span>
          </div>
          <p className="text-xs sm:text-sm font-medium text-[#A8C0D0] mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
            <span>
              Đã chơi <strong className="text-[#F6F1E5]">{progressSummary.playedCount}</strong>/
              {totalGameCount}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#F5C562] font-semibold">
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              Huy chương: {progressSummary.medalCount}/{totalGameCount}
            </span>
            <span aria-hidden="true">·</span>
            <span>Tổng kỷ lục: {progressSummary.totalScore.toLocaleString('vi-VN')}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#9BB5C6] absolute left-3 pointer-events-none" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên hoặc mã #01–#70..."
              aria-label="Tìm trò chơi"
              className="min-h-[42px] w-[184px] sm:w-[238px] pl-8 pr-9 rounded-xl bg-[#13222E] border border-[#32546B] text-[#F6F1E5] placeholder-[#8DA8B9] text-xs font-medium focus:border-[#F5AA33]"
            />
            {query && (
              <button
                type="button"
                aria-label="Xóa tìm kiếm"
                onClick={() => setQuery('')}
                className="touch-target absolute right-1 w-8 h-8 rounded-lg flex items-center justify-center text-[#A8C0D0] hover:text-[#F6F1E5] hover:bg-[#1E3547] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </label>

          <button
            type="button"
            onClick={handleLaunchRandom}
            data-testid="random-game-btn"
            className="shrink-0 min-h-[42px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#162B3A] hover:bg-[#1F3A4E] border border-[#3B5F78] text-[#F6F1E5] text-xs font-bold transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5 text-[#F5AA33]" aria-hidden="true" />
            <span>Ngẫu nhiên</span>
          </button>

          <button
            type="button"
            data-testid="open-guide-btn"
            aria-label="Mở hướng dẫn và sao lưu tiến trình"
            onClick={() => setGuideOpen(true)}
            className="shrink-0 min-h-[42px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#152533] hover:bg-[#1D3345] border border-[#305166] text-[#F1ECE0] text-xs font-semibold transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#F5AA33]" aria-hidden="true" />
            <span className="hidden sm:inline">Hướng dẫn</span>
          </button>

          <button
            type="button"
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            aria-pressed={!muted}
            onClick={onToggleMute}
            className="shrink-0 min-h-[42px] px-3 sm:px-3.5 inline-flex items-center gap-2 rounded-xl bg-[#152533] hover:bg-[#1D3345] border border-[#305166] text-[#F1ECE0] text-xs font-semibold transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#95AEC0]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#5CE6A5]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{muted ? 'Tắt tiếng' : 'Âm thanh'}</span>
          </button>
        </div>
      </header>

      {/* Category Filter Bar + Sort Control */}
      <div className="w-full max-w-[1380px] mx-auto mt-3.5 pb-2.5 border-b border-[#243E50] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
        <nav
          aria-label="Lọc theo thể loại"
          className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1.5 min-w-0 no-scrollbar pb-0.5 sm:pb-0"
        >
          {filterTabs.map((tab) => {
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-filter-tab={tab.id}
                aria-pressed={active}
                onClick={() => setActiveCategory(tab.id)}
                className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1 shrink-0 ${
                  active
                    ? 'bg-[#F5AA33]/18 border-[#F5AA33] text-[#F9D37E] shadow-[inset_0_-2px_0_#F5AA33]'
                    : 'bg-[#132330] border-[#2A475C] text-[#C6D9E6] hover:border-[#4D748E] hover:text-[#F6F1E5]'
                }`}
              >
                {tab.id === 'favorites' && (
                  <Star
                    className={`w-3.5 h-3.5 ${active ? 'fill-current text-[#F5AA33]' : 'text-[#F5AA33]'}`}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {tab.label} ({tab.count})
                </span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span
            aria-live="polite"
            className="text-[11px] font-semibold text-[#A4BCCB] tabular-nums sm:hidden"
          >
            {isFiltered ? `Hiển thị ${totalVisible}/${totalGameCount}` : `${totalGameCount} trò chơi`}
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A8C0D0] shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#9BB5C6]" aria-hidden="true" />
            <span className="hidden sm:inline">Sắp xếp:</span>
            <select
              aria-label="Sắp xếp danh sách trò chơi"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as HubSortMode)}
              className="min-h-[38px] px-2.5 rounded-lg bg-[#132330] border border-[#2D4D62] text-[#F1ECE0] text-xs font-bold cursor-pointer focus:border-[#F5AA33]"
            >
              <option value="default">Mặc định</option>
              <option value="unmedaled">Chưa có huy chương</option>
              <option value="bestScore">Kỷ lục cao</option>
              <option value="difficulty">Độ khó giảm dần</option>
            </select>
          </label>
        </div>
      </div>

      {/* Screen-reader & desktop live result summary when filtering */}
      {isFiltered && (
        <div
          aria-live="polite"
          className="w-full max-w-[1380px] mx-auto pt-2.5 flex items-center justify-between gap-2 text-xs text-[#A8C0D0] shrink-0"
        >
          <span>
            Tìm thấy <strong className="text-[#F6F1E5] tabular-nums">{totalVisible}</strong> trò chơi
            {normalizedQuery ? ` cho “${query}”` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveCategory('all');
            }}
            className="text-xs font-bold text-[#F5C562] hover:underline cursor-pointer"
          >
            Xóa bộ lọc
          </button>
        </div>
      )}

      {/* Compact Daily Spotlight Strip (only in unfiltered 'all' view) */}
      {!normalizedQuery && activeCategory === 'all' && (
        <section
          aria-label="Đề cử hôm nay"
          data-testid="daily-spotlight-strip"
          className="w-full max-w-[1380px] mx-auto pt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 shrink-0"
        >
          {/* Physics Spotlight */}
          <div
            data-spotlight-card={spotlight.phys.id}
            className="rounded-xl bg-[#12222F] border border-[#2D4D62] px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-[var(--shadow-card)]"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#7DD3FC] uppercase tracking-wider">
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tiêu điểm Vật lý · #{spotlight.phys.code}</span>
              </div>
              <div className="font-display text-sm sm:text-base font-extrabold text-[#F6F1E5] truncate mt-0.5">
                {spotlight.phys.title}
              </div>
            </div>
            <button
              type="button"
              data-spotlight-launch={spotlight.phys.id}
              onClick={() => onSelectGame(spotlight.phys.id)}
              style={{
                backgroundColor: spotlight.phys.accentHex,
                color: getContrastTextHex(spotlight.phys.accentHex),
              }}
              className="min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-[opacity,transform] hover:opacity-92 active:scale-[0.97]"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Chơi ngay</span>
            </button>
          </div>

          {/* Pack30 Daily Challenge Spotlight */}
          <div
            data-spotlight-card={spotlight.pack.id}
            className="rounded-xl bg-[#12222F] border border-[#315268] px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-[var(--shadow-card)]"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#F5C562] uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Thử thách ngày {todayKey} · #{String(spotlight.pack.number + 10).padStart(2, '0')}
                </span>
              </div>
              <div className="font-display text-sm sm:text-base font-extrabold text-[#F6F1E5] truncate mt-0.5">
                {spotlight.pack.title}
              </div>
            </div>
            <button
              type="button"
              data-spotlight-launch={spotlight.pack.id}
              onClick={() => onSelectGame(spotlight.pack.id, { daily: true })}
              style={{
                backgroundColor: spotlight.pack.accentHex,
                color: getContrastTextHex(spotlight.pack.accentHex),
              }}
              className="min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-[opacity,transform] hover:opacity-92 active:scale-[0.97]"
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đấu Seed ngày</span>
            </button>
          </div>
        </section>
      )}

      {/* Compact Recently Played Strip (only shown after player launches at least 1 game) */}
      {recentEntries.length > 0 && !normalizedQuery && activeCategory === 'all' && (
        <section
          aria-label="Chơi gần đây"
          className="w-full max-w-[1380px] mx-auto pt-2.5 flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-2 no-scrollbar shrink-0"
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9BB5C6] uppercase tracking-wider shrink-0">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            Gần đây:
          </span>
          {recentEntries.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectGame(item.id)}
              className="min-h-[36px] px-3 rounded-lg bg-[#132330] hover:bg-[#1A3143] border border-[#2A475C] text-[#F1ECE0] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors active:scale-[0.98]"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: item.accentHex }}
                aria-hidden="true"
              />
              <span>{item.title}</span>
            </button>
          ))}
        </section>
      )}

      {/* 70-Game Showcase Grid */}
      <section
        aria-label={`Danh sách ${totalVisible} trò chơi`}
        className="w-full max-w-[1380px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5 items-stretch py-4"
      >
        {/* 10 Handcrafted Physics Pavilion Originals */}
        {visibleOriginals.map((card) => {
          const isFav = favoriteSet.has(card.id);
          return (
            <article
              key={card.id}
              data-game-card={card.id}
              className={`hub-game-card flex flex-col justify-between rounded-2xl border shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 p-3.5 ${card.surfaceClass} ${card.borderClass}`}
            >
              <div>
                <div
                  className={`relative w-full h-[108px] rounded-xl overflow-hidden border ${card.artBorderClass}`}
                >
                  <GamePreviewArt id={card.id} />
                  <button
                    type="button"
                    aria-label={isFav ? `Bỏ yêu thích ${card.title}` : `Yêu thích ${card.title}`}
                    aria-pressed={isFav}
                    data-fav-toggle={card.id}
                    onClick={() => handleToggleFavorite(card.id)}
                    className="touch-target absolute top-1.5 right-1.5 w-9 h-9 rounded-lg bg-[#0B1620]/82 hover:bg-[#0B1620]/95 border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        isFav ? 'text-[#F5AA33] fill-[#F5AA33]' : 'text-[#E1ECF4]'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="mt-2.5">
                  <div className={`text-[11px] font-semibold ${card.mutedClass}`}>
                    {card.code} · {card.genre} · {card.difficulty}
                  </div>
                  <h2
                    className={`font-display text-base font-extrabold tracking-tight leading-snug mt-0.5 ${card.titleClass}`}
                  >
                    {card.title}
                  </h2>
                  <p className={`mt-1 text-xs font-medium leading-relaxed ${card.mutedClass}`}>
                    {card.blurb}
                  </p>
                </div>
              </div>

              <div className={`mt-3 pt-2.5 border-t flex flex-col gap-2 ${card.dividerClass}`}>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 font-bold tabular-nums truncate ${card.trophyClass}`}
                  >
                    <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      {card.bestScore > 0 ? card.bestScore.toLocaleString('vi-VN') : 'Mới'}
                    </span>
                    {getMedalTier(card.bestScore) !== 'none' && (
                      <span
                        className="inline-flex items-center gap-0.5 ml-1 font-extrabold"
                        style={{
                          color: ensureReadableTextHex(
                            MEDAL_META_MAP[getMedalTier(card.bestScore)].color,
                            card.surfaceHex,
                          ),
                        }}
                      >
                        · {MEDAL_META_MAP[getMedalTier(card.bestScore)].label}
                      </span>
                    )}
                  </span>
                  <span className={`font-semibold tabular-nums shrink-0 ${card.mutedClass}`}>
                    {card.secondaryStat}
                  </span>
                </div>

                <button
                  type="button"
                  data-start={card.id === 'lantern' ? 'true' : undefined}
                  data-game-launch={card.id}
                  onClick={() => onSelectGame(card.id)}
                  className={`w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl font-extrabold text-xs px-3 py-2 transition-[background-color,transform] active:scale-[0.98] cursor-pointer whitespace-nowrap ${card.buttonClass}`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>{card.cta}</span>
                </button>
              </div>
            </article>
          );
        })}

        {/* 60 Twist-Driven Master Arcade Games */}
        {visiblePack30.map((g) => {
          const rec = records.pack30[g.id];
          const best = rec?.bestScore ?? 0;
          const displayNum = String(g.number + 10).padStart(2, '0');
          const isFav = favoriteSet.has(g.id);
          const ctaTextHex = getContrastTextHex(g.accentHex);
          const cardMutedHex = ensureReadableTextHex(g.mutedHex, g.surfaceHex);
          const cardAccentTextHex = ensureReadableTextHex(g.accentHex, g.surfaceHex);
          const cardMedalHex = ensureReadableTextHex(
            MEDAL_META_MAP[getMedalTier(best)].color,
            g.surfaceHex,
          );

          return (
            <article
              key={g.id}
              data-game-card={g.id}
              className="hub-game-card flex flex-col justify-between rounded-2xl border shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 p-3.5"
              style={{
                backgroundColor: g.surfaceHex,
                borderColor: g.borderHex,
                color: g.textHex,
              }}
            >
              <div>
                <div
                  className="relative w-full h-[108px] rounded-xl overflow-hidden border"
                  style={{ borderColor: g.borderHex }}
                >
                  <Pack30PreviewArt
                    category={g.category}
                    number={g.number}
                    bgHex={g.bgHex}
                    accentHex={g.accentHex}
                    theme={g.theme}
                  />
                  <button
                    type="button"
                    aria-label={isFav ? `Bỏ yêu thích ${g.title}` : `Yêu thích ${g.title}`}
                    aria-pressed={isFav}
                    data-fav-toggle={g.id}
                    onClick={() => handleToggleFavorite(g.id)}
                    className="touch-target absolute top-1.5 right-1.5 w-9 h-9 rounded-lg bg-[#0B1620]/82 hover:bg-[#0B1620]/95 border border-white/20 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        isFav ? 'text-[#F5AA33] fill-[#F5AA33]' : 'text-[#E1ECF4]'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="mt-2.5">
                  <div className="text-[11px] font-semibold" style={{ color: cardMutedHex }}>
                    {displayNum} · {g.categoryLabel} · {g.difficulty}
                  </div>
                  <h2 className="font-display text-base font-extrabold tracking-tight leading-snug mt-0.5">
                    {g.title}
                  </h2>
                  <p
                    className="mt-1 text-xs font-medium leading-relaxed line-clamp-2"
                    style={{ color: cardMutedHex }}
                  >
                    {g.twist}
                  </p>
                </div>
              </div>

              <div
                className="mt-3 pt-2.5 border-t flex flex-col gap-2"
                style={{ borderColor: g.borderHex }}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className="inline-flex items-center gap-1 font-bold tabular-nums truncate"
                    style={{ color: cardAccentTextHex }}
                  >
                    <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{best > 0 ? best.toLocaleString('vi-VN') : 'Mới'}</span>
                    {getMedalTier(best) !== 'none' && (
                      <span
                        className="inline-flex items-center gap-0.5 ml-1 font-extrabold"
                        style={{ color: cardMedalHex }}
                      >
                        · {MEDAL_META_MAP[getMedalTier(best)].label}
                      </span>
                    )}
                  </span>
                  <span className="font-semibold tabular-nums shrink-0" style={{ color: cardMutedHex }}>
                    {rec?.dailyBest ? `Ngày: ${rec.dailyBest.toLocaleString('vi-VN')}` : `Mã #${displayNum}`}
                  </span>
                </div>

                <button
                  type="button"
                  data-game-launch={g.id}
                  onClick={() => onSelectGame(g.id)}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl font-extrabold text-xs px-3 py-2 transition-[opacity,transform] hover:opacity-92 active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: g.accentHex, color: ctaTextHex }}
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Chơi ngay</span>
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {totalVisible === 0 && (
        <div className="w-full max-w-[1380px] mx-auto py-12 text-center space-y-3">
          <p className="text-sm font-semibold text-[#B4CAD8]">
            {activeCategory === 'favorites' && !normalizedQuery
              ? 'Bạn chưa đánh dấu trò chơi yêu thích nào. Nhấn biểu tượng ngôi sao trên thẻ trò chơi để lưu nhanh.'
              : `Không tìm thấy trò chơi khớp với “${query}” trong mục đang chọn.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {normalizedQuery && activeCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5AA33] hover:bg-[#E59922] text-[#0B1220] text-xs font-extrabold cursor-pointer transition-colors"
              >
                Tìm “{query}” trong Tất cả ({totalGameCount})
              </button>
            )}
            {(query || activeCategory !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCategory('all');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#162938] hover:bg-[#1E374B] border border-[#32546B] text-xs font-bold text-[#F6F1E5] cursor-pointer transition-colors"
              >
                Xem tất cả {totalGameCount} trò chơi
              </button>
            )}
          </div>
        </div>
      )}

      <footer className="w-full max-w-[1380px] mx-auto text-[11px] sm:text-xs font-medium text-[#9BB5C6] text-center shrink-0 pt-2 pb-2">
        {totalGameCount} trò chơi chạy 100% offline · Nhấn Hướng dẫn [?] để tra cứu phím tắt & sao lưu tiến trình
      </footer>

      <GuideModal
        open={guideOpen}
        totalGameCount={totalGameCount}
        onClose={handleCloseGuide}
        onRestored={(res) => {
          setFavorites(loadFavoriteGames());
          setRecentIds(loadRecentGames());
          onBackupRestored?.(res);
        }}
      />
    </main>
  );
}
