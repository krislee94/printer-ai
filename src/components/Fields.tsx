import { useState, type ReactNode } from 'react';
import { PRODUCTS } from '../services/catalog';
import type { PrintSpec } from '../types';
import type { Attachment } from '../quotation/model';

export function Field({ label, children, wide = false }: {label: string; children: ReactNode; wide?: boolean}) {
  return <label className={'field' + (wide ? ' span-all' : '')}><span>{label}</span>{children}</label>;
}
export function Num({ label, value, onChange, nullable, min = 0, max, placeholder, step = 'any', disabled = false }: {
  label: string; value: number | null; onChange: (v: number) => void; nullable?: false; min?: number; max?: number;
  placeholder?: string; step?: number | 'any'; disabled?: boolean;
} | {
  label: string; value: number | null; onChange: (v: number | null) => void; nullable: true; min?: number; max?: number;
  placeholder?: string; step?: number | 'any'; disabled?: boolean;
}) {
  // 输入过程中允许空白及小数位。撤销、换档或刷新后，字段和试算必须在同一帧恢复。
  const [typing, setTyping] = useState<string>();
  const text = typing !== undefined && (nullable && typing === '' ? value === null : Number(typing) === value)
    ? typing : String(value ?? '');
  return <Field label={label}>
    <input aria-label={label} type="number" value={text} min={min} max={max} step={step}
      inputMode={step === 1 ? 'numeric' : 'decimal'} disabled={disabled}
      placeholder={placeholder} onChange={e => {
        const raw = e.target.value;
        setTyping(raw);
        if (nullable && raw === '') onChange(null);
        else onChange(Number(raw));
      }} onBlur={() => setTyping(undefined)} />
  </Field>;
}
export function Input({ label, value, onChange, placeholder, wide, max = 120 }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; wide?: boolean; max?: number;
}) {
  return <Field label={label} wide={wide}>
    <input aria-label={label} value={value} placeholder={placeholder} maxLength={max} onChange={e => onChange(e.target.value)} />
  </Field>;
}
export function Select<T extends string>({ label, value, options, onChange, wide }: {
  label: string; value: T; options: readonly T[]; onChange: (v: T) => void; wide?: boolean;
}) {
  return <Field label={label} wide={wide}>
    <select value={value} aria-label={label} onChange={e => onChange(e.target.value as T)}>
      {options.map(x => <option key={x}>{x}</option>)}
    </select>
  </Field>;
}
export function ErrorNote({ message }: { message?: string }) {
  return message ? <div className="warning" role="alert">{message}</div> : null;
}
export function AttachmentLink({ file }: { file?: Attachment }) {
  return file ? <a className="text-link file-link" download={file.name} href={'./api/files/' + file.id}>
    下载 {file.name}（{Math.max(1, Math.round(file.size / 1024))} KB）
  </a> : null;
}
export function quantityText(spec: PrintSpec) {
  return (spec.quantity ?? 0).toLocaleString('zh-CN') + ' ' + PRODUCTS[spec.product!].unit;
}
export function Status({ children }: { children: string }) {
  const tone = /待您确认|已发布|待发布/.test(children) ? 'blue' : /已接受|已登记|客户已接受|启用|已完成/.test(children) ? 'green'
    : /过期|缺价|停用|待补/.test(children) ? 'red' : 'gold';
  return <span className={'status ' + tone}>{children}</span>;
}
export function SectionHead({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return <header className="section-head"><div><h1>{title}</h1>{text && <p>{text}</p>}</div>{children}</header>;
}
