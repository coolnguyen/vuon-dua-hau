import { memo, useId } from 'react';
import type { Pack30Category } from '../games/pack30/types';

interface Pack30PreviewArtProps {
  category: Pack30Category;
  number: number;
  bgHex: string;
  accentHex: string;
  theme: 'dark' | 'light';
}

const GLOW_GAME_NUMBERS = new Set([2, 3, 5, 22, 23, 60]);

/**
 * 60 bespoke miniature SVG illustrations (one dedicated artwork per game #1–#60)
 * matching each game's upgraded 2D canvas theme, palette, and signature silhouette.
 */
export const Pack30PreviewArt = memo(function Pack30PreviewArt({
  number,
  bgHex,
  accentHex,
  theme,
}: Pack30PreviewArtProps) {
  const uid = useId();
  const gradId = `p30-bg-${number}-${uid}`;
  const glowId = `p30-glow-${number}-${uid}`;
  const usesGlow = GLOW_GAME_NUMBERS.has(number);
  const isDark = theme === 'dark';
  const subStroke = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(40,30,20,0.14)';

  const renderScene = () => {
    switch (number) {
      // #1 Lưỡi Kiếm Phản Đòn (Samurai Kasa hat + gold parry ring + crescent katana slash + kunai)
      case 1:
        return (
          <>
            <circle cx="120" cy="56" r="42" fill="none" stroke="rgba(251,191,36,0.28)" strokeWidth="2" strokeDasharray="7 5" />
            <path d="M 148 22 A 44 44 0 0 1 164 78" fill="none" stroke="#FDE047" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
            <path d="M 150 26 A 40 40 0 0 1 162 74" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
            {/* Samurai straw Kasa + red scarf */}
            <path d="M 118 58 Q 92 66 78 58" stroke="#EF4444" strokeWidth="4" strokeLinecap="round" fill="none" />
            <circle cx="120" cy="56" r="15" fill="#D9A05B" stroke="#78350F" strokeWidth="2" />
            <circle cx="120" cy="56" r="5" fill="#451A03" />
            {/* Incoming kunai darts */}
            <polygon points="184,56 208,51 204,56 208,61" fill="#F8FAFC" />
            <line x1="208" y1="56" x2="232" y2="56" stroke="#F87171" strokeWidth="2.5" opacity="0.7" />
            <polygon points="56,34 34,26 40,34 34,42" fill="#F8FAFC" />
          </>
        );

      // #2 Đèn Lồng Xua Bóng Đêm (Warm golden lantern aura + bamboo + crimson wolf eyes in darkness)
      case 2:
        return (
          <>
            <circle cx="116" cy="56" r="48" fill={`url(#${glowId})`} />
            <rect x="64" y="8" width="6" height="96" rx="3" fill="#224438" opacity="0.7" />
            <rect x="166" y="12" width="5" height="92" rx="2.5" fill="#224438" opacity="0.55" />
            {/* Glowing paper lantern */}
            <ellipse cx="116" cy="56" rx="14" ry="18" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2" />
            <rect x="109" y="36" width="14" height="4" rx="1" fill="#451A03" />
            <rect x="109" y="73" width="14" height="4" rx="1" fill="#451A03" />
            {/* Fireflies */}
            <circle cx="88" cy="40" r="3" fill="#BEF264" />
            <circle cx="144" cy="72" r="2.5" fill="#BEF264" />
            {/* Shadow wolf crimson eyes in outer dark */}
            <path d="M 192 48 L 198 38 L 204 48 L 210 38 L 216 48 Z" fill="#18121E" />
            <circle cx="198" cy="52" r="2.8" fill="#EF4444" />
            <circle cx="209" cy="52" r="2.8" fill="#EF4444" />
          </>
        );

      // #3 Quỹ Đạo Xung Kích (Solar corona + dual orbital tracks + starfighter + meteor)
      case 3:
        return (
          <>
            <circle cx="32" cy="24" r="1.4" fill="#E0F2FE" opacity="0.7" />
            <circle cx="208" cy="20" r="1.6" fill="#FEF08A" opacity="0.8" />
            <circle cx="196" cy="92" r="1.3" fill="#E0F2FE" opacity="0.6" />
            <circle cx="120" cy="56" r="44" fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth="1.8" />
            <circle cx="120" cy="56" r="28" fill="none" stroke="rgba(56,189,248,0.45)" strokeWidth="2" />
            {/* Glowing Sun */}
            <circle cx="120" cy="56" r="16" fill={`url(#${glowId})`} />
            <circle cx="120" cy="56" r="11" fill="#FDE047" />
            {/* Interceptor fighter */}
            <polygon points="154,28 142,35 150,43" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
            {/* Crystal shard */}
            <polygon points="76,56 82,48 88,56 82,64" fill="#67E8F9" />
            {/* Meteor */}
            <circle cx="164" cy="64" r="6" fill="#F97316" stroke="#FED7AA" strokeWidth="1.5" />
          </>
        );

      // #4 Bước Nhảy Pha Laser (Phase circuit grid + glowing cyan/amber lasers + diamond core)
      case 4:
        return (
          <>
            {[0, 1, 2, 3, 4].map((i) => (
              <line key={`v${i}`} x1={48 + i * 36} y1="10" x2={48 + i * 36} y2="102" stroke={subStroke} strokeWidth="1" />
            ))}
            {[0, 1, 2].map((i) => (
              <line key={`h${i}`} x1="32" y1={28 + i * 28} x2="208" y2={28 + i * 28} stroke={subStroke} strokeWidth="1" />
            ))}
            {/* Active laser beams */}
            <line x1="24" y1="36" x2="216" y2="36" stroke="#EF4444" strokeWidth="4" opacity="0.85" />
            <line x1="24" y1="36" x2="216" y2="36" stroke="#FEE2E2" strokeWidth="1.4" />
            <line x1="156" y1="10" x2="156" y2="102" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="5 5" opacity="0.65" />
            {/* Player core & gem */}
            <circle cx="84" cy="70" r="10" fill="#22D3EE" stroke="#FFFFFF" strokeWidth="2" />
            <polygon points="192,66 200,76 192,86 184,76" fill="#FDE047" />
          </>
        );

      // #5 Khiên Gương Phản Xạ (Jade core crystal + curved mirror shield + incoming laser bolts)
      case 5:
        return (
          <>
            <circle cx="120" cy="56" r="40" fill={`url(#${glowId})`} />
            <polygon points="120,38 134,56 120,74 106,56" fill="#10B981" stroke="#A7F3D0" strokeWidth="2" />
            {/* Curved specular mirror shield */}
            <path d="M 144 26 A 36 36 0 0 1 144 86" fill="none" stroke="#E0F2FE" strokeWidth="6" strokeLinecap="round" />
            <path d="M 144 26 A 36 36 0 0 1 144 86" fill="none" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />
            {/* Deflected laser */}
            <line x1="212" y1="42" x2="156" y2="52" stroke="#F43F5E" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="156" y1="52" x2="206" y2="82" stroke="#34D399" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );

      // #6 Gương Bẻ Tia Mặt Trời (Sandstone temple tiles + brass mirrors + bouncing gold sunbeam)
      case 6:
        return (
          <>
            <rect x="44" y="14" width="152" height="84" rx="10" fill="#DFC9A4" stroke="#B09062" strokeWidth="2" />
            {/* Sunbeam path */}
            <polyline points="56,34 120,34 120,78 182,78" fill="none" stroke="#F59E0B" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity="0.35" />
            <polyline points="56,34 120,34 120,78 182,78" fill="none" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {/* Mirrors */}
            <line x1="110" y1="24" x2="130" y2="44" stroke="#78350F" strokeWidth="5" strokeLinecap="round" />
            <line x1="110" y1="24" x2="130" y2="44" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
            <line x1="110" y1="68" x2="130" y2="88" stroke="#78350F" strokeWidth="5" strokeLinecap="round" />
            <line x1="110" y1="68" x2="130" y2="88" stroke="#F8FAFC" strokeWidth="2" strokeLinecap="round" />
            {/* Emitter & Emerald Prism */}
            <circle cx="56" cy="34" r="8" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2" />
            <polygon points="182,69 191,78 182,87 173,78" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
          </>
        );

      // #7 Quân Mã Rơi Ô (Checkered marble chess tiles + collapsing voids + gold Knight + ruby gem)
      case 7:
        return (
          <>
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3, 4].map((c) => {
                const gone = (r === 0 && c === 0) || (r === 2 && c === 1) || (r === 3 && c === 4);
                if (gone) return null;
                return (
                  <rect
                    key={`${r}-${c}`}
                    x={55 + c * 26}
                    y={14 + r * 21}
                    width="24"
                    height="19"
                    rx="4"
                    fill={(r + c) % 2 === 0 ? '#4B5563' : '#2D3748'}
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1"
                  />
                );
              }),
            )}
            {/* Golden Knight medallion (vector chess horse silhouette) */}
            <circle cx="119" cy="45" r="11" fill="#FDE68A" stroke="#B45309" strokeWidth="2" />
            <path d="M 114 51 L 124 51 L 123 48 L 120 46 L 123 42 L 120 38 L 116 39 L 114 43 L 117 44 L 115 48 Z" fill="#1E293B" />
            {/* Ruby gem */}
            <polygon points="171,58 179,66 171,74 163,66" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1.2" />
          </>
        );

      // #8 Lan Màu Phủ Bàn (Glazed ceramic color mosaic board)
      case 8:
        return (
          <>
            <rect x="64" y="12" width="112" height="88" rx="10" fill="#D8CEBE" stroke="#A89A84" strokeWidth="2" />
            {[
              ['#EF4444', '#EF4444', '#F59E0B', '#3B82F6', '#10B981'],
              ['#EF4444', '#F59E0B', '#F59E0B', '#8B5CF6', '#3B82F6'],
              ['#10B981', '#F59E0B', '#3B82F6', '#3B82F6', '#8B5CF6'],
              ['#10B981', '#10B981', '#8B5CF6', '#EF4444', '#F59E0B'],
            ].map((row, r) =>
              row.map((col, c) => (
                <rect key={`${r}-${c}`} x={72 + c * 19.5} y={18 + r * 19} width="17" height="16.5" rx="3.5" fill={col} />
              )),
            )}
            <circle cx="80.5" cy="26" r="3" fill="#FFFFFF" />
          </>
        );

      // #9 Xoay Ống Xả Áp (Boiler chamber + glowing cyan pressurized cylindrical pipes)
      case 9:
        return (
          <>
            <rect x="44" y="14" width="152" height="84" rx="10" fill="#182738" stroke="#335473" strokeWidth="2" />
            {/* Pipe network */}
            <path d="M 52 38 H 104 V 74 H 152 V 52 H 192" fill="none" stroke="#0F172A" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 52 38 H 104 V 74 H 152 V 52 H 192" fill="none" stroke="#38BDF8" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 52 38 H 104 V 74 H 152 V 52 H 192" fill="none" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {/* Inlet & valve */}
            <circle cx="52" cy="38" r="9" fill="#F97316" stroke="#FED7AA" strokeWidth="2" />
            <circle cx="192" cy="52" r="9" fill="#10B981" stroke="#A7F3D0" strokeWidth="2" />
          </>
        );

      // #10 Mở Khóa Ngược Chiều (Brass vault safe dial + green target zone + gold needle)
      case 10:
        return (
          <>
            <circle cx="120" cy="56" r="42" fill="#2A1D12" stroke="#D97706" strokeWidth="4" />
            <circle cx="120" cy="56" r="31" fill="none" stroke="#443322" strokeWidth="9" />
            <path d="M 120 25 A 31 31 0 0 1 148 42" fill="none" stroke="#34D399" strokeWidth="9" strokeLinecap="round" />
            <line x1="120" y1="56" x2="144" y2="38" stroke="#FDE047" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="120" cy="56" r="8" fill="#F59E0B" stroke="#FEF9C3" strokeWidth="2" />
          </>
        );

      // #11 Tháp Ngọc Cộng Hưởng (Valley path + paired emerald crystal towers + laser resonance beam)
      case 11:
        return (
          <>
            <polyline points="20,30 170,30 170,82 220,82" fill="none" stroke="#243B32" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
            {/* Resonance laser */}
            <line x1="84" y1="56" x2="144" y2="56" stroke="#34D399" strokeWidth="5" opacity="0.4" />
            <line x1="84" y1="56" x2="144" y2="56" stroke="#D1FAE5" strokeWidth="2" />
            {/* Two faceted crystal towers */}
            <polygon points="84,42 94,56 84,70 74,56" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
            <polygon points="144,42 154,56 144,70 134,56" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
            {/* Enemy dot */}
            <circle cx="120" cy="30" r="6" fill="#F43F5E" />
          </>
        );

      // #12 Đấu Trường Quân Xúc Xắc (Blue vs Red clashing dice cubes on lanes)
      case 12:
        return (
          <>
            <rect x="24" y="20" width="192" height="28" rx="6" fill="#E3DAC6" />
            <rect x="24" y="60" width="192" height="28" rx="6" fill="#E3DAC6" />
            <rect x="22" y="16" width="6" height="76" rx="2" fill="#2563EB" />
            <rect x="212" y="16" width="6" height="76" rx="2" fill="#DC2626" />
            {/* Blue die 6 vs Red die 4 */}
            <rect x="78" y="22" width="24" height="24" rx="5" fill="#2563EB" stroke="#BFDBFE" strokeWidth="1.8" />
            <text x="90" y="39" textAnchor="middle" fontSize="14" fontWeight="900" fill="#FFF">6</text>
            <rect x="136" y="22" width="24" height="24" rx="5" fill="#DC2626" stroke="#FECACA" strokeWidth="1.8" />
            <text x="148" y="39" textAnchor="middle" fontSize="14" fontWeight="900" fill="#FFF">4</text>
            {/* Clash spark */}
            <polygon points="119,26 122,32 128,34 122,36 119,42 116,36 110,34 116,32" fill="#F59E0B" />
            <rect x="98" y="62" width="24" height="24" rx="5" fill="#2563EB" stroke="#BFDBFE" strokeWidth="1.8" />
            <text x="110" y="79" textAnchor="middle" fontSize="14" fontWeight="900" fill="#FFF">5</text>
          </>
        );

      // #13 Hạm Đội Đảo Pháo (Sandy island cannon fort + arcing shell + pirate galleons)
      case 13:
        return (
          <>
            <circle cx="120" cy="56" r="42" fill="none" stroke="rgba(125,211,252,0.18)" strokeDasharray="4 4" />
            <circle cx="120" cy="56" r="18" fill="#D4A36A" />
            <circle cx="120" cy="56" r="11" fill="#57534E" stroke="#A8A29E" strokeWidth="1.5" />
            <line x1="120" y1="56" x2="136" y2="44" stroke="#F59E0B" strokeWidth="4.5" strokeLinecap="round" />
            {/* Arcing cannonball */}
            <path d="M 134 45 Q 158 18 182 36" fill="none" stroke="#FDE047" strokeWidth="1.8" strokeDasharray="3 3" />
            <circle cx="164" cy="27" r="4" fill="#FEF08A" />
            {/* Pirate ship */}
            <polygon points="196,42 178,34 182,48" fill="#991B1B" />
            <rect x="184" y="34" width="4" height="12" fill="#FFFBEB" />
            <polygon points="48,74 66,68 62,82" fill="#78350F" />
            <rect x="55" y="68" width="4" height="12" fill="#FFFBEB" />
          </>
        );

      // #14 Vây Bắt Đom Đóm Bóng Tối (Violet glowing triangle energy fence enclosing glowing moths)
      case 14:
        return (
          <>
            <polygon points="62,80 120,22 182,78" fill="rgba(167,139,250,0.18)" stroke="#A78BFA" strokeWidth="2.5" />
            <circle cx="62" cy="80" r="5" fill="#EDE9FE" stroke="#8B5CF6" strokeWidth="2" />
            <circle cx="120" cy="22" r="5" fill="#EDE9FE" stroke="#8B5CF6" strokeWidth="2" />
            <circle cx="182" cy="78" r="5" fill="#EDE9FE" stroke="#8B5CF6" strokeWidth="2" />
            {/* Glowing moths inside */}
            <ellipse cx="114" cy="58" rx="6" ry="3.5" fill="#F472B6" />
            <ellipse cx="126" cy="58" rx="6" ry="3.5" fill="#F472B6" />
            <ellipse cx="136" cy="68" rx="5" ry="3" fill="#F472B6" />
            <ellipse cx="146" cy="68" rx="5" ry="3" fill="#F472B6" />
          </>
        );

      // #15 Cứu Hỏa Rừng Trúc (Bamboo forest grid + lush green bamboo stalks + bright flickering flame)
      case 15:
        return (
          <>
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3].map((c) => {
                const fire = (r === 1 && c === 1) || (r === 0 && c === 2);
                const ash = r === 2 && c === 2;
                return (
                  <g key={`${r}-${c}`}>
                    <rect
                      x={56 + c * 33}
                      y={14 + r * 28}
                      width="29"
                      height="24"
                      rx="5"
                      fill={fire ? '#EA580C' : ash ? '#374151' : '#4D9E58'}
                      stroke={fire ? '#FDE047' : '#26472B'}
                      strokeWidth="1.5"
                    />
                    {fire ? (
                      <path
                        d={`M ${70.5 + c * 33} ${34 + r * 28} Q ${63 + c * 33} ${26 + r * 28} ${70.5 + c * 33} ${18 + r * 28} Q ${78 + c * 33} ${26 + r * 28} ${70.5 + c * 33} ${34 + r * 28}`}
                        fill="#FEF08A"
                      />
                    ) : !ash ? (
                      <>
                        <line x1={65 + c * 33} y1={18 + r * 28} x2={65 + c * 33} y2={34 + r * 28} stroke="#86EFAC" strokeWidth="2.5" strokeLinecap="round" />
                        <line x1={76 + c * 33} y1={18 + r * 28} x2={76 + c * 33} y2={34 + r * 28} stroke="#86EFAC" strokeWidth="2.5" strokeLinecap="round" />
                      </>
                    ) : null}
                  </g>
                );
              }),
            )}
          </>
        );

      // #16 Trống Hội Bốn Phương (Festival stage lanterns + 4 color drum targets + gold star note)
      case 16:
        return (
          <>
            <ellipse cx="26" cy="36" rx="10" ry="13" fill="#DC2626" stroke="#FDE047" strokeWidth="1.5" />
            <ellipse cx="214" cy="36" rx="10" ry="13" fill="#DC2626" stroke="#FDE047" strokeWidth="1.5" />
            <line x1="56" y1="86" x2="184" y2="86" stroke="#FDE047" strokeWidth="2.2" opacity="0.8" />
            {['#EF4444', '#F59E0B', '#10B981', '#38BDF8'].map((col, i) => (
              <g key={col}>
                <line x1={72 + i * 32} y1="12" x2={72 + i * 32} y2="96" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
                <circle cx={72 + i * 32} cy="86" r="10" fill="#261426" stroke={col} strokeWidth="2.5" />
                <circle cx={72 + i * 32} cy={28 + ((i * 19) % 36)} r="8.5" fill={i === 1 ? '#FACC15' : col} stroke="#FFF" strokeWidth="1.5" />
              </g>
            ))}
          </>
        );

      // #17 Cắt Lụa Đúng Nhịp (Crimson brocade silk ribbon + golden stitch line + sewing pin + shears)
      case 17:
        return (
          <>
            <rect x="0" y="34" width="240" height="44" fill="#BE123C" />
            <rect x="0" y="34" width="240" height="3.5" fill="#F59E0B" />
            <rect x="0" y="74.5" width="240" height="3.5" fill="#F59E0B" />
            {/* Gold stitch */}
            <line x1="138" y1="36" x2="138" y2="76" stroke="#FEF08A" strokeWidth="3.5" strokeDasharray="6 4" />
            {/* Red pin */}
            <circle cx="188" cy="56" r="9" fill="#991B1B" stroke="#FECACA" strokeWidth="2" />
            {/* Metallic shears at left */}
            <line x1="84" y1="12" x2="84" y2="100" stroke="#1E293B" strokeWidth="2" strokeDasharray="4 4" />
            <polygon points="78,18 90,18 84,42" fill="#CBD5E1" stroke="#334155" strokeWidth="1.2" />
            <polygon points="78,94 90,94 84,70" fill="#CBD5E1" stroke="#334155" strokeWidth="1.2" />
          </>
        );

      // #18 Đua Thuyền Rồng Chuyển Làn (Riverbanks + timber log + cyan boost + carved orange dragon boat)
      case 18:
        return (
          <>
            <rect x="0" y="0" width="32" height="112" fill="#1E4D32" />
            <rect x="208" y="0" width="32" height="112" fill="#1E4D32" />
            {/* Log & boost */}
            <rect x="52" y="24" width="40" height="13" rx="5" fill="#8C522B" stroke="#4A2B14" strokeWidth="1.5" />
            <circle cx="164" cy="36" r="11" fill="none" stroke="#38BDF8" strokeWidth="3" />
            {/* Dragon boat with oars */}
            <line x1="94" y1="68" x2="146" y2="68" stroke="#FDE68A" strokeWidth="2.5" />
            <line x1="96" y1="80" x2="144" y2="80" stroke="#FDE68A" strokeWidth="2.5" />
            <polygon points="120,48 131,74 120,94 109,74" fill="#F97316" stroke="#FDE047" strokeWidth="2" />
            <circle cx="120" cy="56" r="3" fill="#FDE047" />
          </>
        );

      // #19 Hứng Sao Băng Đảo Cực (Starry cosmos + N/S comet meteors + magnetic catcher)
      case 19:
        return (
          <>
            <circle cx="40" cy="24" r="1.4" fill="#FFF" opacity="0.7" />
            <circle cx="196" cy="28" r="1.6" fill="#93C5FD" opacity="0.8" />
            {/* Blue N comet & Red S comet */}
            <polygon points="84,48 76,20 92,20" fill="#3B82F6" opacity="0.35" />
            <circle cx="84" cy="48" r="10" fill="#3B82F6" stroke="#FFF" strokeWidth="1.5" />
            <text x="84" y="52" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFF">N</text>
            <polygon points="164,38 156,12 172,12" fill="#EF4444" opacity="0.35" />
            <circle cx="164" cy="38" r="10" fill="#EF4444" stroke="#FFF" strokeWidth="1.5" />
            <text x="164" y="42" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFF">S</text>
            {/* Magnet paddle */}
            <rect x="82" y="82" width="76" height="16" rx="6" fill="#2563EB" stroke="#E2E8F0" strokeWidth="2" />
            <rect x="82" y="75" width="12" height="10" rx="2" fill="#E2E8F0" />
            <rect x="146" y="75" width="12" height="10" rx="2" fill="#E2E8F0" />
          </>
        );

      // #20 Chạy Sân Thượng Đổi Trọng Lực (Moonlit pagoda beams + neon pink trim + crimson spikes + ninja)
      case 20:
        return (
          <>
            <circle cx="196" cy="40" r="12" fill="#FCE7F3" opacity="0.85" />
            <rect x="0" y="0" width="240" height="18" fill="#252C4E" />
            <rect x="0" y="94" width="240" height="18" fill="#252C4E" />
            <line x1="0" y1="18" x2="240" y2="18" stroke="#F472B6" strokeWidth="2.5" />
            <line x1="0" y1="94" x2="240" y2="94" stroke="#F472B6" strokeWidth="2.5" />
            {/* Spikes */}
            <polygon points="132,94 142,68 152,94" fill="#EF4444" stroke="#FECDD3" strokeWidth="1" />
            <polygon points="152,94 162,72 172,94" fill="#EF4444" stroke="#FECDD3" strokeWidth="1" />
            <polygon points="96,18 106,42 116,18" fill="#EF4444" stroke="#FECDD3" strokeWidth="1" />
            {/* Ninja & flowing scarf */}
            <path d="M 60 80 Q 44 74 30 82" stroke="#F472B6" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            <rect x="58" y="68" width="18" height="22" rx="5" fill="#312E81" stroke="#F9A8D4" strokeWidth="1.8" />
          </>
        );

      // #21 Hầm Ngục 1 Bước (Stone dungeon grid + Hero + Horned Monster + Golden Key)
      case 21:
        return (
          <>
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={56 + c * 32}
                  y={14 + r * 28}
                  width="28"
                  height="24"
                  rx="5"
                  fill={(r + c) % 2 === 0 ? '#252E42' : '#1B2232'}
                  stroke="rgba(255,255,255,0.08)"
                />
              )),
            )}
            {/* Hero */}
            <circle cx="102" cy="82" r="10" fill="#3B82F6" stroke="#BAE6FD" strokeWidth="2" />
            {/* Monster */}
            <rect x="124" y="44" width="20" height="20" rx="6" fill="#DC2626" stroke="#FCA5A5" strokeWidth="1.5" />
            {/* Key */}
            <circle cx="164" cy="26" r="5" fill="none" stroke="#FACC15" strokeWidth="2.5" />
            <line x1="169" y1="26" x2="179" y2="26" stroke="#FACC15" strokeWidth="2.5" />
          </>
        );

      // #22 Thợ Rèn Kiếm 3 Mệnh (Roaring furnace + anvil + glowing molten sword + hammer)
      case 22:
        return (
          <>
            <circle cx="120" cy="64" r="56" fill={`url(#${glowId})`} />
            {/* Anvil */}
            <path d="M 62 74 Q 76 68 92 68 H 170 L 160 88 H 84 Z" fill="#475569" stroke="#94A3B8" strokeWidth="1.5" />
            {/* Glowing hot blade */}
            <polygon points="74,64 166,58 184,64 166,68 74,68" fill="#FDBA74" stroke="#FEF08A" strokeWidth="1.2" />
            <rect x="54" y="62" width="20" height="6" rx="2" fill="#78350F" />
            {/* Hammer */}
            <g transform="translate(136 36) rotate(-28)">
              <rect x="-3" y="0" width="6" height="26" rx="2" fill="#B45309" />
              <rect x="-14" y="-10" width="28" height="13" rx="3" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
            </g>
          </>
        );

      // #23 Đảo Sương Mù Hết Đuốc (Foggy night cutout around flickering torch + emerald chest + campfire)
      case 23:
        return (
          <>
            <circle cx="120" cy="56" r="46" fill={`url(#${glowId})`} />
            {/* Emerald chest */}
            <rect x="148" y="42" width="20" height="16" rx="3" fill="#10B981" stroke="#FDE68A" strokeWidth="1.5" />
            <line x1="148" y1="50" x2="168" y2="50" stroke="#FACC15" strokeWidth="2.5" />
            {/* Campfire */}
            <path d="M 86 68 Q 76 54 86 42 Q 96 54 86 68" fill="#F97316" />
            <path d="M 86 65 Q 81 56 86 50 Q 91 56 86 65" fill="#FEF08A" />
            {/* Explorer */}
            <circle cx="120" cy="58" r="9" fill="#0284C7" stroke="#E0F2FE" strokeWidth="2" />
          </>
        );

      // #24 Thang Máy Quái Vật (Twin arched dungeon lift doors — purple monster vs blue forge)
      case 24:
        return (
          <>
            <line x1="22" y1="0" x2="22" y2="112" stroke="rgba(148,163,184,0.22)" strokeWidth="2.5" />
            <line x1="218" y1="0" x2="218" y2="112" stroke="rgba(148,163,184,0.22)" strokeWidth="2.5" />
            <rect x="44" y="18" width="66" height="78" rx="10" fill="#153552" stroke="#38BDF8" strokeWidth="2.5" />
            <text x="77" y="64" textAnchor="middle" fontSize="22" fontWeight="900" fill="#38BDF8">+2</text>
            <rect x="130" y="18" width="66" height="78" rx="10" fill="#3B1A4E" stroke="#C084FC" strokeWidth="2.5" />
            <g stroke="#E9D5FF" strokeWidth="2.4" strokeLinecap="round">
              <line x1="145" y1="63" x2="157" y2="49" />
              <line x1="157" y1="63" x2="145" y2="49" />
            </g>
            <text x="171" y="64" textAnchor="middle" fontSize="20" fontWeight="900" fill="#E9D5FF">4</text>
          </>
        );

      // #25 Phù Thủy Bài Nguyên Tố (Runic circle + 3 glowing elemental tarot cards: Fire / Water / Leaf)
      case 25:
        return (
          <>
            <circle cx="120" cy="56" r="46" fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1.5" strokeDasharray="6 5" />
            {[
              { x: 34, col: '#EF4444', kind: 'fire' as const },
              { x: 96, col: '#38BDF8', kind: 'water' as const },
              { x: 158, col: '#22C55E', kind: 'leaf' as const },
            ].map((c) => (
              <g key={c.x}>
                <rect x={c.x} y="20" width="48" height="72" rx="9" fill="#1C2347" stroke={c.col} strokeWidth="2.5" />
                <circle cx={c.x + 24} cy="54" r="14" fill={c.col} opacity="0.22" />
                {c.kind === 'fire' && (
                  <path
                    d={`M ${c.x + 24} 42 C ${c.x + 31} 49 ${c.x + 31} 58 ${c.x + 24} 63 C ${c.x + 17} 58 ${c.x + 17} 49 ${c.x + 24} 42 Z`}
                    fill={c.col}
                  />
                )}
                {c.kind === 'water' && (
                  <path
                    d={`M ${c.x + 24} 42 Q ${c.x + 32} 53 ${c.x + 24} 63 Q ${c.x + 16} 53 ${c.x + 24} 42 Z`}
                    fill={c.col}
                  />
                )}
                {c.kind === 'leaf' && (
                  <path
                    d={`M ${c.x + 17} 61 Q ${c.x + 18} 44 ${c.x + 31} 44 Q ${c.x + 30} 61 ${c.x + 17} 61 Z`}
                    fill={c.col}
                  />
                )}
              </g>
            ))}
          </>
        );

      // #26 Quán Trà Đạo Cao Điểm (Shoji lattice + 3 glazed ceramic teapots with rising steam)
      case 26:
        return (
          <>
            <line x1="0" y1="78" x2="240" y2="78" stroke="#C69D6B" strokeWidth="8" />
            {[
              { x: 64, col: '#2F855A' },
              { x: 120, col: '#C05621' },
              { x: 176, col: '#D53F8C' },
            ].map((p) => (
              <g key={p.x}>
                <path d={`M ${p.x - 3} 36 Q ${p.x} 28 ${p.x - 3} 22`} fill="none" stroke="#9C7E66" strokeWidth="2" opacity="0.5" />
                <path d={`M ${p.x + 5} 36 Q ${p.x + 8} 28 ${p.x + 5} 22`} fill="none" stroke="#9C7E66" strokeWidth="2" opacity="0.5" />
                <ellipse cx={p.x} cy="60" rx="18" ry="13" fill={p.col} stroke="#FFFDF8" strokeWidth="1.8" />
                <circle cx={p.x} cy="45" r="3.5" fill={p.col} />
              </g>
            ))}
          </>
        );

      // #27 Lò Gốm Xoay Tay (Curved terracotta vase on spinning wheel + dashed blueprint curve)
      case 27:
        return (
          <>
            <rect x="64" y="90" width="112" height="10" rx="5" fill="#7C6453" />
            {/* Smooth curved clay vase */}
            <path
              d="M 102 22 C 86 40 82 64 96 90 H 144 C 158 64 154 40 138 22 Z"
              fill="#C25634"
              stroke="#8A3B1E"
              strokeWidth="2"
            />
            <ellipse cx="120" cy="22" rx="18" ry="4" fill="#6B2A14" />
            {/* Blueprint dashed target */}
            <path
              d="M 96 22 C 74 42 78 66 94 90 H 146 C 162 66 166 42 144 22 Z"
              fill="none"
              stroke="#1E40AF"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          </>
        );

      // #28 Cân Bằng Hệ Sinh Thái Hồ (Sunlit botanical pond + lily pad + swimming fish + 3 ecosystem bars)
      case 28:
        return (
          <>
            {/* Pond lily & fish silhouettes */}
            <circle cx="44" cy="82" r="14" fill="#16A34A" opacity="0.22" />
            <ellipse cx="196" cy="36" rx="12" ry="5" fill="#0284C7" opacity="0.25" />
            {[
              { x: 66, h: 52, col: '#16A34A' },
              { x: 108, h: 64, col: '#0284C7' },
              { x: 150, h: 42, col: '#D97706' },
            ].map((b) => (
              <g key={b.x}>
                <rect x={b.x} y="16" width="24" height="78" rx="8" fill="rgba(255,255,255,0.75)" stroke="#94C5B5" strokeWidth="1.5" />
                <rect x={b.x + 3} y={91 - b.h} width="18" height={b.h} rx="6" fill={b.col} />
              </g>
            ))}
          </>
        );

      // #29 Điều Phối Ngã Tư Đèn Xanh (Crossroads with crosswalk stripes, traffic lights & glossy cars)
      case 29:
        return (
          <>
            <rect x="98" y="0" width="44" height="112" fill="#2B3544" />
            <rect x="0" y="34" width="240" height="44" fill="#2B3544" />
            {/* Crosswalk */}
            <rect x="103" y="27" width="6" height="6" fill="#E2E8F0" opacity="0.5" />
            <rect x="115" y="27" width="6" height="6" fill="#E2E8F0" opacity="0.5" />
            <rect x="127" y="27" width="6" height="6" fill="#E2E8F0" opacity="0.5" />
            {/* Signals */}
            <circle cx="154" cy="24" r="6" fill="#22C55E" />
            <circle cx="86" cy="88" r="6" fill="#EF4444" />
            {/* Cars */}
            <rect x="113" y="54" width="14" height="22" rx="4" fill="#38BDF8" />
            <rect x="46" y="49" width="22" height="14" rx="4" fill="#F59E0B" />
          </>
        );

      // #31 Lưới Bắt Sét Thiên Lôi (Storm clouds + jagged cyan/gold lightning bolt + copper Tesla coil)
      case 31:
        return (
          <>
            <circle cx="80" cy="18" r="22" fill="#253652" opacity="0.7" />
            <circle cx="150" cy="16" r="26" fill="#253652" opacity="0.7" />
            <polyline points="122,18 112,42 126,56 118,78" fill="none" stroke="#38BDF8" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="122,18 112,42 126,56 118,78" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            <polyline points="184,22 178,48 188,68" fill="none" stroke="#EF4444" strokeWidth="2.5" strokeDasharray="4 4" opacity="0.8" />
            <rect x="96" y="88" width="48" height="12" rx="4" fill="#B45309" stroke="#FDE68A" strokeWidth="1.4" />
            <rect x="108" y="78" width="24" height="8" rx="3" fill="#F59E0B" />
            <circle cx="120" cy="70" r="8" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.6" />
          </>
        );

      // #32 Câu Cá Rồng Biển Sâu (Sampan boat + luminous fishing line + lanternfish + golden sea dragon)
      case 32:
        return (
          <>
            <path d="M 96 18 H 144 L 136 28 H 104 Z" fill="#92400E" stroke="#F59E0B" strokeWidth="1.4" />
            <line x1="120" y1="28" x2="146" y2="74" stroke="#E2E8F0" strokeWidth="1.6" />
            <circle cx="146" cy="74" r="5" fill="none" stroke="#FEF08A" strokeWidth="2" />
            <ellipse cx="78" cy="60" rx="12" ry="7" fill="#14B8A6" />
            <circle cx="94" cy="54" r="2.8" fill="#FEF08A" />
            <path d="M 156 84 Q 176 74 196 86" fill="none" stroke="#F59E0B" strokeWidth="6" strokeLinecap="round" />
            <circle cx="154" cy="84" r="6" fill="#FEF08A" />
            <circle cx="62" cy="90" r="8" fill="#334155" stroke="#EF4444" strokeWidth="1.6" />
          </>
        );

      // #33 Giải Mã Ma Trận Rune (Alchemist stone tray + glowing Fire/Water/Emerald/Star runes)
      case 33:
        return (
          <>
            <rect x="64" y="12" width="112" height="88" rx="10" fill="#D8C9AE" stroke="#A6906F" strokeWidth="2" />
            {[
              ['#EF4444', '#0284C7', '#10B981', '#D97706'],
              ['#0284C7', '#9333EA', '#EF4444', '#10B981'],
              ['#10B981', '#D97706', '#0284C7', '#EF4444'],
            ].map((row, r) =>
              row.map((col, c) => (
                <g key={`${r}-${c}`}>
                  <rect x={72 + c * 25} y={19 + r * 26} width="21" height="22" rx="5" fill="#FFFDF8" stroke="#CBB798" strokeWidth="1.2" />
                  <circle cx={82.5 + c * 25} cy={30 + r * 26} r="6" fill={col} />
                </g>
              )),
            )}
          </>
        );

      // #34 Pháo Đài Tuyến Đường Sắt (Oval iron railway + central bastion depot + armored steam train)
      case 34:
        return (
          <>
            <ellipse cx="120" cy="56" rx="84" ry="40" fill="none" stroke="#64748B" strokeWidth="6" />
            <ellipse cx="120" cy="56" rx="84" ry="40" fill="none" stroke="#CBD5E1" strokeWidth="1.6" strokeDasharray="5 5" />
            <rect x="102" y="42" width="36" height="28" rx="7" fill="#334155" stroke="#F97316" strokeWidth="2" />
            <circle cx="120" cy="56" r="6" fill="#F97316" />
            {/* Locomotive & artillery car */}
            <rect x="106" y="10" width="28" height="14" rx="4" fill="#EA580C" stroke="#FDE68A" strokeWidth="1.5" />
            <rect x="74" y="14" width="24" height="12" rx="4" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.4" />
            <circle cx="212" cy="36" r="6" fill="#EF4444" />
            <line x1="120" y1="17" x2="212" y2="36" stroke="#FDE047" strokeWidth="2" opacity="0.85" />
          </>
        );

      // #35 Điệu Nhảy Đom Đóm Hoa Sen (Moonlit pond lanes + lily pads + pink lotus + jade tree-frog)
      case 35:
        return (
          <>
            {[64, 120, 176].map((x) => (
              <ellipse key={x} cx={x} cy="86" rx="22" ry="9" fill="none" stroke="rgba(148,210,200,0.4)" strokeWidth="1.8" />
            ))}
            <circle cx="64" cy="34" r="14" fill="#15803D" stroke="#4ADE80" strokeWidth="1.5" />
            <circle cx="176" cy="48" r="14" fill="#15803D" stroke="#4ADE80" strokeWidth="1.5" />
            <circle cx="176" cy="48" r="7" fill="#F472B6" />
            <circle cx="176" cy="48" r="3" fill="#FEF08A" />
            {/* Jade frog */}
            <ellipse cx="120" cy="82" rx="12" ry="10" fill="#34D399" stroke="#ECFDF5" strokeWidth="1.6" />
            <circle cx="115" cy="75" r="3" fill="#FEF08A" />
            <circle cx="125" cy="75" r="3" fill="#FEF08A" />
          </>
        );

      // #36 Đấu Sĩ Bóng Trăng (Giant crimson blood moon + bridge + duelist clashing high stance)
      case 36:
        return (
          <>
            <circle cx="178" cy="40" r="26" fill="#E11D48" opacity="0.85" />
            <circle cx="178" cy="40" r="20" fill="#FB7185" opacity="0.6" />
            <rect x="0" y="88" width="240" height="24" fill="#2B1B1D" />
            {/* Hero */}
            <rect x="62" y="56" width="16" height="30" rx="4" fill="#E2E8F0" />
            <path d="M 62 60 Q 44 56 32 64" stroke="#F43F5E" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            <line x1="76" y1="68" x2="106" y2="44" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
            {/* Enemy ronin */}
            <rect x="148" y="56" width="16" height="30" rx="4" fill="#4C1D95" stroke="#FACC15" strokeWidth="1.4" />
            <line x1="150" y1="68" x2="120" y2="44" stroke="#FACC15" strokeWidth="3" strokeLinecap="round" />
          </>
        );

      // #37 Mê Cung Băng Trượt (Crystalline ice grid + carved ice pillars + aurora gem + explorer)
      case 37:
        return (
          <>
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={56 + c * 32}
                  y={14 + r * 28}
                  width="28"
                  height="24"
                  rx="5"
                  fill={(r === 0 && c === 2) || (r === 2 && c === 1) ? '#38BDF8' : '#1A3652'}
                  stroke="rgba(186,230,253,0.3)"
                />
              )),
            )}
            <circle cx="70" cy="82" r="9" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="2" />
            <polygon points="166,18 174,26 166,34 158,26" fill="#34D399" stroke="#D1FAE5" strokeWidth="1.4" />
            <line x1="70" y1="70" x2="70" y2="30" stroke="#7DD3FC" strokeWidth="2" strokeDasharray="4 4" />
          </>
        );

      // #38 Hầm Mỏ Khoan Lõi (Subterranean rock blocks + gold ore + purple crystal + yellow core drill rig)
      case 38:
        return (
          <>
            {[0, 1, 2].map((r) =>
              [0, 1, 2, 3, 4].map((c) => {
                if (r === 0 && c === 2) return null;
                const isMagma = r === 2 && c === 1;
                const isCrystal = r === 1 && c === 3;
                return (
                  <rect
                    key={`${r}-${c}`}
                    x={36 + c * 34}
                    y={24 + r * 26}
                    width="30"
                    height="22"
                    rx="4"
                    fill={isMagma ? '#DC2626' : isCrystal ? '#581C87' : '#4E3524'}
                    stroke="rgba(255,255,255,0.12)"
                  />
                );
              }),
            )}
            {/* Core Drill Rig */}
            <rect x="108" y="16" width="24" height="18" rx="5" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.5" />
            <polygon points="111,34 129,34 120,48" fill="#E2E8F0" />
            <polygon points="153,54 160,61 153,68 146,61" fill="#C084FC" />
          </>
        );

      // #39 Tháp Bài Phép Thuật (Astral dragon spirit + 3 glowing arcane tarot cards)
      case 39:
        return (
          <>
            <polygon points="120,14 142,34 120,48 98,34" fill="#9333EA" stroke="#FACC15" strokeWidth="1.8" />
            <circle cx="114" cy="31" r="2.2" fill="#FEF08A" />
            <circle cx="126" cy="31" r="2.2" fill="#FEF08A" />
            {[
              { x: 46, col: '#EF4444' },
              { x: 100, col: '#38BDF8' },
              { x: 154, col: '#FACC15' },
            ].map((c) => (
              <g key={c.x}>
                <rect x={c.x} y="56" width="40" height="46" rx="6" fill="#241B4B" stroke={c.col} strokeWidth="2" />
                <polygon points={`${c.x + 20},66 ${c.x + 28},76 ${c.x + 20},86 ${c.x + 12},76`} fill={c.col} />
              </g>
            ))}
          </>
        );

      // #40 Tiệm Bánh Nướng Giờ Vàng (3 warm brick bakery ovens + glowing golden loaves + flame)
      case 40:
        return (
          <>
            <rect x="12" y="24" width="216" height="8" rx="3" fill="#B87B44" />
            {[36, 98, 160].map((x, idx) => (
              <g key={x}>
                <rect x={x} y="40" width="46" height="58" rx="8" fill="#9A4B2E" stroke="#D97706" strokeWidth="1.8" />
                <path d={`M ${x + 8} 82 V 62 A 15 15 0 0 1 ${x + 38} 62 V 82 Z`} fill="#2C140A" />
                <ellipse cx={x + 23} cy="78" rx="11" ry="6" fill={idx === 1 ? '#FACC15' : '#D97706'} />
                <rect x={x + 7} y="88" width="32" height="5" rx="2.5" fill={idx === 1 ? '#FACC15' : '#FB923C'} />
              </g>
            ))}
          </>
        );

      // #41 Cung Thủ Rừng Trúc (Bamboo stalks + curved wooden bow + flying arrow + crimson bullseye target)
      case 41:
        return (
          <>
            <rect x="26" y="0" width="8" height="112" fill="#4D7C0F" opacity="0.32" />
            <rect x="206" y="0" width="9" height="112" fill="#4D7C0F" opacity="0.28" />
            <path d="M 48 32 Q 70 56 48 80" fill="none" stroke="#92400E" strokeWidth="4" strokeLinecap="round" />
            <line x1="48" y1="32" x2="48" y2="80" stroke="#CBD5E1" strokeWidth="1.4" />
            <line x1="56" y1="56" x2="132" y2="48" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" />
            <polygon points="132,48 124,43 125,53" fill="#B91C1C" />
            <circle cx="176" cy="48" r="22" fill="#FFFDF8" stroke="#DC2626" strokeWidth="4" />
            <circle cx="176" cy="48" r="12" fill="#DC2626" />
            <circle cx="176" cy="48" r="5" fill="#FACC15" />
          </>
        );

      // #42 Khối Lăng Kính Đổi Chiều (Glowing obsidian prism crystal + refracted cyan/amber/pink beams)
      case 42:
        return (
          <>
            <line x1="20" y1="56" x2="96" y2="56" stroke="#F8FAFC" strokeWidth="3.5" />
            <line x1="138" y1="50" x2="220" y2="26" stroke="#38BDF8" strokeWidth="3" />
            <line x1="142" y1="56" x2="220" y2="56" stroke="#FACC15" strokeWidth="3" />
            <line x1="138" y1="62" x2="220" y2="86" stroke="#F472B6" strokeWidth="3" />
            <polygon points="120,20 152,82 88,82" fill="#312E81" stroke="#38BDF8" strokeWidth="2.4" />
            <polygon points="120,30 140,74 100,74" fill="#6366F1" opacity="0.55" />
          </>
        );

      // #43 Đoàn Thuyền Mây Hộ Tống (Sunlit cloud sea + twin airships + golden convoy balloon)
      case 43:
        return (
          <>
            <circle cx="48" cy="84" r="22" fill="#FFF" opacity="0.65" />
            <circle cx="192" cy="88" r="24" fill="#FFF" opacity="0.6" />
            <ellipse cx="120" cy="44" rx="34" ry="18" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2" />
            <rect x="108" y="64" width="24" height="10" rx="3" fill="#78350F" />
            <ellipse cx="64" cy="56" rx="16" ry="9" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.5" />
            <ellipse cx="178" cy="58" rx="16" ry="9" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.5" />
            <line x1="80" y1="56" x2="104" y2="52" stroke="#FEF08A" strokeWidth="1.5" strokeDasharray="3 3" />
          </>
        );

      // #44 Chuông Chùa Vang Vọng (Suspended bronze temple bell + concentric golden sound ripples)
      case 44:
        return (
          <>
            <circle cx="120" cy="60" r="46" fill="none" stroke="#FACC15" strokeWidth="1.8" opacity="0.28" />
            <circle cx="120" cy="60" r="32" fill="none" stroke="#FACC15" strokeWidth="2.2" opacity="0.52" />
            <rect x="52" y="14" width="136" height="8" rx="3" fill="#78350F" />
            <path d="M 98 34 Q 120 22 142 34 L 150 78 H 90 Z" fill="#D97706" stroke="#FEF08A" strokeWidth="2" />
            <circle cx="120" cy="82" r="6" fill="#FEF08A" />
          </>
        );

      // #45 Thợ Mỏ Hổ Phách Sâu Thẳm (Cavern rock strata + glowing amber crystal + pickaxe)
      case 45:
        return (
          <>
            <rect x="18" y="18" width="204" height="76" rx="10" fill="#2A1C14" stroke="#78350F" strokeWidth="2" />
            <polygon points="120,28 140,56 120,84 100,56" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2" />
            <polygon points="62,40 74,56 62,72 50,56" fill="#D97706" opacity="0.8" />
            <polygon points="178,38 192,56 178,74 164,56" fill="#EA580C" opacity="0.85" />
            <circle cx="120" cy="56" r="6" fill="#FFFBEB" />
          </>
        );

      // #46 Ếch Nhảy Lá Sen (Jade lotus pond + lily pads + blooming pink lotus + leaping emerald frog)
      case 46:
        return (
          <>
            <circle cx="62" cy="70" r="20" fill="#15803D" stroke="#4ADE80" strokeWidth="2" />
            <circle cx="176" cy="52" r="22" fill="#15803D" stroke="#4ADE80" strokeWidth="2" />
            <circle cx="176" cy="52" r="9" fill="#F472B6" />
            <circle cx="176" cy="52" r="4" fill="#FEF08A" />
            <path d="M 74 56 Q 120 14 156 44" fill="none" stroke="#FEF08A" strokeWidth="2.2" strokeDasharray="5 4" />
            <ellipse cx="116" cy="36" rx="14" ry="10" fill="#22C55E" stroke="#ECFDF5" strokeWidth="2" />
            <circle cx="111" cy="30" r="2.8" fill="#FEF08A" />
            <circle cx="121" cy="30" r="2.8" fill="#FEF08A" />
          </>
        );

      // #47 Đồng Hồ Bánh Răng Cổ (Concentric brass clockwork rings + golden alignment notches + hands)
      case 47:
        return (
          <>
            <circle cx="120" cy="56" r="42" fill="none" stroke="#D97706" strokeWidth="6" strokeDasharray="16 6" />
            <circle cx="120" cy="56" r="28" fill="none" stroke="#FACC15" strokeWidth="5" strokeDasharray="12 5" />
            <circle cx="120" cy="56" r="14" fill="#92400E" stroke="#FEF08A" strokeWidth="2" />
            <line x1="120" y1="56" x2="120" y2="20" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
            <line x1="120" y1="56" x2="146" y2="56" stroke="#FDE68A" strokeWidth="2.4" strokeLinecap="round" />
          </>
        );

      // #48 Thành Cát Chắn Sóng (Sunlit beach + golden sandcastle towers + incoming turquoise waves)
      case 48:
        return (
          <>
            <rect x="0" y="68" width="240" height="44" fill="#FDE68A" />
            <path d="M 0 38 Q 36 26 72 38 T 144 38 T 216 38 T 240 38 V 68 H 0 Z" fill="#0EA5E9" opacity="0.72" />
            <rect x="74" y="42" width="24" height="40" rx="2" fill="#D97706" stroke="#FEF3C7" strokeWidth="1.5" />
            <rect x="104" y="34" width="32" height="48" rx="2" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.8" />
            <rect x="142" y="42" width="24" height="40" rx="2" fill="#D97706" stroke="#FEF3C7" strokeWidth="1.5" />
            <polygon points="120,20 132,34 108,34" fill="#E11D48" />
          </>
        );

      // #49 Hợp Xướng Đom Đóm Đêm (Twilight bamboo silhouettes + glowing lime-gold firefly choir orbs)
      case 49:
        return (
          <>
            <rect x="34" y="0" width="8" height="112" fill="#14532D" opacity="0.6" />
            <rect x="196" y="0" width="10" height="112" fill="#14532D" opacity="0.6" />
            {[
              { x: 76, y: 42, r: 10 },
              { x: 120, y: 66, r: 13 },
              { x: 162, y: 38, r: 10 },
            ].map((f) => (
              <g key={f.x}>
                <circle cx={f.x} cy={f.y} r={f.r * 2} fill="#A3E635" opacity="0.2" />
                <circle cx={f.x} cy={f.y} r={f.r} fill="#BEF264" stroke="#FEF9C3" strokeWidth="2" />
              </g>
            ))}
          </>
        );

      // #50 Hầm Ngục Xúc Xắc Ma Thuật (Stone crypt + 3 glowing arcane dice with crisp pips)
      case 50:
        return (
          <>
            {[
              { x: 46, y: 34, col: '#EF4444' },
              { x: 102, y: 26, col: '#FACC15' },
              { x: 158, y: 34, col: '#38BDF8' },
            ].map((d, idx) => (
              <g key={d.x}>
                <rect x={d.x} y={d.y} width="38" height="38" rx="8" fill="#1E293B" stroke={d.col} strokeWidth="2.4" />
                <circle cx={d.x + 19} cy={d.y + 19} r="4" fill={d.col} />
                {idx > 0 && <circle cx={d.x + 10} cy={d.y + 10} r="3" fill={d.col} />}
                {idx > 0 && <circle cx={d.x + 28} cy={d.y + 28} r="3" fill={d.col} />}
              </g>
            ))}
          </>
        );

      // #51 Đấu Diều Cắt Dây (Sunlit sky + crimson diamond kite + rival blue kite + crossing taut strings)
      case 51:
        return (
          <>
            <line x1="60" y1="112" x2="92" y2="54" stroke="#E11D48" strokeWidth="2.2" />
            <line x1="186" y1="112" x2="156" y2="44" stroke="#1D4ED8" strokeWidth="2" strokeDasharray="4 3" />
            <polygon points="92,30 112,52 92,76 72,52" fill="#E11D48" stroke="#FEF08A" strokeWidth="2" />
            <polygon points="156,22 172,42 156,64 140,42" fill="#2563EB" stroke="#BAE6FD" strokeWidth="1.8" />
            <path d="M 92 76 Q 76 86 64 82" fill="none" stroke="#F43F5E" strokeWidth="3.2" strokeLinecap="round" />
          </>
        );

      // #52 Ghép Gạch Đối Xứng (Split ceramic mosaic with vertical brass mirror axis)
      case 52:
        return (
          <>
            <line x1="120" y1="10" x2="120" y2="102" stroke="#C2410C" strokeWidth="2.5" strokeDasharray="5 4" />
            {[
              ['#C2410C', '#1D4ED8'],
              ['#15803D', '#CA8A04'],
            ].map((row, r) =>
              row.map((col, c) => (
                <g key={`${r}-${c}`}>
                  <rect x={48 + c * 30} y={24 + r * 34} width="26" height="28" rx="5" fill={col} stroke="#FFFDF8" strokeWidth="1.5" />
                  <rect x={166 - c * 30} y={24 + r * 34} width="26" height="28" rx="5" fill={col} stroke="#FDE047" strokeWidth="1.5" />
                </g>
              )),
            )}
          </>
        );

      // #53 Thắp Sáng Chuỗi Hải Đăng (Night sea + twin striped lighthouses connected by golden energy beam)
      case 53:
        return (
          <>
            <line x1="72" y1="36" x2="168" y2="44" stroke="#FACC15" strokeWidth="3.5" opacity="0.8" />
            {[
              { x: 72, y: 66 },
              { x: 168, y: 74 },
            ].map((t) => (
              <g key={t.x}>
                <polygon points={`${t.x - 10},${t.y + 18} ${t.x - 6},${t.y - 22} ${t.x + 6},${t.y - 22} ${t.x + 10},${t.y + 18}`} fill="#E2E8F0" />
                <rect x={t.x - 8} y={t.y - 8} width="16" height="8" fill="#DC2626" />
                <circle cx={t.x} cy={t.y - 26} r="7" fill="#FEF08A" />
              </g>
            ))}
            <polygon points="108,88 134,88 128,96 114,96" fill="#92400E" />
            <polygon points="118,86 128,74 128,86" fill="#FEF3C7" />
          </>
        );

      // #54 Vũ Điệu Dải Lụa Đỏ (Deep vermilion stage + swirling crimson silk ribbon + glowing lantern notes)
      case 54:
        return (
          <>
            <path d="M 42 88 Q 84 22 124 62 T 202 26" fill="none" stroke="#F43F5E" strokeWidth="8" strokeLinecap="round" opacity="0.72" />
            <path d="M 42 88 Q 84 22 124 62 T 202 26" fill="none" stroke="#FEF08A" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="84" cy="44" r="10" fill="#FB7185" stroke="#FFF1F2" strokeWidth="2" />
            <circle cx="164" cy="54" r="11" fill="#FACC15" stroke="#FFFBEB" strokeWidth="2" />
          </>
        );

      // #55 Hầm Độc Dược Giả Kim (Emerald cauldron + 3 faceted elemental flasks + shadow slime)
      case 55:
        return (
          <>
            <circle cx="76" cy="64" r="24" fill="#1E293B" stroke="#10B981" strokeWidth="2.5" />
            <ellipse cx="76" cy="48" rx="18" ry="6" fill="#10B981" />
            <circle cx="166" cy="58" r="18" fill="#4C1D95" stroke="#EF4444" strokeWidth="2.2" />
            <circle cx="160" cy="54" r="2.8" fill="#FEF08A" />
            <circle cx="170" cy="54" r="2.8" fill="#FEF08A" />
            <polygon points="120,24 128,34 120,44 112,34" fill="#FACC15" />
          </>
        );

      // #56 Phở Nóng Giờ Cao Điểm (Blue-trimmed ceramic Pho bowl + chopsticks + rising steam + beef & herbs)
      case 56:
        return (
          <>
            <path d="M 110 28 Q 114 20 110 12" fill="none" stroke="#D97706" strokeWidth="2.2" opacity="0.65" />
            <path d="M 128 28 Q 132 20 128 12" fill="none" stroke="#D97706" strokeWidth="2.2" opacity="0.65" />
            <path d="M 74 56 A 46 38 0 0 0 166 56 Z" fill="#F8FAFC" stroke="#1D4ED8" strokeWidth="3" />
            <ellipse cx="120" cy="56" rx="44" ry="12" fill="#D97706" />
            <rect x="98" y="51" width="16" height="7" rx="3" fill="#991B1B" />
            <rect x="122" y="53" width="16" height="7" rx="3" fill="#991B1B" />
            <circle cx="118" cy="57" r="4" fill="#16A34A" />
            <line x1="138" y1="36" x2="188" y2="24" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
          </>
        );

      // #57 Hạc Giấy Lướt Sảnh (Sunlit shoji hall + wooden timber pillars + golden hoop + folded origami crane)
      case 57:
        return (
          <>
            <rect x="158" y="0" width="22" height="34" fill="#7C3F1E" />
            <rect x="158" y="84" width="22" height="28" fill="#7C3F1E" />
            <ellipse cx="169" cy="58" rx="9" ry="20" fill="none" stroke="#F59E0B" strokeWidth="3.5" />
            <polygon points="56,56 106,62 84,72 64,66" fill="#FFFDF8" stroke="#EA580C" strokeWidth="2" />
            <polygon points="72,58 64,34 94,58" fill="#FB923C" />
          </>
        );

      // #58 Nối Chòm Sao Phương Nam (Deep midnight sky + glowing cyan star lines + numbered golden stars)
      case 58:
        return (
          <>
            <polyline points="58,76 102,38 148,66 188,28" fill="none" stroke="#38BDF8" strokeWidth="2.8" />
            {[
              { x: 58, y: 76, n: '1' },
              { x: 102, y: 38, n: '2' },
              { x: 148, y: 66, n: '3' },
              { x: 188, y: 28, n: '4' },
            ].map((st) => (
              <g key={st.n}>
                <circle cx={st.x} cy={st.y} r="10" fill={st.n === '4' ? '#FEF08A' : '#38BDF8'} />
                <text x={st.x} y={st.y + 3.5} textAnchor="middle" fontSize="9" fontWeight="900" fill="#060C1D">{st.n}</text>
              </g>
            ))}
          </>
        );

      // #59 Nghệ Nhân Tỉa Bonsai (Zen bonsai tree in indigo ceramic pot + green foliage + sakura + red thorn)
      case 59:
        return (
          <>
            <polygon points="88,80 152,80 144,100 96,100" fill="#1E3A5F" stroke="#93C5FD" strokeWidth="1.6" />
            <path d="M 120 80 Q 110 56 124 40" fill="none" stroke="#5C3A21" strokeWidth="9" strokeLinecap="round" />
            <ellipse cx="90" cy="48" rx="26" ry="14" fill="#15803D" />
            <ellipse cx="148" cy="46" rx="26" ry="14" fill="#22C55E" />
            <circle cx="92" cy="42" r="6" fill="#F472B6" />
            <line x1="150" y1="36" x2="156" y2="18" stroke="#DC2626" strokeWidth="3.5" strokeLinecap="round" />
          </>
        );

      // #60 Phượng Hoàng Tái Sinh (Volcanic gold-crimson glow + soaring phoenix wings + solar feathers)
      case 60:
        return (
          <>
            <circle cx="120" cy="56" r="46" fill={`url(#${glowId})`} />
            <path d="M 120 26 Q 152 44 176 58 L 136 68 L 120 82 L 104 68 L 64 58 Q 88 44 120 26 Z" fill="#F97316" stroke="#FEF08A" strokeWidth="2.4" />
            <circle cx="120" cy="48" r="7" fill="#FEF08A" />
            <ellipse cx="66" cy="28" rx="5" ry="11" fill="#FACC15" transform="rotate(-24 66 28)" />
            <ellipse cx="174" cy="28" rx="5" ry="11" fill="#FACC15" transform="rotate(24 174 28)" />
          </>
        );

      // #30 Nhà Soạn Nhạc Mưa Rơi (Nocturnal rain courtyard + glowing silver/gold/acid drops + bronze chimes)
      case 30:
      default:
        return (
          <>
            {[
              { x: 54, dropY: 32, col: '#38BDF8', open: true },
              { x: 98, dropY: 48, col: '#FACC15', open: true },
              { x: 142, dropY: 26, col: '#C084FC', open: false },
              { x: 186, dropY: 42, col: '#38BDF8', open: true },
            ].map((lane) => (
              <g key={lane.x}>
                <line x1={lane.x} y1="6" x2={lane.x} y2="84" stroke="rgba(148,163,184,0.18)" strokeWidth="1.2" />
                <path
                  d={`M ${lane.x} ${lane.dropY - 10} Q ${lane.x + 8} ${lane.dropY + 4} ${lane.x} ${lane.dropY + 10} Q ${lane.x - 8} ${lane.dropY + 4} ${lane.x} ${lane.dropY - 10}`}
                  fill={lane.col}
                />
                <g transform={`translate(${lane.x} 86) rotate(${lane.open ? 0 : -28})`}>
                  <rect x="-17" y="-5" width="34" height="10" rx="5" fill={lane.open ? '#E5A93B' : '#64748B'} stroke="#FDE68A" strokeWidth="1" />
                </g>
              </g>
            ))}
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 240 112"
      className="w-full h-full block"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={bgHex} />
          <stop offset="100%" stopColor={isDark ? '#090D16' : bgHex} />
        </linearGradient>
        {usesGlow && (
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.45" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
          </radialGradient>
        )}
      </defs>
      <rect width="240" height="112" fill={`url(#${gradId})`} />
      {renderScene()}
    </svg>
  );
});
