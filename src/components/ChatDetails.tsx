import { Link } from 'react-router-dom';
import { useTrial } from '../atelier/useTrial';
import { canRevise, type ChatDraft } from '../quotation/conversation';
import type { PublicInquiry } from '../quotation/model';
import { usePortal } from '../quotation/session';
import { attributesText, finishText } from '../quotation/spec';
import { PRODUCTS } from '../services/catalog';
import { validQty } from '../services/pricing';
import { fmtDate, fmtTime, money } from '../services/utils';
import type { PrintSpec } from '../types';
import DesignPreview from './DesignPreview';
import { AttachmentLink, quantityText, Status } from './Fields';
import Icon from './Icon';
import QuotePanel from './QuotePanel';

export const detailTabs = { summary: '订单摘要', quote: '报价单', files: '文件' };
export type DetailTab = keyof typeof detailTabs;

export function SpecList({ spec }: { spec: PrintSpec }) {
  return <dl className="pc-spec">
    <dt>产品</dt><dd>{spec.product ? PRODUCTS[spec.product].name : '待选择'}</dd>
    <dt>数量</dt><dd>{spec.product && spec.quantity !== undefined ? quantityText(spec) : spec.quantity ?? '待填写'}</dd>
    <dt>尺寸</dt><dd>{spec.size || '待填写'}</dd>
    <dt>材质</dt><dd>{spec.paper || '待填写'}</dd>
    {attributesText(spec) && <><dt>印制</dt><dd>{attributesText(spec)}</dd></>}
    <dt>工艺</dt><dd>{finishText(spec)}</dd>
  </dl>;
}

export function DraftCard({ draft, revise, onReview }: { draft: ChatDraft; revise: boolean; onReview: () => void }) {
  const { templates, catalogRevision, simulation } = usePortal();
  const { spec, templateId } = draft;
  const available = templates.some(t => t.id === templateId && t.product === spec.product);
  const ready = available && validQty(spec.quantity ?? 0) && !!spec.paper && !!spec.size;
  const { trial, trialError, retryTrial } = useTrial({ spec, templateId }, catalogRevision, simulation.settings.r1 !== false, ready);
  const total = trial?.current.total;
  return <div className="pc-ticket">
    <div className="pc-between"><b>{revise ? '需求变更' : '询价草稿'}</b><span>未提交</span></div>
    <SpecList spec={spec} />
    {!available ? <p>请选择可用的产品模板。</p> :
      !ready ? <p>请核对数量、尺寸和材质。</p> :
      trialError ? <button className="text-link" onClick={retryTrial}>{trialError} · 重试</button> :
      total === undefined ? <p>正在试算…</p> :
      total === null ? <p>该规格需要人工核价。</p> :
      <div className="pc-between"><span>模板参考价</span><strong>{money(total)}</strong></div>}
    <button className="pc-primary" onClick={onReview}>{revise ? '核对变更' : '核对询价需求'}<Icon name="arrow" size={15}/></button>
  </div>;
}

export function InquiryCard({ inquiry: q, onOpen }: { inquiry: PublicInquiry; onOpen: () => void }) {
  const { request, offer } = q;
  return <button className="pc-ticket pc-receipt" onClick={onOpen}>
    <span className="pc-between"><b>{offer ? '正式报价单' : '询价单'} · V{q.version}</b><Status>{q.status}</Status></span>
    <span className="pc-art-row">
      {request.design && <span className="pc-art"><DesignPreview design={request.design} /></span>}
      <span><b>{request.name} · {quantityText(request.spec)}</b>
        <small>{request.spec.size} · {offer?.paper || request.spec.paper}</small>
        <small>{finishText(request.spec)}</small>
      </span>
    </span>
    {offer && <strong>{money(offer.total)}</strong>}
    <span className="pc-between"><span>{offer ? '查看正式报价' : '查看询价进度'}</span><Icon name="arrow" size={16}/></span>
  </button>;
}

type Props = {
  inquiry?: PublicInquiry;
  draft?: ChatDraft;
  tab: DetailTab;
  open: (tab: DetailTab) => void;
  review: () => void;
  revise: () => void;
  upload: () => void;
  close: () => void;
};

