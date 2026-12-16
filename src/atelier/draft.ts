import { parseRequirement } from '../services/ai';
import { PRODUCTS } from '../services/catalog';
import { changeFinish } from '../quotation/spec';
import type { Portal, PublicTemplate } from '../quotation/model';
import type { PrintSpec, ProductType } from '../types';

export type Draft = { spec:PrintSpec; templateId:string; customer:string; name:string };
export type Picture = { preview:string; color:string; theme:string; finishes:string[]; file?:File };

export function fromTemplate(template:PublicTemplate, customer:string):Draft {
  return {
    spec:{...template.spec, brandName:customer, colorTheme:template.spec.colorTheme || '科技蓝'},
    templateId:template.id, customer, name:template.name,
  };
}

export function sampleDraft(portal: Pick<Portal,'templates'|'stockNames'>, product:ProductType='box'):Draft {
  const meta=PRODUCTS[product];
  const t=portal.templates.find(t=>t.id==='T-'+product) || portal.templates.find(t=>t.product===product);
  const customer=product==='box'?'山岚茶集':product==='coupon'?'云上书店':'访客';
  const draft:Draft=t?fromTemplate(t,customer):{
    spec:{product, quantity:meta.defaultQty,size:meta.defaultSize,paper:meta.defaultPaper,finishes:[],notes:[],brandName:customer},
    name:meta.name, customer, templateId:'',
  };
  if (t && t.id!=='T-'+product) return draft;
  if (product==='box') {
    const paper='350g 森林绿细纹特种纸';
    draft.name='山岚茶集 · 云雾高山茶礼盒';
    draft.spec={...draft.spec,quantity:1000,size:'240×180×65mm', paper:portal.stockNames.includes(paper)?paper:draft.spec.paper,
      colorTheme:'自然绿',slogan:'云雾高山茶', finishes:['烫金','击凸/压纹','覆哑膜']};
  } else if (product==='coupon') {
    draft.name='云上书店 · 年度典藏兑换券';
    draft.spec={...draft.spec,colorTheme:'高级黑金',finishes:['分切','打码']};
  }
  return draft;
}

export function chatDraft(previous: Draft, text:string, portal: Pick<Portal,'templates'|'stockNames'>) {
  let result=parseRequirement(text,previous.spec);
  const product=result.spec.product!;
  const switched=product!==previous.spec.product;
  const target=switched?sampleDraft(portal,product):previous;
  if (switched) result=parseRequirement(text,target.spec);
  let spec=result.spec;
  if (/去掉所有工艺|取消全部工艺|工艺全关|所有工艺都不要|不要任何工艺/.test(text)) {
    for (const finish of spec.finishes) spec={...spec,...changeFinish(spec,finish,'exclude')};
    result.changes.push('清空所选工艺');
  }
  const brand=spec.brandName && spec.brandName!==target.spec.brandName ? spec.brandName : '';
  const draft={...target,spec,customer:brand || target.customer,name:brand ? brand+' · '+PRODUCTS[product].name : target.name};
  return {draft,switched,changes:result.changes,intent:result.intent};
}

export function tierQuantities(spec:PrintSpec) {
  const n=spec.quantity!;
  const standard=PRODUCTS[spec.product!].defaultQty;
  const defaults=spec.product==='box'?[500,1000,3000]:spec.product==='coupon'?[5000,10000,20000]:
    [Math.max(1,Math.floor(standard/2)),standard,Math.min(100000000,standard*2)];
  const options=spec.quantityOptions?.length ? spec.quantityOptions : defaults;
  return [...new Set([n,...options])].slice(0,6).sort((a,b)=>a-b);
}

export function toggleFinish(spec:PrintSpec,name:string) {
  return {...spec,...changeFinish(spec,name,spec.finishes.includes(name)?'exclude':'add')};
}

export function applyPicture(spec:PrintSpec,picture:Picture) {
  let next={...spec,colorTheme:picture.theme};
  for (const name of picture.finishes) next={...next,...changeFinish(next,name,'add')};
  return next;
}

// 本地缩略图取色。工艺根据色调提供候选，不能凭照片判断实际材质。
export async function readPicture(file:File, analyze=true):Promise<Picture> {
  if (!file.size || file.size>10*1024*1024 || !/\.(png|jpe?g)$/i.test(file.name)) throw new Error('请选择 10 MB 以内的 JPG 或 PNG 图片。');
  const image=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,420/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale));
  canvas.height=Math.max(1,Math.round(image.height*scale));
  const ctx=canvas.getContext('2d')!;
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  image.close();
  if (!analyze) return {preview:canvas.toDataURL('image/png'),file,color:'',theme:'',finishes:[]};
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const buckets=new Map<number,{count:number; rgb:number[]}>();
  for(let i=0;i<pixels.length;i+=16) {
    if (pixels[i+3]<128) continue;
    const key=(pixels[i]>>5)*64+(pixels[i+1]>>5)*8+(pixels[i+2]>>5);
    const item=buckets.get(key) || {count:0,rgb:[0,0,0]};
    item.count++;
    item.rgb.forEach((_,j)=>item.rgb[j]+=pixels[i+j]);
    buckets.set(key,item);
  }
  const top=[...buckets.values()].sort((a,b)=>b.count-a.count)[0];
  if (!top) throw new Error('没有足够的不透明像素，请更换图片。');
  const rgb=top.rgb.map(v=>Math.round(v/top.count));
  const [r,g,b]=rgb;
  const color='#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
  const theme=Math.max(...rgb)-Math.min(...rgb)<24?'高级黑金':r>g && r>b?'中国红':g>b?'自然绿':'科技蓝';
  return {preview:canvas.toDataURL('image/png'),file,color,theme,
    finishes:theme==='科技蓝'?['局部UV','覆哑膜']:['烫金','击凸/压纹']};
}
