/* 供應商出貨／品質文件自動收檔（Paul 2027-01-02「有什麼缺口都補上…100%自動化」）。
   跟網頁同一支 vrt-supplier-docs-v1.js：認批次、拆發票、合併；只存參考區 podelivery_supdocs，
   不寫採購、入庫、庫存、應付、QC。發票加總和合計不符就不填品項，原件照樣連結並列待核對。 */
import {createRequire} from 'node:module';
import {pdfLayoutText} from './pdf-layout-text.mjs';
const require=createRequire(import.meta.url);
export const SupDocs=require('../vrt-supplier-docs-v1.js');
export const supplierKey=e=>SupDocs.batchKey(e.fileName,e.receivedAt);
export function readSupplierDoc(entry,bytes,contentHash){
 const name=String(entry.fileName||''),key=supplierKey(entry),type=SupDocs.docType(name);
 const doc={type,fileName:name,inboxId:entry.id,driveId:entry.driveId||'',contentHash,receivedAt:entry.receivedAt||''};
 let add={docs:[doc],kind:/^TCVRT/.test(key)?'主料':'輔料'},lines=0;
 if(type==='invoice'){
  let p=null;
  try{
   if(/\.xlsx?$/i.test(name)){const X=require('../vendor/xlsx.full.min.js');p=SupDocs.parseTcInvoice(X,X.read(bytes,{type:'buffer'}));if(p.warn.length)p.lines=[];}
   else if(/\.pdf$/i.test(name))p=SupDocs.parseMoritoText(pdfLayoutText(bytes));
  }catch{p=null}
  p=p||{lines:[],warn:['發票讀不到，品項待核']};lines=p.lines.length;
  if(!lines){delete p.totalQty;delete p.totalAmount}
  add={...add,...p};
 }
 if(add.invoiceDate)add.month=add.invoiceDate.slice(0,7);
 return {key,type,add,lines,warn:add.warn||[]};
}
