import { useId } from 'react';
import type { DesignVariant } from '../types';

export const isPackaging = (design: DesignVariant) =>
  design.spec.product === 'box' || design.spec.product === 'bag';

export function packagingColors(design: DesignVariant) {
  const kraft = design.spec.paper?.includes('牛皮');
  if (design.spec.paper?.includes('森林绿') && design.spec.colorTheme==='自然绿' && design.layout==='classic') {
    return {bg:'#153D36',primary:'#0E2926',accent:'#CBA965',text:'#E7E2C8'};
  }
  return {
    ...design.palette,
    bg: kraft && design.layout !== 'bold' ? '#c9a46c' : design.palette.bg,
  };
}

/** Shared print artwork, so the flat and dimensional views show the same design. */
export default function PackagingArtwork({ design, secondary = false }: { design: DesignVariant; secondary?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { spec, layout } = design;
  const colors = packagingColors(design);
  const brand = spec.brandName?.trim() || '您的品牌';
  const slogan = spec.slogan?.trim() || (spec.product === 'bag' ? '纸品手提袋' : '品牌包装礼盒');
  const bag = spec.product === 'bag';
  const foil = spec.finishes.includes('烫金') ? 'gold' : spec.finishes.includes('烫银') ? 'silver' : null;
  const emboss = spec.finishes.includes('击凸/压纹');
  const primary = secondary ? colors.bg : colors.text;
  const ink = foil ? 'url(#foil' + id + ')' : primary;
  const width = 240;
  const height = bag ? 300 : 172;
  const titleY = Math.round(height * (layout === 'classic' ? 0.56 : 0.47));
  const fontSize = Math.min(36, 191 / Math.max(brand.length, 1));
  const sealY = Math.round(height * 0.26);

  return (
    <svg viewBox={'0 0 ' + width + ' ' + height} width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={'foil' + id} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor={foil === 'silver' ? '#f5f5f5' : '#e2b456'} />
          <stop offset=".55" stopColor={foil === 'silver' ? '#fff' : '#fff1c0'} />
          <stop offset="1" stopColor={foil === 'silver' ? '#a8a5a1' : '#9f681e'} />
        </linearGradient>
        <filter id={'emb' + id}>
          <feDropShadow dx=".6" dy="1" stdDeviation=".45" floodColor="#222" floodOpacity=".65" />
          <feDropShadow dx="-.5" dy="-.65" stdDeviation=".35" floodColor="#fff" floodOpacity=".6" />
        </filter>
      </defs>
      <rect width={width} height={height} fill={secondary ? colors.primary : colors.bg} />
      {secondary ? (
        <>
          <rect x="13" y="13" width={width - 26} height={height - 26} fill="none" stroke={colors.accent} opacity=".7" />
          <path d={'M95 ' + (height / 2 - 14) + ' h50'} stroke={colors.accent} strokeWidth="1.4" />
          <text x="120" y={height / 2 + 13} textAnchor="middle" fontSize={Math.min(20, fontSize)} fontWeight="650" fill={ink}>{brand}</text>
        </>
      ) : !bag && brand === '山岚茶集' && layout === 'modern' ? (
        <g>
          <circle cx="186" cy="49" r="21" fill="#d79545" />
          <path d="M0 110L25 105 45 93 62 100 115 80 135 86 155 75 168 78 188 66 215 78 240 65V172H0Z" fill="#c5d2b7"/>
          <path d="M0 105L43 118 61 105 74 107 110 94 129 101 143 96 173 101 204 85 240 96V172H0Z" fill="#80a795"/>
          <path d="M0 114L25 125 45 118 64 120 107 107 132 116 159 103 184 112 219 98 240 89V172H0Z" fill="#397663"/>
          <path d="M0 138Q47 117 84 129T171 125Q211 106 240 110V172H0Z" fill="#154c43"/>
          {Array.from({ length:12 }, (_, i) => <path key={i} fill="none" stroke="#dfb875" strokeWidth=".52" opacity=".76"
            d={'M-6 '+(144+i*3)+'Q45 '+(124+i*4)+' 87 '+(136+i*3)+'T173 '+(134+i*2)+'Q211 '+(114+i*2)+' 246 '+(117+i*3)} />)}
          <g fill="#123f35" fontFamily="'Songti SC',serif">
            <text x="19" y="50" fontWeight="800" fontSize="28" letterSpacing="4">山岚茶集</text>
            <text x="21" y="70" fontSize="10" letterSpacing="3.5">云雾高山茶</text>
          </g>
          <rect x="133" y="59" width="13" height="13" rx="1.5" fill="#b3472d"/>
          <text x="139.5" y="69.5" fontFamily="serif" fontWeight="600" textAnchor="middle" fontSize="10" fill="#fff7d9">春</text>
          <text x="21" y="93" fontSize="5.4" fill="#184838" letterSpacing="1.4">SHAN LAN TEA</text>
          <rect x="7" y="7" width="226" height="158" fill="none" stroke="#bf984e" strokeWidth=".7" opacity=".8"/>
        </g>
      ) : (
        <>
          {layout === 'classic' && (
            <>
              <rect x="9" y="9" width={width - 18} height={height - 18} fill="none" stroke={colors.accent} strokeWidth="1.1" />
              <rect x="13" y="13" width={width - 26} height={height - 26} fill="none" stroke={colors.accent} opacity=".56" />
              {spec.paper?.includes('森林绿') && <g fill="none" stroke={colors.accent} strokeWidth=".52">
                {Array.from({length:8},(_,i)=><path key={i} opacity={0.16+0.06*i}
                  d={'M14 '+(46-3*i)+' Q48 '+(18+4*i)+' 83 '+(43-2*i)+' T156 '+(39-2*i)+' T226 '+(40-3*i)}/>)}
              </g>}
              <path d={'M120 ' + (sealY - 15) + ' l15 15 -15 15 -15 -15z'} fill="none" stroke={foil ? ink : colors.accent} strokeWidth="1.2" />
              <circle cx="120" cy={sealY} r="5" fill={foil ? ink : colors.accent} />
            </>
          )}
          {layout === 'modern' && (
            <>
              <rect y={height * .66} width={width} height={height * .34} fill={colors.primary} />
              {Array.from({ length: 7 }, (_, index) => (
                <path
                  key={index}
                  d={'M-12 ' + (height * .75 + index * 5) + ' Q75 ' + (height * .59 + index * 7) + ' 124 ' + (height * .80 + index * 5) + ' T251 ' + (height * .70 + index * 7)}
                  stroke={colors.accent}
                  opacity=".65"
                  fill="none"
                />
              ))}
              <rect x="22" y={height * .18} width="32" height="2" fill={colors.accent} />
            </>
          )}
          {layout === 'bold' && (
            <>
              <circle cx="174" cy={height * .38} r="68" fill={colors.accent} opacity=".55" />
              <path d={'M0 ' + (height * .81) + ' Q104 ' + (height * .19) + ' 240 ' + (height * .74) + ' V' + height + ' H0 Z'} fill={colors.text} opacity=".12" />
              <path d={'M0 ' + (height * .90) + ' Q101 ' + (height * .28) + ' 240 ' + (height * .81)} fill="none" stroke={colors.accent} strokeWidth="1.6" />
            </>
          )}
          <text
            x={layout === 'modern' ? 22 : 120}
            y={titleY}
            textAnchor={layout === 'modern' ? 'start' : 'middle'}
            fontFamily="'Songti SC', SimSun, Georgia, serif"
            fontSize={fontSize}
            fontWeight="700"
            fill={ink}
            filter={emboss ? 'url(#emb' + id + ')' : undefined}
          >{brand}</text>
          <text x={layout === 'modern' ? 22 : 120} y={titleY + 22} textAnchor={layout === 'modern' ? 'start' : 'middle'} fontSize="10" fill={primary} opacity=".82">
            {slogan.slice(0, 23)}
          </text>
          <text x="120" y={height - 24} textAnchor="middle" fontFamily="Georgia, serif" fontSize="9" letterSpacing="2.2" fill={layout === 'modern' ? colors.bg : primary}>
            {bag ? 'PAPER CARRY BAG' : 'PRINTED GIFT BOX'}
          </text>
        </>
      )}
    </svg>
  );
}
