import { useId } from 'react';
import type { DesignVariant } from '../types';

export const isPackaging = (design: DesignVariant) =>
  design.spec.product === 'box' || design.spec.product === 'bag';

export function packagingColors(design: DesignVariant) {
  const kraft = design.spec.paper?.includes('牛皮');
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
  const fontSize = Math.min(37, 344 / Math.max(brand.length, 1));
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
      ) : (
        <>
          {layout === 'classic' && (
            <>
              <rect x="9" y="9" width={width - 18} height={height - 18} fill="none" stroke={colors.accent} strokeWidth="1.1" />
              <rect x="13" y="13" width={width - 26} height={height - 26} fill="none" stroke={colors.accent} opacity=".56" />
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
