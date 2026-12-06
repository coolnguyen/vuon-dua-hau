import { ArrowRight, BookOpen, LayoutGrid, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { ModalDialog } from '../../components/ui/ModalDialog';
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
    <ModalDialog
      open
      labelledBy="status-modal-heading"
      theme="dark"
      dismissible={mode === 'paused'}
      onRequestClose={mode === 'paused' ? onResume : undefined}
      panelClassName="w-full max-w-[372px] rounded-2xl bg-[#132330] border border-[#32546B] p-5 sm:p-6 text-center shadow-[0_24px_60px_rgba(2,8,14,0.76)]"
    >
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
      <p className="mt-1.5 text-xs font-medium text-[#A9C2D1] leading-relaxed">{subheading}</p>

      {/* 3 Focused Tabular Stat Tiles */}
      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        <div className="min-w-0 rounded-xl bg-[#0D1A24] border border-[#284457] px-2 py-2.5">
          <div className="text-[11px] font-semibold text-[#9BB5C6] truncate">Điểm</div>
          <div className="mt-0.5 font-display text-base sm:text-lg font-extrabold text-[#F6F1E5] tabular-nums truncate">
            {summary.score.toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="min-w-0 rounded-xl bg-[#0D1A24] border border-[#284457] px-2 py-2.5">
          <div className="text-[11px] font-semibold text-[#9BB5C6] truncate">Kỷ lục</div>
          <div className="mt-0.5 font-display text-base sm:text-lg font-extrabold text-[#F5B544] tabular-nums truncate">
            {summary.bestScore.toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="min-w-0 rounded-xl bg-[#0D1A24] border border-[#284457] px-2 py-2.5">
          <div className="text-[11px] font-semibold text-[#9BB5C6] truncate">Chuỗi cao</div>
          <div className="mt-0.5 font-display text-base sm:text-lg font-extrabold text-[#6BF1B0] tabular-nums truncate">
            ×{Math.max(1, summary.bestShotCombo)}
          </div>
        </div>
      </div>

      {mode === 'paused' && (
        <div className="mt-3.5 rounded-xl border border-[#264255] bg-[#0D1A24] px-3 py-2.5 text-left text-xs text-[#C5D8E4] leading-relaxed">
          <div className="mb-0.5 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#95B2C4]">
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cách chơi</span>
          </div>
          <p>
            Ngắm & thả bi thắp sáng toàn bộ Hoa Sen vàng. Bấm Space giữa không trung để kích hoạt Xung Chuông Gió, hoặc Q để tách đôi bi.
          </p>
        </div>
      )}

      {/* Single Clear Primary CTA + Secondary Controls */}
      <div className="mt-5 flex flex-col gap-2.5">
        {mode === 'paused' && (
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5AA33] hover:bg-[#E59922] text-[#101D26] font-bold text-sm px-5 py-2.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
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
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#38C98A] hover:bg-[#2DB57A] text-[#0A1A14] font-bold text-sm px-5 py-2.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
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
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5AA33] hover:bg-[#E59922] text-[#101D26] font-bold text-sm px-5 py-2.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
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
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B3141] hover:bg-[#233F54] border border-[#32546B] text-[#F1ECE0] font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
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
            } min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1B3141] hover:bg-[#233F54] border border-[#32546B] text-[#D8E6EE] font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap`}
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chọn trò khác</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
