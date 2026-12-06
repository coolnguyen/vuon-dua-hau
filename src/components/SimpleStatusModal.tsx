import { LayoutGrid, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';

export interface ModalStat {
  label: string;
  value: string;
  tone?: 'default' | 'accent' | 'positive';
}

export interface SimpleStatusModalProps {
  mode: 'paused' | 'gameover' | 'victory';
  title: string;
  subtitle: string;
  isNewBest?: boolean;
  stats: ModalStat[];
  theme: 'dark' | 'light';
  accentClass: string;
  primaryRestartLabel?: string;
  onResume: () => void;
  onRestart: () => void;
  onReturnHub: () => void;
}

export function SimpleStatusModal({
  mode,
  title,
  subtitle,
  isNewBest = false,
  stats,
  theme,
  accentClass,
  primaryRestartLabel = 'Chơi lại ngay',
  onResume,
  onRestart,
  onReturnHub,
}: SimpleStatusModalProps) {
  const isDark = theme === 'dark';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-status-modal-title"
      className={`fixed inset-0 z-40 flex items-center justify-center p-4 ${
        isDark ? 'bg-[#050C12]/78' : 'bg-[#1D1812]/62'
      }`}
    >
      <div
        className={`w-full max-w-[364px] rounded-2xl border p-6 text-center animate-gentle-pop ${
          isDark
            ? 'bg-[#13222E] border-[#2C4A5E] text-[#F5F0E4] shadow-[0_24px_56px_rgba(2,8,14,0.72)]'
            : 'bg-[#FAF6EE] border-[#D2C2AA] text-[#241E18] shadow-[0_24px_56px_rgba(24,18,10,0.38)]'
        }`}
      >
        {mode === 'victory' && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#E5A93C]">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Hoàn thành xuất sắc!</span>
          </div>
        )}
        {mode !== 'paused' && isNewBest && (
          <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#38C98A]">
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kỷ lục mới!</span>
          </div>
        )}

        <h2
          id="game-status-modal-title"
          className="font-display text-2xl font-extrabold tracking-tight"
        >
          {title}
        </h2>
        <p
          className={`mt-1 text-xs font-medium leading-relaxed ${
            isDark ? 'text-[#9BB5C6]' : 'text-[#675A4C]'
          }`}
        >
          {subtitle}
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {stats.map((st, idx) => (
            <div
              key={idx}
              className={`rounded-xl border py-2.5 px-2 ${
                isDark
                  ? 'bg-[#0C1822] border-[#233D4F]'
                  : 'bg-[#F0E7D8] border-[#DDD0BC]'
              }`}
            >
              <div
                className={`text-[11px] font-medium ${
                  isDark ? 'text-[#89A3B4]' : 'text-[#736455]'
                }`}
              >
                {st.label}
              </div>
              <div
                className={`mt-0.5 font-display text-lg font-extrabold tabular-nums ${
                  st.tone === 'accent'
                    ? isDark
                      ? 'text-[#F5B242]'
                      : 'text-[#B5651D]'
                    : st.tone === 'positive'
                      ? isDark
                        ? 'text-[#5CE6A5]'
                        : 'text-[#287A4E]'
                      : ''
                }`}
              >
                {st.value}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          {mode === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap ${accentClass}`}
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Tiếp tục chơi</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer whitespace-nowrap ${accentClass}`}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{primaryRestartLabel}</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            {mode === 'paused' && (
              <button
                type="button"
                onClick={onRestart}
                className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap ${
                  isDark
                    ? 'bg-[#1B3141] hover:bg-[#233F54] border border-[#2F4E63] text-[#E9E4D8]'
                    : 'bg-[#E9DEC9] hover:bg-[#DFD0B5] text-[#2B221A]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chơi lại</span>
              </button>
            )}
            <button
              type="button"
              onClick={onReturnHub}
              className={`${
                mode !== 'paused' ? 'col-span-2' : ''
              } min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-xs px-3 py-2 transition-colors cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'bg-[#1B3141] hover:bg-[#233F54] border border-[#2F4E63] text-[#C8DAE5]'
                  : 'bg-[#E9DEC9] hover:bg-[#DFD0B5] text-[#35291E]'
              }`}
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
