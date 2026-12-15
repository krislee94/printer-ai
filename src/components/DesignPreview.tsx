import { useId } from 'react';
import type { DesignVariant } from '../types';
import PackagingArtwork, { packagingColors } from './PackagingArtwork';

const SLOGANS: Record<string, string> = {
  简约: '少即是多 · 品质之选',
  商务: '专业 · 诚信 · 共赢',
  国潮: '东方美学 · 匠心传承',
  科技: '智领未来 · 创新无限',
  可爱: '甜蜜每一天',
  复古: '经典永流传',
  奢华: '尊享非凡品味',
  文艺: '生活需要一点诗意',
};

interface Props {
  design: DesignVariant;
  className?: string;
}

/**
 * 印刷效果图渲染器（SVG，矢量可无损缩放）
 * 根据 品类 × 版式 × 配色 × 工艺 组合实时渲染，模拟实物效果。
 */
export default function DesignPreview({ design, className }: Props) {
  const rid = useId().replace(/:/g, '');
  const { layout, spec } = design;
  // 牛皮纸：底色替换为牛皮色，模拟真实材质
  const c = packagingColors(design);
  const brand = spec.brandName || '您的品牌';
  const slogan = spec.slogan || SLOGANS[spec.style ?? '简约'] || SLOGANS['简约'];
  const fin = spec.finishes;
  const gold = fin.includes('烫金');
  const silver = fin.includes('烫银');
  const uv = fin.includes('局部UV');
  const gloss = fin.includes('覆亮膜');
  const matte = fin.includes('覆哑膜');
  const emboss = fin.includes('击凸/压纹');
  const brandFill = gold ? `url(#gold${rid})` : silver ? `url(#silver${rid})` : c.primary;
  const initial = brand.trim().charAt(0) || '印';

  const defs = (
    <defs>
      <linearGradient id={`gold${rid}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f9e29c" />
        <stop offset="0.45" stopColor="#d4a537" />
        <stop offset="0.55" stopColor="#fff1c1" />
        <stop offset="1" stopColor="#b07f1f" />
      </linearGradient>
      <linearGradient id={`silver${rid}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f5f5f5" />
        <stop offset="0.5" stopColor="#a8a8a8" />
        <stop offset="0.6" stopColor="#ffffff" />
        <stop offset="1" stopColor="#8a8a8a" />
      </linearGradient>
      <linearGradient id={`sheen${rid}`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity={gloss ? 0.35 : 0.12} />
        <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <filter id={`emb${rid}`}>
        <feDropShadow dx="0.8" dy="0.8" stdDeviation="0.4" floodColor="#000" floodOpacity="0.35" />
        <feDropShadow dx="-0.6" dy="-0.6" stdDeviation="0.3" floodColor="#fff" floodOpacity="0.7" />
      </filter>
      <filter id={`uv${rid}`}>
        <feDropShadow dx="0" dy="0" stdDeviation="1.2" floodColor="#fff" floodOpacity="0.9" />
      </filter>
      <filter id={`grain${rid}`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" />
        <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.06 0" />
        <feComposite in2="SourceGraphic" operator="in" />
      </filter>
    </defs>
  );

  const brandFilter = emboss ? `url(#emb${rid})` : uv ? `url(#uv${rid})` : undefined;

  const Logo = ({ x, y, r, fill = c.primary, color = c.bg }: { x: number; y: number; r: number; fill?: string; color?: string }) => (
    <g filter={brandFilter}>
      <circle cx={x} cy={y} r={r} fill={gold ? `url(#gold${rid})` : fill} />
      <circle cx={x} cy={y} r={r * 0.78} fill="none" stroke={color} strokeWidth={r * 0.06} opacity={0.6} />
      <text x={x} y={y + r * 0.38} textAnchor="middle" fontSize={r * 1.05} fontWeight={700} fill={color}>
        {initial}
      </text>
    </g>
  );

  const Finish = ({ w, h }: { w: number; h: number }) => (
    <>
      {matte && <rect width={w} height={h} filter={`url(#grain${rid})`} fill="#000" opacity={0.6} />}
      <rect width={w} height={h} fill={`url(#sheen${rid})`} pointerEvents="none" />
    </>
  );

  const ImgPh = ({ x, y, w, h, fill = c.accent }: { x: number; y: number; w: number; h: number; fill?: string }) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={fill} opacity={0.25} />
      <path d={`M${x + w * 0.1} ${y + h * 0.85} L${x + w * 0.38} ${y + h * 0.4} L${x + w * 0.58} ${y + h * 0.68} L${x + w * 0.72} ${y + h * 0.52} L${x + w * 0.92} ${y + h * 0.85} Z`} fill={fill} opacity={0.55} />
      <circle cx={x + w * 0.75} cy={y + h * 0.27} r={Math.min(w, h) * 0.09} fill={fill} opacity={0.7} />
    </g>
  );

  let body: JSX.Element;
  let vb = '0 0 300 410';

  switch (spec.product) {
    case 'businessCard': {
      vb = '0 0 360 216';
      body =
        layout === 'classic' ? (
          <g>
            <rect width={360} height={216} fill={c.bg} />
            <Logo x={180} y={70} r={26} />
            <text x={180} y={128} textAnchor="middle" fontSize={22} fontWeight={700} fill={brandFill} filter={brandFilter}>{brand}</text>
            <text x={180} y={150} textAnchor="middle" fontSize={10} fill={c.text} opacity={0.7} letterSpacing={2}>{slogan}</text>
            <line x1={120} y1={166} x2={240} y2={166} stroke={c.accent} strokeWidth={1} />
            <text x={180} y={188} textAnchor="middle" fontSize={9} fill={c.text} opacity={0.75}>张经理 · 138 0000 8888 · hello@brand.com</text>
          </g>
        ) : layout === 'modern' ? (
          <g>
            <rect width={360} height={216} fill={c.bg} />
            <rect width={120} height={216} fill={c.primary} />
            <rect x={120} width={6} height={216} fill={c.accent} />
            <Logo x={60} y={108} r={30} fill={c.bg} color={c.primary} />
            <text x={150} y={70} fontSize={20} fontWeight={700} fill={gold || silver ? brandFill : c.text} filter={brandFilter}>{brand}</text>
            <text x={150} y={90} fontSize={9} fill={c.text} opacity={0.6} letterSpacing={1.5}>{slogan}</text>
            <text x={150} y={130} fontSize={13} fontWeight={600} fill={c.text}>张 明</text>
            <text x={196} y={130} fontSize={9} fill={c.text} opacity={0.6}>市场总监</text>
            {['☎ 138 0000 8888', '✉ hello@brand.com', '⌂ 深圳市南山区科技园'].map((t, i) => (
              <text key={i} x={150} y={154 + i * 15} fontSize={9} fill={c.text} opacity={0.75}>{t}</text>
            ))}
          </g>
        ) : (
          <g>
            <rect width={360} height={216} fill={c.bg} />
            <circle cx={320} cy={30} r={120} fill={c.accent} opacity={0.85} />
            <circle cx={40} cy={210} r={60} fill={c.text} opacity={0.12} />
            <text x={28} y={110} fontSize={32} fontWeight={800} fill={gold || silver ? brandFill : c.text} filter={brandFilter}>{brand}</text>
            <text x={30} y={136} fontSize={10} fill={c.text} opacity={0.85} letterSpacing={3}>{slogan}</text>
            <text x={30} y={186} fontSize={9} fill={c.text} opacity={0.85}>张明 · 138 0000 8888</text>
          </g>
        );
      body = (<g>{body}<Finish w={360} h={216} /></g>);
      break;
    }

    case 'box': {
      vb = '0 0 360 300';
      // 等轴测：正面、侧面、顶面
      const front = 'M40 110 L220 140 L220 280 L40 250 Z';
      const side = 'M220 140 L320 100 L320 240 L220 280 Z';
      const top = 'M40 110 L140 70 L320 100 L220 140 Z';
      body = (
        <g>
          <ellipse cx={185} cy={282} rx={150} ry={12} fill="#000" opacity={0.12} />
          <path d={top} fill={layout === 'bold' ? c.accent : c.primary} />
          <path d={side} fill={c.primary} />
          <path d={side} fill="#000" opacity={0.25} />
          <path d={front} fill={c.bg} />
          <g transform="matrix(1 0.1667 0 1 40 110)">
            <svg width={180} height={140}><PackagingArtwork design={design} /></svg>
          </g>
          <path d={front} fill={`url(#sheen${rid})`} />
          <path d="M140 70 L140 72 L230 86" stroke="#fff" opacity={0.3} fill="none" />
          <g transform="matrix(1 -0.4 0 1 220 140)" opacity={0.9}>
            <text x={50} y={70} textAnchor="middle" fontSize={13} fontWeight={700} fill={c.bg}>{brand}</text>
          </g>
        </g>
      );
      break;
    }

    case 'bag': {
      vb = '0 0 300 360';
      body = (
        <g>
          <ellipse cx={150} cy={345} rx={120} ry={10} fill="#000" opacity={0.12} />
          <path d="M95 110 C95 40 185 40 185 110" fill="none" stroke={c.text} strokeWidth={5} opacity={0.75} />
          <path d="M120 110 C120 55 210 55 210 110" fill="none" stroke={c.text} strokeWidth={5} opacity={0.5} />
          <path d="M210 100 L250 115 L250 335 L210 340 Z" fill={c.primary} />
          <path d="M210 100 L250 115 L250 335 L210 340 Z" fill="#000" opacity={0.25} />
          <svg x={50} y={100} width={160} height={240}><PackagingArtwork design={design} /></svg>
          <path d="M50 100 L210 100 L210 340 L50 340 Z" fill={`url(#sheen${rid})`} />
          <circle cx={100} cy={116} r={3} fill={c.text} opacity={0.6} />
          <circle cx={160} cy={116} r={3} fill={c.text} opacity={0.6} />
        </g>
      );
      break;
    }

    case 'coupon':
    case 'packCard': {
      const isVoucher = spec.product === 'coupon';
      vb = '0 0 400 168';
      const x = layout === 'classic' ? 141 : 39;
      const fill = layout === 'modern' ? c.primary : c.bg;
      const alt = layout === 'modern' ? c.bg : c.primary;
      body = <g>
        <rect x="2" y="3" width="396" height="162" rx="6" fill={fill}/>
        <path d="M286 3H392Q398 3 398 10V158Q398 165 391 165H286Z" fill={alt}/>
        <rect x="10" y="11" width="266" height="146" rx="3" fill="none" stroke={c.accent} strokeWidth="1.6"/>
        {Array.from({length:13},(_,i)=><path key={i} d={'M13 '+ (130+i*2)+'Q78 '+(78+i*4)+' 142 '+(135+i)+'T272 '+(123+i*2)} fill="none" stroke={c.accent} opacity=".55" strokeWidth=".9"/>)}
        <path d="M286 10V159" stroke={c.accent} strokeWidth="2" strokeDasharray="4 4"/>
        <text x={x} y="48" fill={alt} textAnchor={layout === 'classic'?'middle':'start'} fontSize={17} letterSpacing="2">{brand.slice(0,10)}</text>
        <text x={x} y="98" fontFamily="Songti SC,serif" textAnchor={layout === 'classic'?'middle':'start'} fontSize="38" fontWeight="800" letterSpacing="6" fill={gold||silver?brandFill:alt}>
          {isVoucher?'兑换券':'包装卡'}
        </text>
        <text x="342" y="50" fontSize="14" textAnchor="middle" fill={fill} letterSpacing="4">{isVoucher?'副券':'挂签'}</text>
        {Array.from({length:24},(_,i)=><rect key={i} x={306+i*3} y="72" width={i%3===1?2:1} height="40" fill={fill}/>)}
        <text x="342" y="132" fontSize="11" textAnchor="middle" fill={fill} letterSpacing="2">010028</text>
        <Finish w={400} h={168}/>
      </g>;
      break;
    }
    case 'badge': {
      vb = '0 0 300 300';
      const face = layout === 'modern' ? c.bg : c.primary;
      const ink = layout === 'modern' ? c.primary : c.bg;
      body = <g>
        <circle cx="150" cy="155" r="131" fill="#72542b"/>
        <circle cx="150" cy="150" r="131" fill={'url(#gold' + rid + ')'}/>
        <circle cx="150" cy="150" r="119" fill={face} stroke="#715633" strokeWidth="2"/>
        <circle cx="150" cy="150" r="108" stroke={ink} fill="none" strokeDasharray="1 5" strokeWidth="3"/>
        <circle cx="150" cy="150" r="92" stroke={'url(#gold' + rid + ')'} strokeWidth="2" fill="none"/>
        <path d="m150 73 12 26 29 4-21 21 5 29-25-14-26 14 6-29-21-21 29-4Z" fill={'url(#gold' + rid + ')'}/>
        <text x="150" y="192" fontSize={Math.min(30,140/brand.length)} fontWeight="800" fill={ink} textAnchor="middle">{brand}</text>
        <text x="150" y="216" fontSize="11" fill={ink} textAnchor="middle" letterSpacing="3">纪念章</text>
        <circle cx="150" cy="150" r="130" fill={'url(#sheen' + rid + ')'}/>
      </g>;
      break;
    }

    case 'sticker': {
      vb = '0 0 300 300';
      body = (
        <g>
          <circle cx={150} cy={152} r={128} fill="#000" opacity={0.1} />
          <circle cx={150} cy={148} r={128} fill={layout === 'bold' ? c.bg : c.primary} />
          <circle cx={150} cy={148} r={104} fill={layout === 'bold' ? c.accent : c.bg} />
          <path id={`arc${rid}`} d="M 34 148 A 116 116 0 0 1 266 148" fill="none" />
          <text fontSize={13} fill={layout === 'bold' ? c.text : c.bg} letterSpacing={3}>
            <textPath href={`#arc${rid}`} startOffset="50%" textAnchor="middle">{slogan}</textPath>
          </text>
          {layout !== 'modern' && <Logo x={150} y={110} r={24} fill={layout === 'bold' ? c.bg : c.primary} color={layout === 'bold' ? c.accent : c.bg} />}
          <text x={150} y={layout === 'modern' ? 158 : 170} textAnchor="middle" fontSize={layout === 'modern' ? 30 : 24} fontWeight={800} fill={layout === 'bold' && !gold && !silver ? c.bg : brandFill} filter={brandFilter}>{brand}</text>
          <text x={150} y={200} textAnchor="middle" fontSize={9} fill={layout === 'bold' ? c.bg : c.text} opacity={0.6} letterSpacing={2}>★ QUALITY ★</text>
          <circle cx={150} cy={148} r={128} fill={`url(#sheen${rid})`} />
        </g>
      );
      break;
    }

    default: {
      // 宣传单 / 海报 / 画册
      const isBrochure = spec.product === 'brochure';
      const W = 300, H = 410;
      const content =
        layout === 'classic' ? (
          <g>
            <rect width={W} height={H} fill={c.bg} />
            <rect width={W} height={70} fill={c.primary} />
            <Logo x={40} y={35} r={18} fill={c.bg} color={c.primary} />
            <text x={66} y={41} fontSize={16} fontWeight={700} fill={gold || silver ? brandFill : c.bg} filter={brandFilter}>{brand}</text>
            <text x={W / 2} y={115} textAnchor="middle" fontSize={26} fontWeight={800} fill={c.text}>{isBrochure ? '企业宣传画册' : '品质 · 匠心'}</text>
            <text x={W / 2} y={137} textAnchor="middle" fontSize={10} fill={c.text} opacity={0.65} letterSpacing={2}>{slogan}</text>
            <ImgPh x={30} y={155} w={240} h={130} />
            {['精选材质', '专业工艺', '极速交付'].map((t, i) => (
              <g key={t}>
                <circle cx={60 + i * 90} cy={312} r={14} fill={c.accent} opacity={0.8} />
                <text x={60 + i * 90} y={344} textAnchor="middle" fontSize={10} fill={c.text}>{t}</text>
              </g>
            ))}
            <rect y={370} width={W} height={40} fill={c.primary} />
            <text x={W / 2} y={394} textAnchor="middle" fontSize={10} fill={c.bg}>咨询热线 400-888-0000 · www.brand.com</text>
          </g>
        ) : layout === 'modern' ? (
          <g>
            <rect width={W} height={H} fill={c.bg} />
            <rect x={170} y={0} width={130} height={260} fill={c.primary} />
            <ImgPh x={190} y={40} w={90} h={180} fill={c.bg} />
            <text x={24} y={50} fontSize={10} fill={c.text} opacity={0.5} letterSpacing={3}>{isBrochure ? 'BROCHURE 2026' : 'NEW ARRIVAL'}</text>
            <text x={24} y={100} fontSize={30} fontWeight={800} fill={gold || silver ? brandFill : c.text} filter={brandFilter}>{brand.slice(0, 4)}</text>
            {brand.length > 4 && <text x={24} y={136} fontSize={30} fontWeight={800} fill={gold || silver ? brandFill : c.text}>{brand.slice(4, 8)}</text>}
            <line x1={24} y1={160} x2={70} y2={160} stroke={c.accent} strokeWidth={3} />
            <text x={24} y={184} fontSize={10} fill={c.text} opacity={0.7}>{slogan}</text>
            {[0, 1, 2, 3].map((i) => (
              <rect key={i} x={24} y={204 + i * 12} width={120 - i * 18} height={4} rx={2} fill={c.text} opacity={0.15} />
            ))}
            <rect x={24} y={290} width={252} height={1} fill={c.text} opacity={0.15} />
            {['品牌', '服务', '联系'].map((t, i) => (
              <g key={t}>
                <text x={24 + i * 88} y={316} fontSize={11} fontWeight={700} fill={c.primary}>{`0${i + 1}`}</text>
                <text x={24 + i * 88} y={334} fontSize={10} fill={c.text}>{t}</text>
                <rect x={24 + i * 88} y={344} width={60} height={3} fill={c.text} opacity={0.12} />
                <rect x={24 + i * 88} y={352} width={44} height={3} fill={c.text} opacity={0.12} />
              </g>
            ))}
            <Logo x={262} y={378} r={14} />
          </g>
        ) : (
          <g>
            <rect width={W} height={H} fill={c.bg} />
            <path d={`M0 0 L${W} 0 L${W} 140 L0 230 Z`} fill={c.accent} opacity={0.9} />
            <path d={`M0 260 L${W} 170 L${W} 200 L0 290 Z`} fill={c.text} opacity={0.15} />
            <text x={24} y={90} fontSize={38} fontWeight={900} fill={gold || silver ? brandFill : c.text} filter={brandFilter}>{brand.slice(0, 5)}</text>
            <text x={24} y={124} fontSize={14} fontWeight={700} fill={c.text}>{slogan}</text>
            <g transform="translate(225 285) rotate(-12)">
              <circle r={48} fill={c.accent} />
              <circle r={42} fill="none" stroke={c.bg} strokeDasharray="3 3" />
              <text y={-4} textAnchor="middle" fontSize={14} fontWeight={800} fill={c.bg}>限时</text>
              <text y={16} textAnchor="middle" fontSize={14} fontWeight={800} fill={c.bg}>8 折</text>
            </g>
            <ImgPh x={24} y={250} w={150} h={100} fill={c.text} />
            <text x={24} y={385} fontSize={10} fill={c.text}>扫码关注 · 400-888-0000</text>
            <rect x={150} y={370} width={24} height={24} fill={c.text} opacity={0.8} />
          </g>
        );
      if (isBrochure) {
        vb = '0 0 330 430';
        body = (
          <g>
            <rect x={14} y={14} width={W} height={H} fill="#000" opacity={0.08} />
            <rect x={10} y={10} width={W} height={H} fill="#fff" stroke="#ddd" />
            <rect x={6} y={6} width={W} height={H} fill="#fff" stroke="#ddd" />
            <g transform="translate(2 2)">
              {content}
              <rect width={10} height={H} fill="#000" opacity={0.08} />
              <Finish w={W} h={H} />
            </g>
          </g>
        );
      } else {
        body = (<g>{content}<Finish w={W} h={H} /></g>);
      }
    }
  }

  return (
    <svg className={className} viewBox={vb} xmlns="http://www.w3.org/2000/svg" fontFamily="'PingFang SC','Microsoft YaHei',sans-serif">
      {defs}
      {body}
    </svg>
  );
}
