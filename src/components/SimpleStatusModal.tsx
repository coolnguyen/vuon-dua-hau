import { BookOpen, LayoutGrid, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { ModalDialog } from './ui/ModalDialog';

export interface ModalStat {
  label: string;
  value: string;
  tone?: 'default' | 'accent' | 'positive';
}

export interface SimpleStatusModalProps {
  mode: 'paused' | 'gameover' | 'victory';
  title: string;
  subtitle: string;
  rulesHint?: string;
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
  rulesHint,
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
    <ModalDialog
      open
      labelledBy="game-status-modal-title"
      theme={theme}
      dismissible={mode === 'paused'}
      onRequestClose={mode === 'paused' ? onResume : undefined}
      panelClassName={`w-full max-w-[372px] rounded-2xl border p-5 sm:p-6 text-center ${
        isDark
          ? 'bg-[#13222E] border-[#315268] text-[#F5F0E4] shadow-[0_24px_60px_rgba(2,8,14,0.76)]'
          : 'bg-[#FAF6EE] border-[#BEA98C] text-[#241E18] shadow-[0_24px_56px_rgba(24,18,10,0.36)]'
      }`}
    >
      {mode === 'victory' && (
        <div
          className={`mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold ${
            isDark ? 'text-[#F5C557]' : 'text-[#8F5008]'
          }`}
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Hoàn thành xuất sắc!</span>
        </div>
      )}
      {mode !== 'paused' && isNewBest && (
        <div
          className={`mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold ${
            isDark ? 'text-[#5CE6A5]' : 'text-[#1F6A42]'
          }`}
        >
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
          isDark ? 'text-[#A5BFCE]' : 'text-[#5A4D40]'
        }`}
      >
        {subtitle}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {stats.map((st, idx) => (
          <div
            key={idx}
            className={`min-w-0 rounded-xl border py-2.5 px-2 ${
              isDark
                ? 'bg-[#0C1822] border-[#294559]'
                : 'bg-[#F0E7D8] border-[#CBB89E]'
            }`}
          >
            <div
              className={`text-[11px] font-semibold truncate ${
                isDark ? 'text-[#9BB5C6]' : 'text-[#5C4E40]'
              }`}
            >
              {st.label}
            </div>
            <div
              className={`mt-0.5 font-display text-base sm:text-lg font-extrabold tabular-nums truncate ${
                st.tone === 'accent'
                  ? isDark
                    ? 'text-[#F5B94E]'
                    : 'text-[#964D0E]'
                  : st.tone === 'positive'
                    ? isDark
                      ? 'text-[#5CE6A5]'
                      : 'text-[#1D6B42]'
                    : ''
              }`}
            >
              {st.value}
            </div>
          </div>
        ))}
      </div>

      {mode === 'paused' && rulesHint && (
        <div
          className={`mt-3.5 rounded-xl border px-3 py-2.5 text-left text-xs leading-relaxed ${
            isDark
              ? 'bg-[#0D1A24] border-[#264255] text-[#C5D8E4]'
              : 'bg-[#F2E9DA] border-[#CBB89E] text-[#45382B]'
          }`}
        >
          <div
            className={`mb-0.5 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
              isDark ? 'text-[#95B2C4]' : 'text-[#5C4E40]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mẹo & Cách chơi</span>
          </div>
          <p>{rulesHint}</p>
        </div>
      )}

      <div className="mt-5 flex flex-col gap-2">
        {mode === 'paused' ? (
          <button
            type="button"
            onClick={onResume}
            className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl font-bold text-sm px-5 py-2.5 transition-colors transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap ${accentClass}`}
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>Tiếp tục chơi</span>
          </button>
        ) : (
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl font-bold text-sm px-5 py-2.5 transition-colors transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap ${accentClass}`}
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
              className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'bg-[#1B3141] hover:bg-[#233F54] border border-[#32546B] text-[#F1ECE0]'
                  : 'bg-[#E9DEC9] hover:bg-[#DFD0B5] border border-[#C6B396] text-[#241C14]'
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
            } min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-xs px-3 py-2 transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap ${
              isDark
                ? 'bg-[#1B3141] hover:bg-[#233F54] border border-[#32546B] text-[#D8E6EE]'
                : 'bg-[#E9DEC9] hover:bg-[#DFD0B5] border border-[#C6B396] text-[#2B2219]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chọn trò khác</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
