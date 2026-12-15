import { useState } from 'react';
import type { Offer, PublicInquiry, RequestInfo } from '../quotation/model';
import { attributesText, finishText } from '../quotation/spec';
import { usePost } from '../quotation/session';
import { fmtDate, fmtTime, money } from '../services/utils';
import { PRODUCTS } from '../services/catalog';
import { ErrorNote, Field, quantityText, Status } from './Fields';
import Icon from './Icon';
import Modal from './Modal';

export function OfferSheet({ request, offer }: { request: RequestInfo; offer: Offer }) {
  const unit = PRODUCTS[request.spec.product!].unit;
  return <section className="offer-sheet">
    <div className="line-head"><h2>中华印刷 · 报价单</h2><span className="muted">本机演示</span></div>
    <p className="muted">{offer.id}</p>
    <div className="offer-amount"><span>{offer.tax ? '含税总价' : '报价总额'}</span><strong>{money(offer.total)}</strong>
      <span>约 ¥{offer.unitPrice.toFixed(4)} / {unit}</span></div>
    <dl className="info-grid">
      <dt>客户</dt><dd>{request.customer}</dd>
      <dt>项目</dt><dd>{request.name} · {quantityText(request.spec)}</dd>
      <dt>规格</dt><dd>{request.spec.size} · {offer.paper || request.spec.paper}</dd>
      {attributesText(request.spec) && <><dt>制作要求</dt><dd>{attributesText(request.spec)}</dd></>}
      <dt>工艺要求</dt><dd>{finishText(request.spec,'按确认规格')}</dd>
      <dt>税率</dt><dd>{offer.tax}%</dd>
      <dt>预计交期</dt><dd>定稿后 {offer.leadDays} 天</dd>
      <dt>交付条件</dt><dd>{offer.terms}</dd>
      <dt>发布日期</dt><dd>{fmtDate(offer.publishedAt)}</dd>
      <dt>有效至</dt><dd>{fmtDate(offer.expires)} {fmtTime(offer.expires, false)}</dd>
    </dl>
    <p className="fine-print">总价为准，单价仅作换算。接受报价后由营业员核对，生产须另行确认。</p>
  </section>;
}

export default function QuotePanel({ q, onRevise }: { q: PublicInquiry; onRevise: () => void }) {
  const { post, error, busy } = usePost();
  const [accept, setAccept] = useState(false);
  const [note, setNote] = useState('');
  const offered = q.offer;
  const expired = q.status === '已过期' || (q.status === '待您确认' && offered && offered.expires <= Date.now());
  const canAccept = q.status === '待您确认' && offered && !expired;
  const accepted = q.status === '已接受' || q.status === '已登记';
  return <div className="card panel-pad public-quote stack">
    {offered && !expired ? <OfferSheet offer={offered} request={q.request} /> :
      <div className="waiting-quote">
        <Icon name={expired ? 'history' : 'file'} size={35}/>
        <h2>{expired ? '报价已过期' : '已收到询价'}</h2>
        <p>{expired ? '如仍需要此产品，请重新申请核价。' : '工作人员正在核对规格和费用。报价发布后，会显示在这里。'}</p>
        <div className="waiting-detail"><span>当前数量</span><b>{quantityText(q.request.spec)}</b></div>
        <div className="waiting-detail"><span>报价状态</span><Status>{expired ? '已过期' : '待核价'}</Status></div>
      </div>}
    {accepted && <p className="success-note">{q.status === '已登记' ? '营业员已核对登记，后续将单独确认生产安排。' : '已收到您的确认，等待营业员核对。尚未安排生产。'}</p>}
    <div className="actions no-print">
      {canAccept && <button className="btn primary" onClick={() => setAccept(true)}><Icon name="check"/>接受报价</button>}
      {q.status !== '已登记' && <button className="btn" onClick={onRevise}>{expired ? '申请重新核价' : '改量或议价'}</button>}
      {offered && !expired && <button className="btn ghost" onClick={() => window.print()}><Icon name="print"/>打印报价单</button>}
    </div>
    {accept && canAccept && <Modal title="确认接受报价" onClose={() => setAccept(false)}>
      <div className="stack">
        <p>{q.request.name} · {quantityText(q.request.spec)} · V{q.version}</p>
        <h2>{money(offered.total)}</h2>
        <p>本次只确认价格和交付条件，不会自动投产。</p>
        <Field label="回复说明（选填）"><textarea rows={3} value={note} maxLength={500} onChange={e => setNote(e.target.value)} /></Field>
        <ErrorNote message={error}/>
        <div className="actions end"><button className="btn" onClick={() => setAccept(false)}>取消</button>
          <button className="btn primary" disabled={busy} onClick={async () => {
            if (await post({kind:'accept', id:q.id, revision:q.revision, offerId:offered.id, note}, '已接受报价，等待营业员核对')) setAccept(false);
          }}>确认接受</button></div>
      </div>
    </Modal>}
  </div>;
}
