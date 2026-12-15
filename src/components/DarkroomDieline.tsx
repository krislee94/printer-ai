import { useState } from 'react';

interface Props {
  size: string;
  optimized: boolean;
}

export default function DarkroomDieline({ size, optimized }: Props) {
  const [showCut, setShowCut] = useState(true);
  const [showFold, setShowFold] = useState(true);
  const [showFoil, setShowFoil] = useState(true);

  const dims = size.replace(/mm/i, '').trim() || (optimized ? '240 × 180 × 63' : '240 × 180 × 65');
  const hLabel = optimized ? '63 mm' : '65 mm';

  return (
    <div className="dk-dieline-card">
      <div className="dk-dieline-bar">
        <div style={{ fontSize: 13, fontWeight: 600 }}>2D 刀版展开图 · 抽屉外封套 + 内托结构</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
          <button
            type="button"
            onClick={() => setShowCut(v => !v)}
            style={{ color: showCut ? '#FDA4AF' : '#787485', display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <span style={{ width: 12, height: 2, background: '#E11D48', display: 'inline-block' }} />
            模切线
          </button>
          <button
            type="button"
            onClick={() => setShowFold(v => !v)}
            style={{ color: showFold ? '#7DD3FC' : '#787485', display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <span style={{ width: 12, height: 0, borderTop: '2px dashed #38BDF8', display: 'inline-block' }} />
            压痕折线
          </button>
          <button
            type="button"
            onClick={() => setShowFoil(v => !v)}
            style={{ color: showFoil ? '#E8C57B' : '#787485', display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <span style={{ width: 12, height: 2, background: '#D4A853', display: 'inline-block' }} />
            烫哑金定位
          </button>
          <span className="dk-mono" style={{ color: 'var(--dk-gold-bright)' }}>
            当前拼版：{optimized ? '5 拼 (91.4%)' : '4 拼 (74.2%)'}
          </span>
        </div>
      </div>

      <div className="dk-dieline-svg-area">
        <svg viewBox="0 0 680 340" width="100%" style={{ maxHeight: 330 }} aria-label="2D 刀版展开图">
          {/* Outer Bleed 3mm */}
          <rect
            x="48"
            y="40"
            width="584"
            height="242"
            rx="4"
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeDasharray="3 4"
            strokeWidth="1"
          />
          <text x="64" y="30" fill="#787485" fontSize="11.5" fontFamily="ui-monospace, monospace">
            出血线 3.0mm · 展平尺寸 {optimized ? '494 × 368 mm' : '498 × 372 mm'}
          </text>

          {/* Cut lines */}
          {showCut && (
            <g stroke="#E11D48" strokeWidth="1.6" fill="rgba(225,29,72,0.04)">
              <path d="M 80 76 L 106 62 L 544 62 L 544 260 L 106 260 L 80 246 Z" />
              <rect x="562" y="84" width="44" height="154" rx="2" fill="rgba(225,29,72,0.03)" />
              <path d="M 544 148 A 14 14 0 0 0 544 174" fill="none" />
            </g>
          )}

          {/* Fold / Crease lines */}
          {showFold && (
            <g stroke="#38BDF8" strokeWidth="1.4" strokeDasharray="6 4">
              <line x1="106" y1="62" x2="106" y2="260" />
              <line x1="162" y1="62" x2="162" y2="260" />
              <line x1="336" y1="62" x2="336" y2="260" />
              <line x1="392" y1="62" x2="392" y2="260" />
              <line x1="162" y1="104" x2="336" y2="104" strokeOpacity="0.45" />
              <line x1="162" y1="218" x2="336" y2="218" strokeOpacity="0.45" />
            </g>
          )}

          {/* Foil & Emboss safe area */}
          {showFoil && (
            <g>
              <rect
                x="194"
                y="124"
                width="110"
                height="70"
                rx="4"
                fill="rgba(212,168,83,0.09)"
                stroke="#D4A853"
                strokeWidth="1.2"
              />
              <path
                d="M 212 162 Q 230 138 249 158 T 286 154"
                fill="none"
                stroke="#E8C57B"
                strokeWidth="2"
              />
              <text x="249" y="209" textAnchor="middle" fill="#E8C57B" fontSize="11" fontFamily="ui-monospace, monospace">
                烫哑金主标 78×42mm + 击凸线纹
              </text>
            </g>
          )}

          {/* Panel labels */}
          <text x="93" y="164" textAnchor="middle" fill="#A6A3B0" fontSize="11">糊口</text>
          <text x="134" y="164" textAnchor="middle" fill="#A6A3B0" fontSize="11">左侧壁</text>
          <text x="249" y="114" textAnchor="middle" fill="#F4F4F5" fontSize="12" fontWeight="600">盒面主视觉区 (240×180)</text>
          <text x="364" y="164" textAnchor="middle" fill="#A6A3B0" fontSize="11">右侧壁</text>
          <text x="468" y="164" textAnchor="middle" fill="#A6A3B0" fontSize="12">底面 (240×180)</text>
          <text x="584" y="164" textAnchor="middle" fill="#A6A3B0" fontSize="11">内托</text>

          {/* Dimensions */}
          <text x="56" y="164" textAnchor="middle" fill="#A6A3B0" fontSize="11.5" fontFamily="ui-monospace, monospace" transform="rotate(-90 56 164)">
            240 mm
          </text>
          <text x="134" y="294" textAnchor="middle" fill="#A6A3B0" fontSize="11.5" fontFamily="ui-monospace, monospace">{hLabel}</text>
          <text x="249" y="294" textAnchor="middle" fill="#F4F4F5" fontSize="11.5" fontFamily="ui-monospace, monospace">180 mm</text>
          <text x="364" y="294" textAnchor="middle" fill="#A6A3B0" fontSize="11.5" fontFamily="ui-monospace, monospace">{hLabel}</text>
          <text x="468" y="294" textAnchor="middle" fill="#A6A3B0" fontSize="11.5" fontFamily="ui-monospace, monospace">180 mm</text>
        </svg>
      </div>

      <div className="dk-dieline-foot">
        <div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>成品外径</div>
          <div className="dk-mono" style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>{dims} mm</div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>推荐开纸规格</div>
          <div className="dk-mono" style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>889 × 1194 mm 大度</div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>纸张利用率</div>
          <div className="dk-mono" style={{ fontSize: 13, fontWeight: 600, marginTop: 2, color: optimized ? '#6EE7B7' : 'var(--dk-gold-bright)' }}>
            {optimized ? '91.4% (5 拼)' : '74.2% (4 拼)'}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>模切精度公差</div>
          <div className="dk-mono" style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>±0.25 mm · 激光刀模</div>
        </div>
      </div>
    </div>
  );
}
