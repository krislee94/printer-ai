import { useEffect, useState } from 'react';
import type { PrintSpec, ProductType } from '../types';
import { changeFinish } from '../quotation/spec';
import { defaultSpec } from '../quotation/recipe';
import { validQty } from '../services/pricing';
import { COLORS, FINISHES, PAPERS, PRODUCTS, STYLES } from '../services/catalog';

interface Props {
  spec: PrintSpec;
  onApply: (spec: PrintSpec) => void;
}

/** 结构化需求卡片：AI 识别结果可视化 + 手动微调 */
export default function SpecCard({ spec, onApply }: Props) {
  const [draft, setDraft] = useState<PrintSpec>(spec);
  useEffect(() => setDraft(spec), [spec]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(spec);
  const set = (p: Partial<PrintSpec>) => setDraft((d) => ({ ...d, ...p }));
  const meta = draft.product ? PRODUCTS[draft.product] : undefined;

  return (
    <div className="card spec-card">
      <div className="card-title">
        印刷规格 <small>可修改</small>
      </div>
      <div className="spec-grid">
        <label>品类
          <select value={draft.product} onChange={(e) => setDraft({
            ...defaultSpec(e.target.value as ProductType), brandName:draft.brandName, slogan:draft.slogan,
            style:draft.style, colorTheme:draft.colorTheme,
          })}>
            {Object.values(PRODUCTS).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </label>
        <label>数量（{meta?.unit}）
          <input type="number" min={1} step={1} value={draft.quantity ?? ''} onChange={(e) => set({ quantity: Number(e.target.value) || undefined })} />
        </label>
        <label>尺寸
          <input value={draft.size ?? ''} onChange={(e) => set({ size: e.target.value })} />
        </label>
        <label>材质
          <select value={draft.paper} onChange={(e) => set({ paper: e.target.value })}>
            {!PAPERS.some((p) => p.name === draft.paper) && draft.paper && <option>{draft.paper}</option>}
            {PAPERS.map((p) => <option key={p.name}>{p.name}</option>)}
          </select>
        </label>
        <label>主色调
          <select value={draft.colorTheme} onChange={(e) => set({ colorTheme: e.target.value })}>
            {COLORS.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
        </label>
        <label>风格
          <select value={draft.style} onChange={(e) => set({ style: e.target.value })}>
            {STYLES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="full">品牌名
          <input value={draft.brandName ?? ''} onChange={(e) => set({ brandName: e.target.value })} />
        </label>
        <label className="full">标语
          <input value={draft.slogan ?? ''} placeholder="留空则按风格自动生成" onChange={(e) => set({ slogan: e.target.value || undefined })} />
        </label>
      </div>
      <div className="finish-list">
        {FINISHES.map((f) => {
          const on = draft.finishes.includes(f.name);
          return (
            <button
              key={f.name}
              className={'chip' + (on ? ' on' : '')}
              aria-pressed={on}
              onClick={() => set(changeFinish(draft,f.name,on ? 'remove' : 'add'))}
            >
              {on ? '✓ ' : ''}{f.name}
            </button>
          );
        })}
      </div>
      {dirty && (
        <div className="spec-actions">
          <button className="btn ghost sm" onClick={() => setDraft(spec)}>撤销</button>
          <button className="btn primary sm" disabled={!validQty(draft.quantity ?? 0) || !draft.size?.trim()} onClick={() => onApply(draft)}>应用并重新生成效果</button>
        </div>
      )}
    </div>
  );
}
