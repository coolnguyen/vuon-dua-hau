import { FRUITS } from './constants';
import { FruitIcon } from './FruitIcon';

interface EvolutionPanelProps {
  highestTier: number;
  variant: 'sidebar' | 'compact';
}

export function EvolutionPanel({ highestTier, variant }: EvolutionPanelProps) {
  if (variant === 'compact') {
    return (
      <div
        aria-label="Chuỗi tiến hóa 11 trái cây"
        className="w-full max-w-[440px] mx-auto px-2 py-1.5 rounded-xl bg-[#FCF8F1] border border-[#DFC9AA]"
      >
        <div className="flex items-center justify-between gap-0.5">
          {FRUITS.map((fruit) => {
            const unlocked = fruit.tier <= highestTier;
            const isCurrentTop = fruit.tier === highestTier;
            return (
              <div
                key={fruit.tier}
                title={`${fruit.name} (+${fruit.score} điểm)`}
                className={`flex items-center justify-center rounded-lg p-0.5 transition-transform ${
                  isCurrentTop
                    ? 'bg-[#EFE0C7] ring-1 ring-[#C97D1D] scale-110'
                    : unlocked
                      ? 'opacity-100'
                      : 'opacity-35 grayscale-[45%]'
                }`}
              >
                <FruitIcon tier={fruit.tier} size={22} />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <aside
      aria-label="Vòng tiến hóa 11 trái cây"
      className="w-full rounded-2xl bg-[#FCF8F1] border border-[#DFC9AA] p-4 shadow-[0_2px_10px_rgba(74,45,19,0.05)]"
    >
      <div className="flex items-center justify-between mb-2.5">
        <h2 className="font-orchard text-base font-bold text-[#2C1E14]">Vòng tiến hóa</h2>
        <span className="text-xs font-semibold text-[#7A624E] tabular-nums">
          {Math.min(FRUITS.length, highestTier + 1)}/{FRUITS.length}
        </span>
      </div>
      <ol className="space-y-1">
        {FRUITS.map((fruit) => {
          const unlocked = fruit.tier <= highestTier;
          const isCurrentTop = fruit.tier === highestTier;
          return (
            <li
              key={fruit.tier}
              className={`flex items-center justify-between rounded-lg px-2 py-1 text-xs ${
                isCurrentTop
                  ? 'bg-[#F3E5CE] text-[#2C1E14] font-bold'
                  : unlocked
                    ? 'text-[#3D2B1D] font-semibold'
                    : 'text-[#9B8571] opacity-65'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <FruitIcon tier={fruit.tier} size={22} className="shrink-0" />
                <span className="truncate">{fruit.name}</span>
              </span>
              <span className="tabular-nums text-[11px] font-bold text-[#8A6D54] shrink-0">
                +{fruit.score}
              </span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
