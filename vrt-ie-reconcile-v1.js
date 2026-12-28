/* IE-only reconciliation: preserve original submissions and approved source receipts, never create SMV/OBD data from a PDF. */
(function(root){
'use strict';
const clone=x=>JSON.parse(JSON.stringify(x));
const norm=x=>String(x??'').trim().toUpperCase().replace(/\s+/g,' ');
const sk=x=>norm(x).replace(/[ ._-]/g,'');
const mod=x=>/^(?:FULL STYLE(?: SMV)?|WHOLE GARMENT|整款|全款)?$/.test(norm(x))?'FULL':norm(x);
const family=x=>[norm(x.customer),norm(x.style),mod(x.module)].join('|');
const eq=(a,b)=>a!==null&&b!==null&&a!==''&&b!==''&&a!==undefined&&b!==undefined&&Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=0.0005;
const date=s=>{const m=String(s||'').match(/^(20\d{2})-?(\d{2})-?(\d{2})$/);if(!m)return null;const t=Date.parse(m[1]+'-'+m[2]+'-'+m[3]+'T00:00:00Z');return Number.isFinite(t)?t:null};
const near=(a,b,days)=>date(a)!==null&&date(b)!==null&&Math.abs(date(a)-date(b))<=days*86400000;
const weekly=n=>{const m=String(n||'').match(/^(.*(?:IE.*WEEKLY|WEEKLY.*IE).*?)(?:[_ -]+)(UPDATED|PENDING|APPROVED)[_ -]*(20\d{6})(?:\s*\(\d+\))?\.xlsx?$/i);return m?{base:norm(m[1]).replace(/[ _-]+/g,'_'),status:m[2].toUpperCase(),date:m[3],name:String(n)}:null};
const sources=r=>[...new Set([...(r.sourceFiles||[]),r.approvedFrom].filter(Boolean))];
const names=r=>sources(r).map(weekly).filter(Boolean);
const approvedNames=r=>names(r).filter(n=>n.status==='APPROVED');
const pendingNames=r=>names(r).filter(n=>n.status!=='APPROVED');
const sameWeekly=(a,b)=>a.base===b.base&&near(a.date,b.date,2)&&date(b.date)>=date(a.date);
const exactValues=(a,b)=>eq(a.currentSmv,b.currentSmv)&&eq(a.previousSmv,b.previousSmv);
const sameTester=(a,b)=>!norm(a.testedBy)||!norm(b.testedBy)||norm(a.testedBy)===norm(b.testedBy);
const samePeriod=(a,b)=>['reportStart','reportEnd'].every(k=>!a[k]||!b[k]||a[k]===b[k]);
const validHash=x=>/^[a-f0-9]{64}$/i.test(String(x||''));
const sourceHash=x=>String(x.contentHash||x.importResult?.contentHash||'').toLowerCase();
const pdf=x=>/\.pdf$/i.test(String(x.fileName||''));
const active=x=>x&&!x.deleted&&!x.approvalDuplicateOf;
const isReview=x=>['review','pending'].includes(x.status);
const ts=x=>Date.parse(x.receivedAt||'');
const sameBatch=(p,w)=>{
 if(p.source==='telegram'&&w.source==='telegram'&&/\bIE\s+MANAGEMENT\b/.test(norm(p.group))&&norm(p.group)===norm(w.group)&&norm(p.sender)&&norm(p.sender)===norm(w.sender))return Number.isFinite(ts(p))&&Number.isFinite(ts(w))&&Math.abs(ts(p)-ts(w))<=300000;
 // Email-only documents need an actual matching message ID; timestamp alone is not identity.
 if(p.source==='email'&&w.source==='email'&&p.messageId&&w.messageId&&p.messageId===w.messageId)return true;
 return false;
};
function makePlan(state,queue){
 const updates=(state.updates||[]).filter(x=>x&&!x.deleted),styles=(state.styles||[]).filter(active),rows=(queue||[]).filter(x=>x&&x.id);
 const changes=[],attachments=[],blocked=[];
 const a=updates.filter(x=>active(x)&&x.approval==='approved'&&x.detailId&&approvedNames(x).length);
 for(const p of updates){
  if(p.approval!=='pending'||p.detailId||!pendingNames(p).length)continue;
  const candidates=a.filter(x=>family(x)===family(p)&&exactValues(x,p)&&near(x.testDate,p.testDate,1)&&sameTester(x,p)&&samePeriod(x,p)&&pendingNames(p).some(n=>approvedNames(x).some(m=>sameWeekly(n,m)))&&styles.some(st=>st.id===x.detailId&&st.approval==='approved'&&family(st)===family(x)&&exactValues(st,x)));
  if(candidates.length===1){const c=candidates[0];if(!p.approvalDuplicateOf||p.approvalDuplicateOf===c.id)changes.push({pendingId:p.id,approvedId:c.id,styleId:c.detailId,sourceFiles:pendingNames(p).map(n=>n.name)});}
  else if(candidates.length>1)blocked.push({kind:'weekly-ambiguous',id:p.id});
 }
 const anchors=rows.filter(x=>x.status==='done'&&weekly(x.fileName)?.status==='APPROVED');
 const groups=new Map();
 for(const r of rows.filter(x=>pdf(x)&&validHash(sourceHash(x))&&x.driveId&&['pending','review','done'].includes(x.status))){const h=sourceHash(r);if(!groups.has(h))groups.set(h,[]);groups.get(h).push(r);}
 for(const [hash,rs] of groups){
  if(!rs.some(isReview))continue;
  // A bare style-number PDF must have an IE batch receipt AND a unique approved OBD / approved weekly pair.
  const proof=[];
  for(const p of rs){const key=sk(String(p.fileName).replace(/\.pdf$/i,''));if(key.length<2||!/[0-9]/.test(key))continue;
   for(const w of anchors.filter(w=>sameBatch(p,w))){
    const matched=a.filter(x=>sk(x.style)===key&&approvedNames(x).some(n=>norm(n.name)===norm(w.fileName))&&styles.some(st=>st.id===x.detailId&&st.approval==='approved'&&family(st)===family(x)&&exactValues(st,x)));
    if(matched.length===1)proof.push({p,w,c:matched[0]});
   }
  }
  const ids=[...new Set(proof.map(x=>x.c.id))];
  if(ids.length!==1)continue;
  const {c,p,w}=proof[0];
  // All duplicates must have identical bytes, and an exact normalized filename; no unrelated same-name documents.
  const receipts=rs.filter(x=>sk(String(x.fileName).replace(/\.pdf$/i,''))===sk(c.style)).map(x=>({id:x.id,source:x.source||'',fileName:x.fileName})).sort((x,y)=>x.id.localeCompare(y.id));
  if(!receipts.length)continue;
  attachments.push({approvedId:c.id,styleId:c.detailId,hash,fileName:p.fileName,primaryReceiptId:p.id,approvedWeekly:w.fileName,receipts});
 }
 return {changes,attachments,blocked};
}
function applyPlan(state,plan,stamp=new Date().toISOString()){
 const next=clone(state),u=new Map((next.updates||[]).map(x=>[x.id,x])),s=new Map((next.styles||[]).map(x=>[x.id,x]));
 let linked=0,attached=0;const changedIds=new Set();
 const touch=(r)=>{r.updatedAt=stamp;changedIds.add(r.id)};
 function addSources(r,files){const before=JSON.stringify(r.sourceFiles||[]);const a=[...new Set([...(r.sourceFiles||[]),...files].filter(Boolean))];if(JSON.stringify(a)!==before){r.sourceFiles=a;touch(r)}}
 for(const x of plan.changes||[]){const p=u.get(x.pendingId),c=u.get(x.approvedId),st=s.get(x.styleId);if(!p||!c||!st||p.approval!=='pending'||c.approval!=='approved'||st.approval!=='approved'||c.detailId!==st.id||family(p)!==family(c)||!exactValues(p,c))throw new Error('IE_RECONCILIATION_STALE');
  if(p.approvalDuplicateOf&&p.approvalDuplicateOf!==c.id)throw new Error('IE_RECONCILIATION_CONFLICT');
  if(!p.approvalDuplicateOf){p.approvalDuplicateOf=c.id;p.approvalDuplicateReason='same weekly submission and approved OBD; retain original history';touch(p);linked++}
  addSources(c,x.sourceFiles);addSources(st,x.sourceFiles);
 }
 for(const x of plan.attachments||[]){const c=u.get(x.approvedId),st=s.get(x.styleId);if(!c||!st||c.detailId!==st.id||c.approval!=='approved'||st.approval!=='approved'||!validHash(x.hash))throw new Error('IE_ATTACHMENT_STALE');
  for(const r of [c,st]){const before=JSON.stringify(r.approvalAttachments||[]);const docs=clone(r.approvalAttachments||[]),i=docs.findIndex(d=>d.hash===x.hash);let d=i>=0?docs[i]:{hash:x.hash,fileName:x.fileName,primaryReceiptId:x.primaryReceiptId,approvedWeekly:x.approvedWeekly,receipts:[]};d.receipts=[...new Map([...(d.receipts||[]),...x.receipts].map(v=>[v.id,v])).values()].sort((a,b)=>a.id.localeCompare(b.id));if(i<0){docs.push(d);if(r===c)attached++}
   if(JSON.stringify(docs)!==before){r.approvalAttachments=docs;touch(r)}
  }
 }
 return {state:next,linked,attached,changedIds:[...changedIds]};
}
function verifyPlan(state,plan){
 const u=new Map((state.updates||[]).map(x=>[x.id,x])),s=new Map((state.styles||[]).map(x=>[x.id,x]));
 const linkOk=plan.changes.every(x=>u.get(x.pendingId)?.approvalDuplicateOf===x.approvedId&&u.get(x.approvedId)?.approval==='approved'&&s.get(x.styleId)?.approval==='approved'&&x.sourceFiles.every(f=>u.get(x.approvedId)?.sourceFiles?.includes(f)&&s.get(x.styleId)?.sourceFiles?.includes(f)));
 const evidence=(r,x)=>r?.approval==='approved'&&r.approvalAttachments?.some(d=>d.hash===x.hash&&x.receipts.every(z=>d.receipts?.some(a=>a.id===z.id)));
 return linkOk&&plan.attachments.every(x=>evidence(u.get(x.approvedId),x)&&evidence(s.get(x.styleId),x));
}
const api={makePlan,applyPlan,verifyPlan,active,weekly};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.VRTIEReconcile=api;
})(typeof window!=='undefined'?window:globalThis);

