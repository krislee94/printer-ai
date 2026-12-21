import { useEffect, useState } from 'react';
import type { Trial, TrialRequest } from '../quotation/trial';

// 只有与当前规格、价目表版本及规则完全一致的响应才可展示和提交。
export function useTrial(input:TrialRequest, catalogRevision:number, enabled:boolean, active=true) {
  const [retry,setRetry]=useState(0);
  const body=JSON.stringify(input);
  const quantity=input.spec.quantity;
  const key=[catalogRevision,enabled,retry,body].join('|');
  const [response,setResponse]=useState<{key:string;trial?:Trial;error?:string}>();
  useEffect(()=>{
    if (!active) return;
    const controller=new AbortController();
    let timeout=0;
    const load=async()=>{
      timeout=window.setTimeout(()=>{
        controller.abort();
        setResponse({key,error:'本次试算超时，请检查服务后重试。'});
      },10000);
      try {
        const result=await fetch('./api/estimate',{
          method:'POST',headers:{'Content-Type':'application/json','X-Demo-Role':'customer'},
          signal:controller.signal,body,
        });
        const json=await result.json().catch(()=>null);
        if (!result.ok || json?.error) throw new Error(json?.error || '试算未完成');
        const trial=json as Trial | null;
        if (!trial?.current || !trial.reference || !Array.isArray(trial.tiers) ||
          trial.current.quantity!==quantity || trial.reference.total!==trial.current.total ||
          trial.current.total!==null && !Number.isFinite(trial.current.unitPrice) ||
          !trial.tiers.every(t=>t && (t.unitPrice===null || Number.isFinite(t.unitPrice))) ||
          trial.suggestion && !trial.suggestion.next) {
          throw new Error('本次试算结果不完整，请重新试算。');
        }
        if (!controller.signal.aborted) setResponse({key,trial});
      } catch(e) {
        if (!controller.signal.aborted) setResponse({key,error:e instanceof TypeError?'无法连接本机报价服务，请检查连接。':(e as Error).message});
      } finally { window.clearTimeout(timeout); }
    };
    const timer=window.setTimeout(load,60);
    return ()=>{controller.abort();window.clearTimeout(timer);window.clearTimeout(timeout);};
  },[body,key,active,quantity]);
  const current=response?.key===key?response:undefined;
  return {trial:current?.trial, trialError:current?.error, retryTrial:()=>setRetry(n=>n+1)};
}
