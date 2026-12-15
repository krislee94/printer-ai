import { useId } from 'react';
import type { Estimate } from '../services/pricing';
import type { PaperLine } from '../quotation/model';

const mm = (v: number) => +v.toFixed(1);
export default function Imposition({ paper, result }: { paper: PaperLine; result: Estimate['papers'][number] }) {
  const uid = useId().replace(/:/g,'');
  const { sheetW, sheetH, cols, rows, rotate, max, dx, dy } = result.layout;
  if (!max) return <div className="no-layout">当前规格无法拼版</div>;
  const w = rotate ? dy : dx;
  const h = rotate ? dx : dy;
  const nup = Math.max(0, Math.min(max, Math.floor(result.nup)));
  const fullRows = Math.floor(nup / cols);
  const rem = nup % cols;
  const line = Math.min(1.3, w / 8, h / 8);
  return <div className="imposition">
    <svg viewBox={'0 0 ' + sheetW + ' ' + sheetH} role="img" aria-label={'拼版示意，每张排 ' + nup + ' 个，规则网格最多 ' + max + ' 个'}>
      <defs>
        <pattern id={uid} width={w} height={h} patternUnits="userSpaceOnUse">
          <rect width={w} height={h} stroke="#eff8f5" strokeWidth={line * 2} fill="#bbdfd7"/>
          <rect x={paper.bleed} y={paper.bleed} width={Math.max(0,w-2*paper.bleed)} height={Math.max(0,h-2*paper.bleed)}
            fill="#87c6bb" stroke="#24685f" strokeWidth={line}/>
          <path d={'M' + w*.15 + ' ' + h*.22 + 'h' + w*.26 + 'm-' + w*.26 + ' ' + h*.12 + 'h' + w*.52} stroke="#438c82" strokeWidth={line*1.8}/>
        </pattern>
      </defs>
      <rect width={sheetW} height={sheetH} fill="#fff" />
      <rect width={cols*w} height={rows*h} fill={'url(#' + uid + ')'} opacity=".18"/>
      <rect width={cols*w} height={fullRows*h} fill={'url(#' + uid + ')'}/>
      <rect y={fullRows*h} width={rem*w} height={h} fill={'url(#' + uid + ')'}/>
      <rect y={sheetH - paper.gripper} width={sheetW} height={paper.gripper} fill="#c99342"/>
    </svg>
    <span>{mm(sheetW)} × {mm(sheetH)} mm · {rotate ? '旋转' : '正向'}排版</span>
  </div>;
}
