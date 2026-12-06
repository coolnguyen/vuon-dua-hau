import { ArrowRight, LayoutGrid, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { STAGES } from './constants';

export type ModalMode = 'paused' | 'stage_clear' | 'victory' | 'gameover';

export interface RunSummary {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  stageIndex: number;
  stageBonus: number;
  orbsLeft: number;
  bestShotCombo: number;
  lanternsLitInStage: number;
  lanternsTotalInStage: number;
}

interface StatusModalProps {
  mode: ModalMode;
  summary: RunSummary;
  onResume: () => void;
  onNextStage: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export function StatusModal({
  mode,
  summary,
  onResume,
  onNextStage,
  onRestart,
  onReturnTitle,
}: StatusModalProps) {
  const stageMeta = STAGES[summary.stageIndex % STAGES.length];
  const nextStageMeta = STAGES[(summary.stageIndex + 1) % STAGES.length];

  const heading =
    mode === 'paused'
      ? 'Đang tạm dừng'
      : mode === 'stage_clear'
        ? `Hoàn thành Màn ${summary.stageIndex + 1}!`
        : mode === 'victory'
          ? 'Thắp sáng trọn Đêm Hội!'
          : 'Hết bi sương rồi!';

  const subheading =
    mode === 'paused'
      ? `${stageMeta.name} · Nhấn Esc hoặc P để tiếp tục`
      : mode === 'stage_clear'
        ? `Thưởng bi dư: +${summary.stageBonus.toLocaleString('vi-VN')} điểm · Tiếp theo: ${nextStageMeta.name}`
        : mode === 'victory'
          ? 'Bạn đã chinh phục cả 5 khu vườn đèn lồng rừng tre!'
          : `Đã thắp ${summary.lanternsLitInStage}/${summary.lanternsTotalInStage} đèn hoa sen ở ${stageMeta.name}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-heading"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060E15]/78 p-4"
    >
      <div className="w-full max-w-[368px] rounded-2xl bg-[#132330] border border-[#2F4E63] p-6 text-center shadow-[0_24px_56px_rgba(2,8,14,0.72)] animate-lantern-pop">
        {mode === 'victory' && (
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#FFD166]">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Nghệ nhân Đêm Hội Hoa Đăng</span>
          </div>
        )}

        {summary.isNewBest && mode !== 'paused' && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#6BF1B0]">
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kỷ lục mới!</span>
          </div>
        )}

        <h2
          id="status-modal-heading"
          className="font-display text-2xl font-extrabold text-[#F6F1E5] tracking-tight"
        >
          {heading}
        </h2>
        <p className="mt-1.5 text-xs font-medium text-[#9EB7C7] leading-relaxed">{subheading}</p>

        {/* 3 Focused Tabular Stat Tiles */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-[#0D1A24] border border-[#243E50] px-2.5 py-2.5">
            <div className="text-[11px] font-medium text-[#8BA5B6]">Điểm</div>
            <div className="mt-0.5 font-display text-lg font-extrabold text-[#F6F1E5] tabular-nums">
              {summary.score.toLocaleString('vi-VN')}
            </div>
          </div>
          <div className="rounded-xl bg-[#0D1A24] border border-[#243E50] px-2.5 py-2.5">
            <div className="text-[11px] font-medium text-[#8BA5B6]">Kỷ lục</div>
            <div className="mt-0.5 font-display text-lg font-extrabold text-[#F5AA33] tabular-nums">
              {summary.bestScore.toLocaleString('vi-VN')}
            </div>
          </div>
          <div className="rounded-xl bg-[#0D1A24] border border-[#243E50] px-2.5 py-2.5">
            <div className="text-[11px] font-medium text-[#8BA5B6]">Chuỗi cao</div>
            <div className="mt-0.5 font-display text-lg font-extrabold text-[#6BF1B0] tabular-nums">
              ×{Math.max(1, summary.bestShotCombo)}
            </div>
          </div>
        </div>

        {/* Single Clear Primary CTA + Secondary Controls */}
        <div className="mt-5 flex flex-col gap-2.5">
          {mode === 'paused' && (
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5AA33] hover:bg-[#E59922] text-[#101D26] font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Tiếp tục chơi</span>
            </button>
          )}

          {mode === 'stage_clear' && (
            <button
              type="button"
              data-next-stage="true"
              onClick={onNextStage}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#38C98A] hover:bg-[#2DB57A] text-[#0A1A14] font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Sang Màn {summary.stageIndex + 2}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {(mode === 'gameover' || mode === 'victory') && (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5AA33] hover:bg-[#E59922] text-[#101D26] font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Chơi lại từ Màn 1</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            {mode !== 'gameover' && mode !== 'victory' && (
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B3141] hover:bg-[#233F54] border border-[#2F4E63] text-[#E9E4D8] font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chơi lại</span>
              </button>
            )}

            <button
              type="button"
              onClick={onReturnTitle}
              className={`${
                mode === 'gameover' || mode === 'victory' ? 'col-span-2' : ''
              } min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B3141] hover:bg-[#233F54] border border-[#2F4E63] text-[#C8DAE5] font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap`}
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
