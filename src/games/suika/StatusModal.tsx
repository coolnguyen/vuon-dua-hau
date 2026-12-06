import { BookOpen, LayoutGrid, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { FRUITS } from './constants';
import { FruitIcon } from './FruitIcon';

export interface SuikaRunSummary {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  highestTier: number;
  mergesCount: number;
  maxCombo: number;
  watermelonUnlocked: boolean;
}

interface SuikaStatusModalProps {
  mode: 'paused' | 'gameover';
  summary: SuikaRunSummary;
  onResume: () => void;
  onRestart: () => void;
  onReturnHub: () => void;
}

export function SuikaStatusModal({
  mode,
  summary,
  onResume,
  onRestart,
  onReturnHub,
}: SuikaStatusModalProps) {
  const bestFruit = FRUITS[summary.highestTier] ?? FRUITS[0];

  return (
    <ModalDialog
      open
      labelledBy="suika-modal-title"
      theme="light"
      dismissible={mode === 'paused'}
      onRequestClose={mode === 'paused' ? onResume : undefined}
      panelClassName="w-full max-w-[368px] rounded-2xl bg-[#FCF8F1] border border-[#C7AA82] p-5 sm:p-6 text-center shadow-[0_24px_56px_rgba(32,19,8,0.4)]"
    >
      {mode === 'gameover' && summary.watermelonUnlocked && (
        <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#1F6A40]">
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Đã chinh phục Dưa Hấu!</span>
        </div>
      )}
      {mode === 'gameover' && summary.isNewBest && (
        <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#8F4E0B]">
          <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Kỷ lục mới!</span>
        </div>
      )}

      <h2
        id="suika-modal-title"
        className="font-orchard text-2xl font-extrabold text-[#2C1E14] tracking-tight"
      >
        {mode === 'paused' ? 'Đang tạm dừng' : 'Hộp đã đầy rồi!'}
      </h2>
      <p className="mt-1 text-xs font-medium text-[#5C4735]">
        {mode === 'paused'
          ? 'Vườn Dưa Hấu · Nhấn Esc hoặc P để tiếp tục'
          : `Quả lớn nhất đạt được: ${bestFruit.name}`}
      </p>

      <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#F3E8D6] border border-[#D4BA93] px-3 py-2">
        <FruitIcon tier={summary.highestTier} size={34} />
        <div className="text-left min-w-0">
          <div className="text-[11px] font-semibold text-[#5E4938]">Trái lớn nhất</div>
          <div className="font-orchard text-sm font-bold text-[#2C1E14] truncate">{bestFruit.name}</div>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-3 gap-2">
        <div className="min-w-0 rounded-xl bg-[#F6EFE2] border border-[#D8C2A0] py-2 px-2">
          <div className="text-[11px] font-semibold text-[#5E4938] truncate">Điểm</div>
          <div className="font-orchard text-base sm:text-lg font-extrabold text-[#2C1E14] tabular-nums truncate">
            {summary.score.toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="min-w-0 rounded-xl bg-[#F6EFE2] border border-[#D8C2A0] py-2 px-2">
          <div className="text-[11px] font-semibold text-[#5E4938] truncate">Kỷ lục</div>
          <div className="font-orchard text-base sm:text-lg font-extrabold text-[#8A4F0C] tabular-nums truncate">
            {summary.bestScore.toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="min-w-0 rounded-xl bg-[#F6EFE2] border border-[#D8C2A0] py-2 px-2">
          <div className="text-[11px] font-semibold text-[#5E4938] truncate">Combo</div>
          <div className="font-orchard text-base sm:text-lg font-extrabold text-[#1E6A40] tabular-nums truncate">
            ×{Math.max(1, summary.maxCombo)}
          </div>
        </div>
      </div>

      {mode === 'paused' && (
        <div className="mt-3.5 rounded-xl border border-[#D4BA93] bg-[#F3E8D6] px-3 py-2.5 text-left text-xs text-[#453425] leading-relaxed">
          <div className="mb-0.5 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5E4938]">
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cách chơi</span>
          </div>
          <p>
            Ghép 2 trái cây cùng loại để tiến hóa tới Dưa Hấu. Nhấn C để Đổi trái kế tiếp, E để Lắc hộp nhẹ giải kẹt.
          </p>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-2">
        {mode === 'paused' ? (
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#256D43] hover:bg-[#1D5836] text-white font-bold text-sm px-5 py-2.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>Tiếp tục chơi</span>
          </button>
        ) : (
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#256D43] hover:bg-[#1D5836] text-white font-bold text-sm px-5 py-2.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Chơi lại ngay</span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          {mode === 'paused' && (
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EFE4D2] hover:bg-[#E5D5BC] border border-[#CBB492] text-[#2C1E14] font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chơi lại</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReturnHub}
            className={`${
              mode === 'gameover' ? 'col-span-2' : ''
            } min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EFE4D2] hover:bg-[#E5D5BC] border border-[#CBB492] text-[#2F1F13] font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap`}
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chọn trò khác</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
