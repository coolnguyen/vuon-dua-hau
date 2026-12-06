import { useId } from 'react';

export type CourtyardIconKind = 'lotus' | 'bamboo' | 'bumper' | 'orb' | 'split' | 'pulse' | 'boat';

interface OrbIconProps {
  kind: CourtyardIconKind;
  size?: number;
  className?: string;
}

export function OrbIcon({ kind, size = 28, className = '' }: OrbIconProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `ci-${kind}-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {kind === 'lotus' && (
        <>
          <defs>
            <radialGradient id={gradId} cx="35%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#FFF7D4" />
              <stop offset="55%" stopColor="#F5A623" />
              <stop offset="100%" stopColor="#A65412" />
            </radialGradient>
          </defs>
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse
              key={deg}
              cx="23.5"
              cy="16"
              rx="5.2"
              ry="2.6"
              fill="#FFD166"
              fillOpacity="0.88"
              transform={`rotate(${deg} 16 16)`}
            />
          ))}
          <circle cx="16" cy="16" r="8.2" fill={`url(#${gradId})`} stroke="#FFF4CE" strokeWidth="1.5" />
          <ellipse cx="13.2" cy="13" rx="2.4" ry="1.3" fill="#FFFFFF" fillOpacity="0.7" transform="rotate(-30 13.2 13)" />
        </>
      )}

      {kind === 'bamboo' && (
        <>
          <defs>
            <radialGradient id={gradId} cx="34%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#94E0D0" />
              <stop offset="58%" stopColor="#3C7E76" />
              <stop offset="100%" stopColor="#1D4747" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="10.5" fill={`url(#${gradId})`} stroke="#143233" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="5.6" stroke="#C5EFE6" strokeOpacity="0.55" strokeWidth="1.4" />
        </>
      )}

      {kind === 'bumper' && (
        <>
          <defs>
            <radialGradient id={gradId} cx="35%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#95F7C6" />
              <stop offset="55%" stopColor="#2EB47B" />
              <stop offset="100%" stopColor="#145E41" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="12" fill={`url(#${gradId})`} stroke="#D1FDE6" strokeWidth="1.9" />
          <circle cx="16" cy="16" r="7.4" stroke="#E4FFF0" strokeOpacity="0.55" strokeWidth="1.3" />
          <circle cx="13" cy="13.2" r="1.5" fill="#F2FFF8" fillOpacity="0.85" />
          <circle cx="19.2" cy="14.5" r="1.4" fill="#F2FFF8" fillOpacity="0.8" />
          <circle cx="16" cy="19.8" r="1.4" fill="#F2FFF8" fillOpacity="0.8" />
        </>
      )}

      {kind === 'orb' && (
        <>
          <defs>
            <radialGradient id={gradId} cx="32%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#CDEEFF" />
              <stop offset="100%" stopColor="#5CA8CE" />
            </radialGradient>
          </defs>
          <circle cx="16" cy="16" r="10" fill={`url(#${gradId})`} stroke="#FFFFFF" strokeWidth="1.5" />
          <ellipse cx="12.8" cy="12.5" rx="2.5" ry="1.4" fill="#FFFFFF" fillOpacity="0.85" transform="rotate(-32 12.8 12.5)" />
        </>
      )}

      {kind === 'split' && (
        <>
          <defs>
            <radialGradient id={gradId} cx="34%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="52%" stopColor="#6BF1B0" />
              <stop offset="100%" stopColor="#1B9460" />
            </radialGradient>
          </defs>
          <circle cx="11.5" cy="17.5" r="7.2" fill={`url(#${gradId})`} stroke="#D9FFEE" strokeWidth="1.4" />
          <circle cx="20.5" cy="14.5" r="7.2" fill={`url(#${gradId})`} stroke="#D9FFEE" strokeWidth="1.4" />
        </>
      )}

      {kind === 'pulse' && (
        <>
          <circle cx="16" cy="16" r="12" stroke="#FFD166" strokeWidth="1.8" strokeDasharray="4 3" />
          <circle cx="16" cy="16" r="7.5" stroke="#FFE8A3" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="3.4" fill="#FFD166" />
        </>
      )}

      {kind === 'boat' && (
        <>
          <path d="M10 18L16 8L22 18Z" fill="#EFE6D2" stroke="#7A6B52" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M4 18H28L24.2 24.5H7.8L4 18Z" fill="#FDF8EC" stroke="#7A6B52" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="16" cy="8" r="2.2" fill="#FFD166" />
          <path d="M7 27.5H25" stroke="#7CD3C6" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.7" />
        </>
      )}
    </svg>
  );
}
