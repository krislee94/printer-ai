import { createContext, useContext, useState, type ReactNode } from 'react';
import { useFlash, useOffice, usePortal, usePost } from '../quotation/session';
import type { Draft, Picture } from './draft';
import { DEFAULT_RULES, PRODUCTION_STAGES } from './simulation';

export { PRODUCTION_STAGES };

// 旧模拟工单保存的是站点根路径，展示时改为相对当前应用目录。
export function orderImageSrc(src: string) {
  return src.startsWith('/assets/') ? '.' + src : src;
}

interface CrossNotif {
  text: string;
  tone: 'ok' | 'alert' | 'gold';
  to: string;
}

function useView() {
  const [notif, setNotif] = useState<CrossNotif>({text:'打样工作台', tone:'ok', to:'/workspace'});
  const [selectedTrackOrderId,setSelectedTrackOrderId] = useState('');
  const [savedDraft,setDraft]=useState<Draft>();
  const [picture,setPicture]=useState<Picture>();
  const [variant,setVariant]=useState(0);
  const [inquiryId,setInquiryId]=useState('');
  const reset=()=>{
    setDraft(undefined);
    setPicture(undefined);
    setVariant(0);
    setInquiryId('');
    setSelectedTrackOrderId('');
  };
  return { notif, setNotif, selectedTrackOrderId, setSelectedTrackOrderId,
    workspace:{savedDraft,setDraft,picture,setPicture,variant,setVariant,inquiryId,setInquiryId,reset} };
}

const AtelierContext = createContext<ReturnType<typeof useView> | null>(null);

// 只有标签页选择和提示保存在界面，规则和演示进度共用本机报价服务。
export function AtelierProvider({children}:{children:ReactNode}) {
  return <AtelierContext.Provider value={useView()}>{children}</AtelierContext.Provider>;
}

export function useAtelier() {
  const view=useContext(AtelierContext)!;
  const portal=usePortal();
  const office=useOffice();
  const {post, busy, error}=usePost();
  const flash=useFlash();
  const {queue:orders,settings}=portal.simulation;
  const isRuleEnabled=(id:string)=>settings[id] ?? true;
  const aiRules=DEFAULT_RULES.map(r=>({...r,enabled:isRuleEnabled(r.id)}));
  const advanceOrderStage=async (orderId:string)=>{
    const order=orders.find(o=>o.id===orderId);
    if (!order || !office) return;
    if (await post({kind:'advance',orderId,stageIndex:order.stageIndex},'模拟进度已更新')) {
      view.setSelectedTrackOrderId(orderId);
      view.setNotif({text:orderId+' · '+PRODUCTION_STAGES[order.stageIndex+1],tone:'gold',to:'/workspace?stage=track&order='+encodeURIComponent(orderId)});
    }
  };
  const toggleAIRule=async (rule:string)=>{
    if (!office) return;
    const enabled=!isRuleEnabled(rule);
    if (await post({kind:'rule',rule,enabled,revision:portal.revision},'')) flash(enabled?'规则已启用':'规则已关闭');
  };
  return {
    workspace:view.workspace,
    data:{orders,aiRules,notif:view.notif,selectedTrackOrderId:view.selectedTrackOrderId},
    setSelectedTrackOrderId:view.setSelectedTrackOrderId,setNotif:view.setNotif,
    isRuleEnabled,advanceOrderStage,toggleAIRule,busy,error,
  };
}
