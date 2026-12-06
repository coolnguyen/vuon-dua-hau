import { memo, useId } from 'react';
import { FruitIcon } from '../games/suika/FruitIcon';

export type HubArtId =
  | 'lantern'
  | 'suika'
  | 'stones'
  | 'koi'
  | 'kite'
  | 'slingshot'
  | 'bridge'
  | 'labyrinth'
  | 'gears'
  | 'fireworks';

export const GamePreviewArt = memo(function GamePreviewArt({ id }: { id: HubArtId }) {
  const uid = useId();
  const gradId = `art-${id}-${uid}`;

  if (id === 'lantern') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0A151E" />
            <stop offset="100%" stopColor="#142C3D" />
          </linearGradient>
        </defs>
        <rect width="320" height="150" fill={`url(#${gradId})`} />
        <g opacity="0.35" fill="#1D4A5A">
          <rect x="18" y="0" width="7" height="150" />
          <rect x="34" y="0" width="5" height="150" />
          <rect x="282" y="0" width="8" height="150" />
        </g>
        <circle cx="246" cy="36" r="16" fill="#FFF4D0" />
        <path d="M160 18 Q125 48 112 76 T174 114" fill="none" stroke="#DDF4FF" strokeWidth="2.2" strokeDasharray="4 5" opacity="0.8" />
        <circle cx="160" cy="18" r="6" fill="#E6F8FF" />
        <circle cx="112" cy="76" r="10" fill="#F5AA33" stroke="#FFF2C6" strokeWidth="1.8" />
        <circle cx="206" cy="82" r="10" fill="#F5AA33" stroke="#FFF2C6" strokeWidth="1.8" />
        <circle cx="158" cy="60" r="7" fill="#3CC8B8" />
        <circle cx="174" cy="114" r="9.5" fill="#32B877" stroke="#A8FFD2" strokeWidth="1.6" />
        <rect x="0" y="132" width="320" height="18" fill="#0D2534" />
      </svg>
    );
  }

  if (id === 'suika') {
    return (
      <div className="relative w-full h-full bg-[#F5EBD7] flex items-end justify-center overflow-hidden">
        <svg viewBox="0 0 320 150" className="absolute inset-0 w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="320" height="150" fill="#FAF3E4" />
          <rect x="28" y="20" width="10" height="122" rx="4" fill="#C99A63" />
          <rect x="282" y="20" width="10" height="122" rx="4" fill="#C99A63" />
          <rect x="28" y="134" width="264" height="10" rx="4" fill="#BD8C54" />
        </svg>
        <div className="relative z-10 flex items-end justify-center pb-3">
          <div className="-mr-1.5">
            <FruitIcon tier={3} size={32} />
          </div>
          <div className="-mr-1.5">
            <FruitIcon tier={7} size={44} />
          </div>
          <div className="z-10">
            <FruitIcon tier={10} size={62} />
          </div>
          <div className="-ml-1.5">
            <FruitIcon tier={9} size={46} />
          </div>
        </div>
      </div>
    );
  }

  if (id === 'stones') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="150" fill="#DCE7E2" />
        <circle cx="250" cy="40" r="18" fill="#FFF4DE" />
        <path d="M0 130 Q80 90 165 112 T320 96 L320 150 L0 150 Z" fill="#9CB3AF" opacity="0.45" />
        <rect x="0" y="0" width="320" height="8" fill="#5D4031" />
        <line x1="160" y1="8" x2="188" y2="42" stroke="#7A6347" strokeWidth="2.2" />
        <rect x="158" y="38" width="60" height="18" rx="8" fill="#8FB5A3" stroke="#274336" strokeWidth="1.6" transform="rotate(7 188 47)" />
        <rect x="108" y="124" width="104" height="14" rx="4" fill="#536268" />
        <rect x="122" y="104" width="76" height="20" rx="9" fill="#948673" stroke="#43392E" strokeWidth="1.5" />
        <rect x="128" y="84" width="64" height="20" rx="9" fill="#79888D" stroke="#D6992E" strokeWidth="1.8" />
        <rect x="134" y="65" width="52" height="19" rx="8" fill="#A66752" stroke="#4C281C" strokeWidth="1.5" />
      </svg>
    );
  }

  if (id === 'koi') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="150" fill="#0B3B3A" />
        <circle cx="160" cy="75" r="56" fill="none" stroke="#2E8B82" strokeWidth="1.4" opacity="0.45" />
        <circle cx="28" cy="24" r="14" fill="#051E1E" stroke="#36877D" strokeWidth="2" />
        <circle cx="292" cy="24" r="14" fill="#051E1E" stroke="#36877D" strokeWidth="2" />
        <circle cx="28" cy="126" r="14" fill="#051E1E" stroke="#36877D" strokeWidth="2" />
        <circle cx="292" cy="126" r="14" fill="#051E1E" stroke="#36877D" strokeWidth="2" />
        <circle cx="72" cy="54" r="22" fill="#2A6E56" opacity="0.7" />
        <line x1="110" y1="108" x2="178" y2="68" stroke="#DDF7EE" strokeWidth="2" strokeDasharray="4 5" opacity="0.75" />
        <ellipse cx="104" cy="112" rx="18" ry="11" fill="#F25C3B" stroke="#FFF4EB" strokeWidth="2" transform="rotate(-28 104 112)" />
        <circle cx="182" cy="64" r="12" fill="#F8A8C0" stroke="#FFF" strokeWidth="1.6" />
        <circle cx="222" cy="52" r="12" fill="#F5B82E" stroke="#FFF4C2" strokeWidth="1.8" />
        <circle cx="216" cy="94" r="12" fill="#F8A8C0" stroke="#FFF" strokeWidth="1.6" />
      </svg>
    );
  }

  if (id === 'kite') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6BB8E8" />
            <stop offset="100%" stopColor="#D6EEF9" />
          </linearGradient>
        </defs>
        <rect width="320" height="150" fill={`url(#${gradId})`} />
        <rect x="208" y="34" width="38" height="100" fill="rgba(255,255,255,0.28)" />
        <path d="M0 126 Q80 112 165 124 T320 116 L320 150 L0 150 Z" fill="#6AA85E" />
        <path d="M40 94 Q68 82 96 76" fill="none" stroke="#E05A47" strokeWidth="2.5" strokeDasharray="5 3" />
        <polygon points="104,50 128,70 104,90 88,70" fill="#E05A47" stroke="#FFF4DF" strokeWidth="2" />
        <circle cx="186" cy="54" r="10" fill="#F4B731" stroke="#FFF5C8" strokeWidth="1.6" />
        <circle cx="232" cy="44" r="10" fill="#F4B731" stroke="#FFF5C8" strokeWidth="1.6" />
        <g fill="#5D6D7E">
          <circle cx="268" cy="86" r="16" />
          <circle cx="284" cy="90" r="12" />
          <circle cx="254" cy="92" r="12" />
        </g>
      </svg>
    );
  }

  if (id === 'slingshot') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E99B6B" />
            <stop offset="100%" stopColor="#FCE7C8" />
          </linearGradient>
        </defs>
        <rect width="320" height="150" fill={`url(#${gradId})`} />
        <rect x="0" y="128" width="320" height="22" fill="#B9623D" />
        <path d="M58 128 L58 96 L50 78 M58 96 L66 78" fill="none" stroke="#5E3622" strokeWidth="5" strokeLinecap="round" />
        <path d="M62 82 Q140 24 218 76" fill="none" stroke="#6E3B23" strokeWidth="2" strokeDasharray="4 5" />
        <circle cx="44" cy="86" r="7" fill="#5D5650" />
        <rect x="192" y="78" width="12" height="50" rx="2" fill="#BA7B45" stroke="#653D1E" strokeWidth="1.4" />
        <rect x="256" y="78" width="12" height="50" rx="2" fill="#C65B3E" stroke="#6D2C1D" strokeWidth="1.4" />
        <rect x="186" y="68" width="88" height="11" rx="2" fill="#BA7B45" stroke="#653D1E" strokeWidth="1.4" />
        <ellipse cx="230" cy="112" rx="11" ry="13" fill="#E8A528" stroke="#7A4311" strokeWidth="1.6" />
        <ellipse cx="230" cy="54" rx="11" ry="13" fill="#E8A528" stroke="#7A4311" strokeWidth="1.6" />
      </svg>
    );
  }

  if (id === 'bridge') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="150" fill="#EDE0C4" />
        <g fill="rgba(131,152,95,0.22)">
          <rect x="34" y="0" width="8" height="150" />
          <rect x="148" y="0" width="8" height="150" />
          <rect x="264" y="0" width="8" height="150" />
        </g>
        <polygon points="52,32 104,32 96,52 60,52" fill="#B67B42" stroke="#6C441D" strokeWidth="1.6" />
        <polygon points="216,32 268,32 260,52 224,52" fill="#D8962A" stroke="#6C441D" strokeWidth="1.6" />
        <path d="M104 122 Q160 138 216 122" fill="none" stroke="#6A8E44" strokeWidth="9" strokeLinecap="round" />
        <path d="M108 120 Q160 135 212 120" fill="none" stroke="#A9C878" strokeWidth="3" strokeLinecap="round" />
        <circle cx="164" cy="86" r="10" fill="#2EA67A" stroke="#0E4834" strokeWidth="1.6" />
        <circle cx="222" cy="70" r="10" fill="#F0AF2A" stroke="#8A520B" strokeWidth="1.6" />
      </svg>
    );
  }

  if (id === 'labyrinth') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="150" fill="#4A2F1F" />
        <rect x="12" y="12" width="296" height="126" fill="#D2AA77" stroke="#734B2D" strokeWidth="2.5" />
        <rect x="12" y="48" width="210" height="11" rx="3" fill="#6E4226" />
        <rect x="98" y="92" width="210" height="11" rx="3" fill="#6E4226" />
        <circle cx="152" cy="30" r="9" fill="#1D120B" stroke="#7B5233" strokeWidth="1.8" />
        <circle cx="176" cy="74" r="9" fill="#1D120B" stroke="#7B5233" strokeWidth="1.8" />
        <circle cx="272" cy="118" r="12" fill="#157A54" stroke="#C9A24B" strokeWidth="2.2" />
        <rect x="258" y="24" width="11" height="11" fill="#F2A523" transform="rotate(45 264 30)" />
        <circle cx="64" cy="30" r="10" fill="#DCE3EE" stroke="#4D5766" strokeWidth="1.6" />
      </svg>
    );
  }

  if (id === 'gears') {
    return (
      <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="150" fill="#141C2B" />
        <circle cx="104" cy="54" r="28" fill="#469490" stroke="#85DFD8" strokeWidth="4" strokeDasharray="9 6" />
        <circle cx="104" cy="54" r="10" fill="#141C2B" />
        <circle cx="216" cy="54" r="28" fill="#C49035" stroke="#F5D27B" strokeWidth="4" strokeDasharray="9 6" />
        <circle cx="216" cy="54" r="10" fill="#141C2B" />
        <circle cx="160" cy="100" r="30" fill="#C49035" stroke="#F5D27B" strokeWidth="4" strokeDasharray="9 6" />
        <circle cx="160" cy="100" r="11" fill="#141C2B" />
        <circle cx="136" cy="40" r="8" fill="#E3EAF4" />
        <circle cx="192" cy="82" r="8.5" fill="#F5B82E" />
        <rect x="10" y="134" width="90" height="14" fill="rgba(214,158,46,0.45)" />
        <rect x="112" y="134" width="96" height="14" fill="rgba(212,68,68,0.45)" />
        <rect x="220" y="134" width="90" height="14" fill="rgba(214,158,46,0.45)" />
      </svg>
    );
  }

  // fireworks
  return (
    <svg viewBox="0 0 320 150" className="w-full h-full block" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#080D22" />
          <stop offset="100%" stopColor="#1B2552" />
        </linearGradient>
      </defs>
      <rect width="320" height="150" fill={`url(#${gradId})`} />
      <circle cx="274" cy="30" r="14" fill="#FFF3C4" />
      <circle cx="106" cy="60" r="32" fill="rgba(255,209,102,0.16)" stroke="#FFD166" strokeWidth="1.8" />
      <circle cx="172" cy="76" r="24" fill="rgba(255,107,107,0.18)" stroke="#FF6B6B" strokeWidth="1.8" />
      <circle cx="222" cy="54" r="20" fill="rgba(78,205,196,0.18)" stroke="#4ECDC4" strokeWidth="1.8" />
      <circle cx="106" cy="60" r="5" fill="#FFF5C4" />
      <circle cx="172" cy="76" r="4.5" fill="#FF9E9E" />
      <circle cx="222" cy="54" r="4.5" fill="#9AF2EC" />
      <line x1="160" y1="138" x2="106" y2="62" stroke="#FFBA5A" strokeWidth="1.8" strokeDasharray="4 4" opacity="0.7" />
      <rect x="0" y="132" width="320" height="18" fill="#0B1028" />
    </svg>
  );
});
