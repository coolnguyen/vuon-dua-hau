import { memo, useId } from 'react';
import { FRUITS } from './constants';

export const FruitIcon = memo(function FruitIcon({ tier, size = 32 }: { tier: number; size?: number }) {
  const uid = useId();
  const spec = FRUITS[tier] ?? FRUITS[0];
  const leaf = spec.leafColor ?? '#328342';
  const stem = [0, 5, 6, 7].includes(tier);

  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={uid} cx="38%" cy="29%" r="73%">
          <stop stopColor={spec.fillLight} />
          <stop offset=".72" stopColor={spec.fill} />
          <stop offset="1" stopColor={spec.fillDark} />
        </radialGradient>
        <clipPath id={uid + '-clip'}><circle cx="22" cy="24" r="15.5" /></clipPath>
      </defs>
      <circle cx="22" cy="24" r="16.2" fill={'url(#' + uid + ')'} stroke={spec.stroke} strokeWidth="1.6" />
      <g clipPath={'url(#' + uid + '-clip)'}>
        {tier === 1 && <path d="M10 20l1 1m3-7 1 1m6-1 0 1m8-1-1 1m6 4-1 1m0 8-1 1m-21 0 1 1m3 3 1 1m6 0 0 1m7-2-1 1" stroke="#ffec96" strokeWidth="1.65" strokeLinecap="round" />}
        {tier === 2 && <path d="M7 24Q12 16 20 21Q22 11 31 13M23 34Q28 27 36 32" stroke="#f2cbff" opacity=".42" strokeWidth="1.6" />}
        {tier === 3 && <path d="M11 26h.1m3 6h.1m16-2h.1m3-3h.1m-4-10h.1" stroke="#bc650d" strokeWidth="1.6" strokeLinecap="round" />}
        {tier === 7 && <path d="M21 7Q28 11 22 18" stroke="#dc6a7b" strokeWidth="2" />}
        {(tier === 8 || tier === 9) && (
          <g stroke={tier === 8 ? '#b36819' : '#fffdd1'} opacity=".47">
            {[-16,-8,0,8,16,24,32,40,48,56].map(x => <path key={x} d={`M${x} 7l24 35m-24 0 24-35`} />)}
          </g>
        )}
        {tier === 10 && <path d="M12 7Q1 24 12 41M17 7Q10 24 17 41M22 7V41M27 7Q34 24 27 41M32 7Q43 24 32 41" stroke="#074628" strokeWidth="2.5" strokeLinecap="round" opacity=".78" />}
        <path d="M11 31Q22 44 33 31" stroke={spec.rimLight} strokeWidth="1.8" opacity=".42" />
        <ellipse cx="15" cy="16" rx="4.5" ry="2.1" transform="rotate(-36 15 16)" fill="#fff" opacity=".48" />
      </g>
      {stem && (
        <g>
          <path d="M22 10Q22 5 28 2" stroke="#6B4423" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M22 9Q12 11 11 3Q21 1 22 9" fill={leaf} stroke="#296130" strokeWidth="1.1" />
        </g>
      )}
      {tier === 1 && <path d="M11 11Q14 7 18 7L16 3L22 6L27 2L26 7Q30 6 33 11L25 10L22 14L19 10Z" fill="#5ab23b" stroke="#2e6f25" strokeWidth="1.2" strokeLinejoin="round" />}
      {tier === 3 && <path d="M21 9Q21 3 29 4Q29 10 21 9" stroke="#2e712a" strokeWidth="1.2" fill="#72b938" />}
      {tier === 4 && <path d="M12 10Q13 4 22 7Q30 5 32 10L23 9Q19 14 12 10" fill={leaf} stroke="#32591c" strokeWidth="1.2" />}
      {tier === 8 && <path d="M16 10L12 3L19 7L22 1L25 7L32 3L28 10Z" fill="#469542" stroke="#30622b" strokeWidth="1.1" strokeLinejoin="round" />}
      {tier === 9 && <path d="M22 9V4M17 3Q22 5 27 3" stroke="#4A6E32" strokeWidth="3.4" strokeLinecap="round" />}
      <g fill="#341c17">
        <ellipse cx="17" cy="24" rx="1.7" ry="2.1" />
        <ellipse cx="27" cy="24" rx="1.7" ry="2.1" />
      </g>
      <circle cx="17.4" cy="23.2" r=".6" fill="white" />
      <circle cx="27.4" cy="23.2" r=".6" fill="white" />
      <path d="M19.7 27Q22 30 24.3 27" stroke="#341c17" strokeWidth="1.6" strokeLinecap="round" />
      <g fill="#ff9292" opacity=".72">
        <ellipse cx="13.5" cy="27" rx="2.5" ry="1.4" />
        <ellipse cx="30.5" cy="27" rx="2.5" ry="1.4" />
      </g>
    </svg>
  );
});
