import { useId } from 'react';
import { FRUITS } from './constants';

interface FruitIconProps {
  tier: number;
  size?: number;
  className?: string;
}

export function FruitIcon({ tier, size = 32, className = '' }: FruitIconProps) {
  const uid = useId().replace(/:/g, '');
  const spec = FRUITS[tier] ?? FRUITS[0];
  const gradId = `suika-f-${tier}-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="34%" cy="32%" r="68%">
          <stop offset="0%" stopColor={spec.fillLight} />
          <stop offset="60%" stopColor={spec.fill} />
          <stop offset="100%" stopColor={spec.fillDark} />
        </radialGradient>
      </defs>

      {(tier === 0 || tier === 5 || tier === 6 || tier === 7) && (
        <g>
          <path d="M20 7.5C21 4.5 23 3.2 25 3" stroke="#6B4423" strokeWidth="2.1" strokeLinecap="round" />
          <ellipse cx="16" cy="6.2" rx="4.2" ry="2.2" transform="rotate(-22 16 6.2)" fill={spec.leafColor ?? '#3A8B4F'} />
        </g>
      )}
      {tier === 1 && <path d="M13 10L17 4.5L20 7.5L23 4.5L27 10Z" fill={spec.leafColor ?? '#379247'} />}
      {tier === 3 && <circle cx="20" cy="6.5" r="3" fill="#F29824" stroke="#804205" strokeWidth="1.2" />}
      {tier === 4 && <path d="M14 9Q20 4 26 9Q20 11.5 14 9Z" fill={spec.leafColor ?? '#4B7D2E'} />}
      {tier === 8 && <path d="M14 9L16 3L20 7L24 3L26 9Z" fill={spec.leafColor ?? '#2E7D44'} />}
      {tier === 9 && <path d="M20 8V3.5M17 3.5H23" stroke="#4A6E32" strokeWidth="2.2" strokeLinecap="round" />}

      <circle cx="20" cy="21" r="14.5" fill={`url(#${gradId})`} stroke={spec.stroke} strokeWidth="1.8" />
      <ellipse cx="14.8" cy="15.4" rx="4.1" ry="2.2" transform="rotate(-32 14.8 15.4)" fill="#FFFFFF" fillOpacity="0.4" />

      {tier === 10 && (
        <g stroke="#114021" strokeWidth="2" strokeLinecap="round" opacity="0.65">
          <path d="M14 8.5C11 16 11 26 14 33.5" />
          <path d="M20 7C20 16 20 26 20 35" />
          <path d="M26 8.5C29 16 29 26 26 33.5" />
        </g>
      )}

      <circle cx="15.8" cy="21.4" r="1.5" fill="#2A1911" />
      <circle cx="24.2" cy="21.4" r="1.5" fill="#2A1911" />
      <circle cx="15.3" cy="20.9" r="0.55" fill="#FFFFFF" />
      <circle cx="23.7" cy="20.9" r="0.55" fill="#FFFFFF" />
      <path d="M17.8 24.4Q20 26.8 22.2 24.4" stroke="#2A1911" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
