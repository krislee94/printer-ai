import { useState } from 'react';
import type { PrintSpec } from '../types';
import type { TrialAmount } from '../quotation/trial';
import { dimensions } from '../services/pricing';
import ImpositionMap from './ImpositionMap';

export default function DarkroomDieline({spec,plan}:{spec:PrintSpec; plan?:TrialAmount}) {
  const [showCut,setShowCut]=useState(true);
  const [showFold,setShowFold]=useState(true);
  const [showFoil,setShowFoil]=useState(true);
  const [w,h,d]=dimensions(spec.size);
  const layout=plan?.layout;
  const box=spec.product==='box' || spec.product==='bag';
  const hasFoil=spec.finishes.includes('烫金') || spec.finishes.includes('烫银');
  const usable=!!layout && !!plan?.nup && plan.nup<=plan.max;
  const flatW=layout?.width || 1,flatH=layout?.height || 1;
  const scale=Math.min(534/flatW,212/flatH);
  const x=(680-flatW*scale)/2,y=(340-flatH*scale)/2;
  const flap=(flatW-2*(w+d))*scale;
  const fold=box && d>0 && flap>=0 && h<=flatH;
  const top=fold ? (spec.product==='box' ? (flatH-h)*scale/2 : 30*scale) : 0;
  const panel=fold ? flap+d*scale : 0;
  const centerX=x+panel+(fold?w:flatW)*scale/2;
  const centerY=y+top+(fold?h:flatH)*scale/2;
  const bleed=(layout?.bleed || 0)*scale;
  return <div className="dk-dieline-card">
    <div className="dk-dieline-bar">
      <div className="dk-dieline-heading">2D {box?'刀版展开':'开料拼版'}图 · 试算示意</div>
      <div className="dk-layers">
        <button type="button" aria-pressed={showCut} onClick={()=>setShowCut(!showCut)}>模切线</button>
        {fold && <button type="button" aria-pressed={showFold} onClick={()=>setShowFold(!showFold)}>压痕折线</button>}
        {hasFoil && <button type="button" aria-pressed={showFoil} onClick={()=>setShowFoil(!showFoil)}>烫印示意</button>}
        <span className="dk-mono">{usable ? plan.nup+' 拼 · '+layout.usage+'%' : '待核对'}</span>
      </div>
    </div>
    <div className="dk-dieline-svg-area">
      {layout ? <svg viewBox="0 0 680 340" width="100%" style={{maxHeight:360}} aria-label="2D 刀版展开图">
        <text x="340" y="28" textAnchor="middle" fill="var(--dk-text-2)" fontSize="13">出血 {layout.bleed} mm · 展平 {flatW} × {flatH} mm</text>
        <rect x={x-bleed} y={y-bleed} width={flatW*scale+bleed*2} height={flatH*scale+bleed*2} stroke="#696675" strokeDasharray="3 4" fill="none"/>
        {showCut && <rect x={x} y={y} width={flatW*scale} height={flatH*scale} stroke="#F43F5E" strokeWidth="1.6" fill="#E11D48" fillOpacity=".05"/>}
        {fold && showFold && <g stroke="var(--info)" strokeWidth="1.4" strokeDasharray="6 4">
          {[flap,panel,panel+w*scale,panel+(w+d)*scale].map((offset,i)=>
            <line key={i} x1={x+offset} y1={y} x2={x+offset} y2={y+flatH*scale}/>)}
          {[top,top+h*scale].map(offset=><line key={offset} x1={x} y1={y+offset} x2={x+flatW*scale} y2={y+offset}/>)}
        </g>}
        {showFoil && hasFoil && <g transform={'translate('+centerX+' '+centerY+') scale('+Math.min(1,(fold?w:flatW)*scale/175,(fold?h:flatH)*scale/105)+')'}>
          <rect x="-55" y="-24" width="110" height="48" rx="4" stroke="#D4A853" fill="#D4A853" fillOpacity=".09"/>
          <path d="M-38 5 Q-16 -20 0 1 T38 -4" stroke="#9b6c23" strokeWidth="2" fill="none"/>
        </g>}
        {fold && w*scale>90 && h*scale>48 && <>
          <text x={centerX} y={centerY-h*scale*.31} fontSize="12" textAnchor="middle" fill="var(--dk-text-1)">主面</text>
          <text x={centerX+(w+d)*scale} y={centerY} fontSize="12" textAnchor="middle" fill="var(--dk-text-2)">背面</text>
        </>}
        {fold && [d,w,d,w].map((n,i)=>n*scale>=38 && <text key={i} x={x+flap+[0,d,d+w,2*d+w][i]*scale+n*scale/2}
          y={y+flatH*scale+26} textAnchor="middle" fill="var(--dk-text-2)" fontSize="12">{n} mm</text>)}
        <text x={x-22} y="170" textAnchor="middle" transform={'rotate(-90 '+(x-22)+' 170)'} fill="var(--dk-text-2)" fontSize="12">{flatH} mm</text>
      </svg> : <span>待核对成品尺寸与原纸开度</span>}
    </div>
    <div className="dk-dieline-foot">
      <div><small>成品规格</small><strong>{spec.size}</strong></div>
      <div><small>原纸规格</small><strong>{plan?.sheet.length?plan.sheet.join(' × ')+' mm':'待核对'}</strong></div>
      <div><small>当前拼版</small><strong>{usable?plan.nup+' 拼 / 上限 '+plan.max:'待核对'}</strong></div>
      <div><small>含加放</small><strong>{plan?.sheets?plan.sheets.toLocaleString()+' 张':'待核对'}</strong></div>
    </div>
    {plan && usable && <ImpositionMap plan={plan}/>}
    <p className="dk-subtle">按首项用纸估算，红色底边为咬口。实际刀线、纸纹和烫印位置需印前复核。</p>
  </div>;
}
