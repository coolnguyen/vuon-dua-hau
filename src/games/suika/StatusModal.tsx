import { LayoutGrid, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="suika-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#1F140B]/62 p-4"
    >
      <div className="w-full max-w-[360px] rounded-2xl bg-[#FCF8F1] border border-[#D7BC96] p-6 text-center shadow-[0_24px_56px_rgba(32,19,8,0.42)] animate-gentle-pop">
        {mode === 'gameover' && summary.watermelonUnlocked && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2D7A4D]">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Đã chinh phục Dưa Hấu!</span>
          </div>
        )}
        {mode === 'gameover' && summary.isNewBest && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#B86A14]">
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
        <p className="mt-1 text-xs font-medium text-[#725A46]">
          {mode === 'paused'
            ? 'Vườn Dưa Hấu · Nhấn Esc hoặc P để tiếp tục'
            : `Quả lớn nhất đạt được: ${bestFruit.name}`}
        </p>

        <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#F3E8D6] border border-[#E2CCA9] px-3 py-2">
          <FruitIcon tier={summary.highestTier} size={34} />
          <div className="text-left">
            <div className="text-[11px] font-semibold text-[#7A624E]">Trái lớn nhất</div>
            <div className="font-orchard text-sm font-bold text-[#2C1E14]">{bestFruit.name}</div>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#F6EFE2] border border-[#E5D3B6] py-2 px-2">
            <div className="text-[11px] font-medium text-[#7A624E]">Điểm</div>
            <div className="font-orchard text-lg font-extrabold text-[#2C1E14] tabular-nums">
              {summary.score.toLocaleString('vi-VN')}
            </div>
          </div>
          <div className="rounded-xl bg-[#F6EFE2] border border-[#E5D3B6] py-2 px-2">
            <div className="text-[11px] font-medium text-[#7A624E]">Kỷ lục</div>
            <div className="font-orchard text-lg font-extrabold text-[#9E5F12] tabular-nums">
              {summary.bestScore.toLocaleString('vi-VN')}
            </div>
          </div>
          <div className="rounded-xl bg-[#F6EFE2] border border-[#E5D3B6] py-2 px-2">
            <div className="text-[11px] font-medium text-[#7A624E]">Combo</div>
            <div className="font-orchard text-lg font-extrabold text-[#2D7A4D] tabular-nums">
              ×{Math.max(1, summary.maxCombo)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D7A4D] hover:bg-[#23613C] text-white font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Tiếp tục chơi</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D7A4D] hover:bg-[#23613C] text-white font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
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
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EFE4D2] hover:bg-[#E5D5BC] text-[#2C1E14] font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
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
              } min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EFE4D2] hover:bg-[#E5D5BC] text-[#3E2A1B] font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Chọn trò khác</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
