/* 公司電腦收檔設定的自動維護（Paul 2026-12-26「確保能確實下載及匯入，不漏下、不漏匯」）
   匯入程式每次執行前跑一次；只有在公司電腦（程式放在 C:\VRT\prod-mail\repo，上一層有收信設定檔）才會動作，GitHub 上不會做任何事。
   1) 收檔規則：把下面 REQUIRED 的檔名規則補進 vrtpc-config.json 的 filePattern（只加不減，先備份，寫完再讀回檢查）。
   2) 上傳失敗的附件：從已下載的原檔重新上傳（核對 SHA-256，同一檔最多重試 6 次），不搬信、不刪檔、不改收信台帳。
   任何一步失敗都只記錄，不影響後面的匯入。 */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const REQUIRED=[
 {re:'sample ?loading',sample:'Sample loading Plan.xlsx'},
 {re:'input ?to ?sample',sample:'Production Input to sample line-Dec-26.xls'},
];
const test=(pattern,name)=>new RegExp(pattern.replace(/^\(\?i\)/,''),'i').test(name);
export function patchFilePattern(text){
 const config=JSON.parse(text.replace(/^\uFEFF/,'')),old=String(config.filePattern||'');
 if(!/^\(\?i\)\(.+\)$/s.test(old))return {changed:false,reason:'FILE_PATTERN_SHAPE'};
 const missing=REQUIRED.filter(x=>!test(old,x.sample));if(!missing.length)return {changed:false,reason:'UP_TO_DATE'};
 const next=old.slice(0,-1)+missing.map(x=>'|'+x.re).join('')+')';
 const a=JSON.stringify(old),b=JSON.stringify(next);
 if(text.split(a).length!==2)return {changed:false,reason:'FILE_PATTERN_NOT_UNIQUE'};
 const out=text.replace(a,()=>b),check=JSON.parse(out.replace(/^\uFEFF/,''));
 if(check.filePattern!==next||REQUIRED.some(x=>!test(next,x.sample))||JSON.stringify({...check,filePattern:old})!==JSON.stringify(config))return {changed:false,reason:'VERIFY_FAILED'};
 return {changed:true,text:out,added:missing.map(x=>x.re)};
}
const MIME={'.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.xls':'application/vnd.ms-excel','.csv':'text/csv','.pdf':'application/pdf'};
export async function retryUploads(dir,{url,key,fetcher=fetch,log=()=>{}}={}){
 const data=path.join(dir,'data'),ledgerFile=path.join(data,'ledger.json'),retryFile=path.join(data,'retry-uploads.json');
 if(!url||!key||!fs.existsSync(ledgerFile))return {tried:0,uploaded:0};
 const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
 const ledger=[].concat(read(ledgerFile)||[]),state=fs.existsSync(retryFile)?read(retryFile):{};
 const root=path.resolve(data,'attachments')+path.sep,todo=ledger.filter(e=>e&&/^(failed|downloaded)$/.test(e.status)&&e.localPath&&e.sha256&&!state[e.sha256]?.ok&&(state[e.sha256]?.n||0)<6).slice(0,10);
 let uploaded=0;
 for(const e of todo){
  const s=state[e.sha256]=state[e.sha256]||{n:0};s.n++;s.name=e.fileName;s.at=new Date().toISOString();
  try{
   const file=path.resolve(e.localPath);if(!file.startsWith(root))throw Error('OUTSIDE_ATTACHMENT_FOLDER');
   const bytes=fs.readFileSync(file);if(!bytes.length||bytes.length>15*1048576)throw Error('SIZE');
   if(createHash('sha256').update(bytes).digest('hex')!==String(e.sha256).toLowerCase())throw Error('HASH');
   const r=await fetcher(url,{method:'POST',redirect:'follow',headers:{'Content-Type':'text/plain;charset=utf-8'},signal:AbortSignal.timeout(120000),body:JSON.stringify({action:'inboxUpload',source:'email',sourceRef:('outlook:'+e.messageId+'#retry').slice(0,500),inboxUploadKey:key,fileName:e.fileName,mime:MIME[path.extname(e.fileName).toLowerCase()]||'application/octet-stream',sourceReceivedAt:new Date(e.receivedAt).toISOString(),contentHash:e.sha256,base64:bytes.toString('base64'),status:'pending'})});
   const j=await r.json(),d=j.data||j;if(j.ok===false||d.ok===false||!d.row?.id||d.row.contentHash!==e.sha256)throw Error('NOT_CONFIRMED');
   s.ok=true;s.receiptId=d.row.id;uploaded++;
  }catch(err){s.error=/^[A-Z_]+$/.test(err.message)?err.message:'TRANSPORT';}
 }
 if(todo.length)fs.writeFileSync(retryFile,JSON.stringify(state,null,1));
 return {tried:todo.length,uploaded};
}
/* 3) GitHub 備援匯入壞掉要讓 Paul 知道：讀公開的執行紀錄，由好變壞時私訊他一次（跟收信通知同一條路，只發給他本人），修好後再壞才會再發。 */
export async function backupAlert(dir,{url,key,fetcher=fetch}={}){
 const data=path.join(dir,'data'),stateFile=path.join(data,'backup-alert.json'),read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')):null;
 if(!url||!key||!fs.existsSync(data))return 'SKIPPED';
 const r=await fetcher('https://api.github.com/repos/saintdou-weng/vrt-prod/actions/workflows/prod-inbox-import.yml/runs?status=completed&per_page=5',{headers:{Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(30000)});
 if(!r.ok)return 'UNREADABLE';
 const runs=(await r.json()).workflow_runs||[];if(!runs.length)return 'NO_RUNS';
 const bad=runs[0].conclusion!=='success',state=read(stateFile)||{};
 if(!bad){if(state.bad)fs.writeFileSync(stateFile,JSON.stringify({bad:false}));return 'OK';}
 if(state.bad)return 'ALREADY_REPORTED';
 const chatId=String(read(path.join(dir,'vrtpc-config.json'))?.notify?.chatId||read(path.join(data,'tg-me.json'))?.id||'');
 const text='🔴 GitHub 備援匯入最近一次沒跑成（'+String(runs[0].created_at||'').slice(0,10)+'）\n公司電腦的匯入照常，資料不受影響；只有公司電腦沒開的那天才會等到下次開機再補。';
 const p=await fetcher(url,{method:'POST',redirect:'follow',headers:{'Content-Type':'text/plain;charset=utf-8'},signal:AbortSignal.timeout(120000),body:JSON.stringify({action:'inboxPcReport',inboxUploadKey:key,chatId,text})}),j=await p.json(),d=j.data||j;
 if(j.ok===false||d.ok===false)return 'NOT_SENT';
 fs.writeFileSync(stateFile,JSON.stringify({bad:true,at:new Date().toISOString()}));return 'SENT';
}
export async function maintainCollector({dir=path.resolve(fileURLToPath(new URL('../..',import.meta.url))),env=process.env,log=console.log}={}){
 const config=path.join(dir,'vrtpc-config.json');
 if(!fs.existsSync(config)||!fs.existsSync(path.join(dir,'vrtpc-prod-mail.ps1')))return {skipped:true};
 const out={};
 try{
  const text=fs.readFileSync(config,'utf8'),r=patchFilePattern(text);out.rules=r.changed?'ADDED':r.reason;
  if(r.changed){fs.writeFileSync(config+'.bak-20261226',text);fs.writeFileSync(config+'.tmp',r.text);fs.renameSync(config+'.tmp',config);if(patchFilePattern(fs.readFileSync(config,'utf8')).reason!=='UP_TO_DATE'){fs.writeFileSync(config,text);out.rules='REVERTED';}}
 }catch{out.rules='FAILED'}
 try{out.retry=await retryUploads(dir,{url:env.VRT_GAS_URL,key:env.VRT_INBOX_UPLOAD_KEY})}catch{out.retry='FAILED'}
 try{out.backup=await backupAlert(dir,{url:env.VRT_GAS_URL,key:env.VRT_INBOX_UPLOAD_KEY})}catch{out.backup='FAILED'}
 log(JSON.stringify({collector:out}));return out;
}