export default function ChatDetails({ inquiry: q, draft, tab, open, review, revise, upload, close }: Props) {
  const r = q?.request;
  const editing = tab === 'summary' && draft;
  const spec = editing ? draft.spec : r?.spec;
  return <aside className="pc-details" aria-label="询价详情">
    <div className="pc-tabs">
      {Object.entries(detailTabs).map(([key, title]) =>
        <button key={key} aria-pressed={tab === key} onClick={() => open(key as DetailTab)}>
          {key === 'summary' && draft ? '需求草稿' : title}
        </button>)}
      <button className="pc-return" onClick={close} aria-label="返回聊天">×</button>
    </div>
    <div className="pc-info" key={tab}>
      {tab === 'files' ? <>
        <h3>询价附件</h3>
        {r?.file ? <AttachmentLink file={r.file}/> : <p>暂无已提交的附件</p>}
        {q && r?.design && <Link className="pc-art-row pc-file" to={'/preview/' + r.design.id + '?from=' + q.id}>
          <span className="pc-art"><DesignPreview design={r.design}/></span>
          <span>效果稿<small>{r.design.name}</small></span><Icon name="arrow" size={14}/>
        </Link>}
        <button className="pc-upload" onClick={upload}><Icon name="upload"/>{q ? '带附件新建询价' : '上传文件询价'}</button>
        <p>支持 PDF、图片、Office 文件等，单个文件不超过 10 MB。{q && '上传后另建询价，保留原单。'}</p>
      </> : tab === 'quote' && q ? <>
        <div className="pc-between no-print"><span>{q.id} · V{q.version}</span><Status>{q.status}</Status></div>
        {draft && <p className="warning no-print">下方为已提交版本。聊天中的草稿尚未提交。</p>}
        <QuotePanel key={q.offer?.id ?? q.version} q={q} onRevise={revise}/>
      </> : spec ? <>
        <div className="pc-client">
          <span className="pc-initial">{(editing ? draft.customer : r?.customer)?.slice(0, 1)}</span>
          <div><h3>{editing ? draft.customer : r?.customer}</h3>
            <p>{editing ? '草稿 · 仅在本次会话中保留' : q?.id + ' · V' + q?.version}</p>
          </div>
        </div>
        <SpecList spec={spec} />
        {editing ? <>
          <p>未指定的规格按产品模板补齐，请在提交前核对。</p>
          <button className="pc-primary" onClick={review}>{canRevise(q, draft) ? '核对变更' : '核对询价需求'}</button>
          {q && <button className="pc-secondary" onClick={() => open('quote')}>查看已提交版本</button>}
        </> : q && r && <>
          <dl className="pc-spec">
            <dt>希望交期</dt><dd>{r.due || '待商定'}</dd>
            {r.po && <><dt>采购单号</dt><dd>{r.po}</dd></>}
            <dt>更新于</dt><dd>{fmtTime(q.updated)}</dd>
          </dl>
          <div className="pc-offer">
            <div className="pc-between"><b>{q.offer ? '报价总额' : '询价进度'}</b><Status>{q.status}</Status></div>
            {q.offer ? <>
              <strong>{money(q.offer.total)}</strong>
              <p>约 ¥{q.offer.unitPrice.toFixed(4)} / {PRODUCTS[r.spec.product!].unit}</p>
              {q.status === '待您确认' && <p>有效至 {fmtDate(q.offer.expires)} {fmtTime(q.offer.expires, false)}</p>}
            </> : <p>{q.status === '已过期' ? '需要重新核价后再确认。' : '核价完成并发布后，可在这里查看正式报价。'}</p>}
            <button className="pc-primary" onClick={() => open('quote')}>{q.offer ? '查看报价单' : '查看进度'}</button>
          </div>
          <Link className="pc-secondary" to={'/inquiries/' + q.id}>完整询价详情<Icon name="arrow" size={15}/></Link>
        </>}
      </> : <>
        <h3>{tab === 'quote' ? '尚未生成报价单' : '新建询价'}</h3>
        <p>在聊天中发送产品、数量、尺寸、材质和工艺，或直接填写询价单。提交后可在这里跟进报价。</p>
        <button className="pc-primary" onClick={review}>填写询价单</button>
      </>}
    </div>
  </aside>;
}
