import { LayoutGrid, Play, RotateCcw, Trophy } from 'lucide-react';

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stone-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#182328]/65 p-4"
    >
      <div className="w-full max-w-[360px] rounded-2xl bg-[#F4F7F5] border border-[#B8C7C3] p-6 text-center shadow-[0_24px_56px_rgba(20,32,36,0.38)] animate-gentle-pop">
        {mode === 'gameover' && summary.isNewBest && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#B86914]">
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
        <p className="mt-1 text-xs font-medium text-[#566C73]">
          {mode === 'paused'
            ? 'Tháp Đá Cân Bằng · Nhấn Esc hoặc P để tiếp tục'
            : `Bạn đã xếp vững ${summary.height} tầng đá giữa vườn thiền`}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-[#E8EFEC] border border-[#C6D5D0] py-2.5 px-2">
            <div className="text-[11px] font-medium text-[#5A7076]">Điểm</div>
            <div className="font-display text-lg font-extrabold text-[#1E2D33] tabular-nums">
              {summary.score.toLocaleString('vi-VN')}
            </div>
          </div>
          <div className="rounded-xl bg-[#E8EFEC] border border-[#C6D5D0] py-2.5 px-2">
            <div className="text-[11px] font-medium text-[#5A7076]">Số tầng</div>
            <div className="font-display text-lg font-extrabold text-[#2B6E53] tabular-nums">
              {summary.height}
            </div>
          </div>
          <div className="rounded-xl bg-[#E8EFEC] border border-[#C6D5D0] py-2.5 px-2">
            <div className="text-[11px] font-medium text-[#5A7076]">Tĩnh tâm</div>
            <div className="font-display text-lg font-extrabold text-[#B86914] tabular-nums">
              ×{Math.max(1, summary.bestStreak)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C94A38] hover:bg-[#B23D2D] text-white font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Tiếp tục chơi</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C94A38] hover:bg-[#B23D2D] text-white font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap"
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
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E2EAE6] hover:bg-[#D4E0DB] text-[#1E2D33] font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap"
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
              } min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E2EAE6] hover:bg-[#D4E0DB] text-[#283B42] font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap`}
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
