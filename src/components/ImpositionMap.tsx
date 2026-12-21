import { useId } from 'react';
import type { TrialAmount } from '../quotation/trial';

// 按上机纸尺寸绘制，使用 SVG 平铺，超大拼数也无需生成海量节点。
export default function ImpositionMap({plan}:{plan:TrialAmount}) {
  const id=useId().replace(/:/g,'');
  const {layout,nup,max}=plan;
  if (!layout || !nup || nup>max) return null;
  const {sheetW,sheetH,rotated,width,height,bleed,cols,gripper}=layout;
  const w=rotated?height:width, h=rotated?width:height;
  const dx=w+bleed*2,dy=h+bleed*2;
  const full=Math.floor(nup/cols),last=nup%cols;
  const scale=Math.min(240/sheetW,112/sheetH);
  return <svg className="dk-layout-map" viewBox="0 0 260 126" role="img" aria-label={nup+' 拼，纸张利用率 '+layout.usage+'%'}>
    <defs>
      <pattern id={id} patternUnits="userSpaceOnUse" width={dx} height={dy}>
        <rect x={bleed} y={bleed} width={w} height={h} fill="var(--primary-soft)" stroke="var(--primary)" strokeWidth={Math.min(dx,dy)*0.018}/>
      </pattern>
    </defs>
    <g transform={'translate('+(260-sheetW*scale)/2+' '+(126-sheetH*scale)/2+') scale('+scale+')'}>
      <rect width={sheetW} height={sheetH} fill="var(--card)" stroke="var(--muted)" strokeWidth={1/scale}/>
      <path d={'M0 0h'+(cols*dx)+'v'+(full*dy)+'H'+(last*dx)+'v'+(last?dy:0)+'H0Z'} fill={'url(#'+id+')'}/>
      <rect y={sheetH-gripper} width={sheetW} height={gripper} fill="var(--warn)" opacity=".7"/>
    </g>
  </svg>;
}
