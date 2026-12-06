import { BookOpen, LayoutGrid, Play, RotateCcw, Trophy } from 'lucide-react';
import { ModalDialog } from '../../components/ui/ModalDialog';

export interface StoneRunSummary {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  height: number;
  bestHeight: number;
  bestStreak: number;
}

interface StoneStatusModalProps {
  mode: 'paused' | 'gameover';
  summary: StoneRunSummary;
  onResume: () => void;
  onRestart: () => void;
  onReturnHub: () => void;
}

export function StoneStatusModal({
  mode,
  summary,
  onResume,
  onRestart,
  onReturnHub,
}: StoneStatusModalProps) {
  return (
    <ModalDialog
      open
      labelledBy="stone-modal-title"
      theme="light"
      dismissible={mode === 'paused'}
      onRequestClose={mode === 'paused' ? onResume : undefined}
      panelClassName="w-full max-w-[368px] rounded-2xl bg-[#F4F7F5] border border-[#A5BAB4] p-5 sm:p-6 text-center shadow-[0_24px_56px_rgba(20,32,36,0.38)]"
    >
      {mode === 'gameover' && summary.isNewBest && (
        <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#8E4F0A]">
          <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Kỷ lục mới!</span>
        </div>
      )}

      <h2
        id="stone-modal-title"
        className="font-display text-2xl font-extrabold text-[#1E2D33] tracking-tight"
      >
        {mode === 'paused' ? 'Đang tạm dừng' : 'Tháp đá đã nghiêng!'}
      </h2>
      <p className="mt-1 text-xs font-medium text-[#43585F]">
        {mode === 'paused'
          ? 'Tháp Đá Cân Bằng · Nhấn Esc hoặc P để tiếp tục'
          : `Bạn đã xếp vững ${summary.height} tầng đá giữa vườn thiền`}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="min-w-0 rounded-xl bg-[#E8EFEC] border border-[#B2C6BF] py-2.5 px-2">
          <div className="text-[11px] font-semibold text-[#445960] truncate">Điểm</div>
          <div className="font-display text-base sm:text-lg font-extrabold text-[#1E2D33] tabular-nums truncate">
            {summary.score.toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="min-w-0 rounded-xl bg-[#E8EFEC] border border-[#B2C6BF] py-2.5 px-2">
          <div className="text-[11px] font-semibold text-[#445960] truncate">Số tầng</div>
          <div className="font-display text-base sm:text-lg font-extrabold text-[#1F5E45] tabular-nums truncate">
            {summary.height}
          </div>
        </div>
        <div className="min-w-0 rounded-xl bg-[#E8EFEC] border border-[#B2C6BF] py-2.5 px-2">
          <div className="text-[11px] font-semibold text-[#445960] truncate">Tĩnh tâm</div>
          <div className="font-display text-base sm:text-lg font-extrabold text-[#8E4F0A] tabular-nums truncate">
            ×{Math.max(1, summary.bestStreak)}
          </div>
        </div>
      </div>

      {mode === 'paused' && (
        <div className="mt-3.5 rounded-xl border border-[#B2C6BF] bg-[#E8EFEC] px-3 py-2.5 text-left text-xs text-[#2C3F46] leading-relaxed">
          <div className="mb-0.5 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#445960]">
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cách chơi</span>
          </div>
          <p>
            Thả viên đá đúng tâm đỉnh tháp (Space hoặc chạm) để giữ trọng tâm cân bằng. Nhấn Q dùng Lặng Gió, E dùng Phiến Rộng.
          </p>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-2">
        {mode === 'paused' ? (
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B83D2C] hover:bg-[#9E3223] text-white font-bold text-sm px-5 py-2.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>Tiếp tục chơi</span>
          </button>
        ) : (
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B83D2C] hover:bg-[#9E3223] text-white font-bold text-sm px-5 py-2.5 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Xếp tháp mới</span>
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          {mode === 'paused' && (
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#DFE9E5] hover:bg-[#D1DFDA] border border-[#AFC2BC] text-[#1E2D33] font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap"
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
            } min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#DFE9E5] hover:bg-[#D1DFDA] border border-[#AFC2BC] text-[#24363D] font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap`}
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chọn trò khác</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
