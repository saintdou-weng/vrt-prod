import { createHash } from 'node:crypto';

const hash = s => createHash('sha256').update(String(s)).digest('hex');
const norm = s => String(s ?? '').normalize('NFKC').trim();
const unique = xs => [...new Set(xs.filter(Boolean))].sort();
const plain = s => norm(s).replace(/\r\n?/g, '\n');
const headerId = s => norm(s).replace(/^<|>$/g,'').toLowerCase();
export const normalizeSubject = s => norm(s)
  .replace(/^(?:(?:re|fw|fwd|回复|回覆|轉寄|转发)\s*[:：]\s*)+/i,'')
  .replace(/\s+/g,' ').toLowerCase();

export function cleanBody(body) {
  const lines = plain(body).split('\n'), kept = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^-{2,}\s*(?:original message|forwarded message|原始郵件|原始邮件)\s*-{2,}$/i.test(line) ||
        /^on .{1,300}wrote:$/i.test(line) ||
        (/^(?:from|寄件者|發件人|发件人):/i.test(line) &&
         lines.slice(i+1,i+8).some(x => /^(?:sent|date|寄件日期|发送时间|時間):/i.test(x.trim())) &&
         lines.slice(i+1,i+8).some(x => /^(?:subject|主旨|主题):/i.test(x.trim()))) ||
        /^--\s*$/.test(line)) break;
    if (/^\s*>/.test(lines[i])) continue;
    kept.push(lines[i].trimEnd());
  }
  return kept.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
const poKeys = s => unique([...norm(s).matchAll(/\bP\.?O\.?\s*(?:#|No\.?\s*[:#]?|Number\s*[:#]?)?\s*([A-Z0-9][A-Z0-9/_-]{2,30})/gi)]
  .map(m => m[1].toUpperCase()).filter(s => /\d/.test(s)).map(s => 'PO:'+s));
const tokens = x => Array.isArray(x) ? x : (typeof x === 'string' ? x.split(/[;,]/) : []);
const mailAddr = s => norm(s).toLowerCase().match(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/)?.[0] || '';
const RISK = /\b(?:claim|defect|reject(?:ed|ion)?|delay(?:ed)?|urgent|overdue|failed?|failure|shortage|cancel(?:led|lation)?|risk|chargeback|non.?conform|incorrect|missing|discrepancy|deduction|penalty|stop(?:page|ped)?)\b|客訴|索賠|延誤|異常|欠料|缺料|停工|不良|不合格|退貨|逾期|緊急|扣款|失敗/i;
const ACTION = /\b(?:please|kindly|must|need(?:s|ed)? to|request(?:ed)?|confirm|approve|approval|required|deadline|due|reply|by\s+\d|action)\b|請|核可|核准|確認|期限|回覆|處理|補交|請求|批准/i;
const ROUTINE = /\b(?:daily|weekly|monthly)\b.*\b(?:attendance|report|summary|output|efficiency|inspection|record|inventory)\b|(?:每日|每週|每月|日報|週報|月報|出勤紀錄)/i;
const MONEY = /(?:\b(?:USD|KHR|TWD|EUR|CNY|RMB|THB|MYR)\s*[-+]?\d+(?:,\d{3})*(?:\.\d+)?|US\$\s*\d+(?:,\d{3})*(?:\.\d+)?|\$\s*\d+(?:,\d{3})*(?:\.\d+)?|(?<![\w.\/-])\d+(?:,\d{3})*(?:\.\d+)?\s*(?:美元|美金|USD\b|KHR\b|TWD\b|EUR\b))/gi;
const DATES = /\b(?:20\d\d[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d\d|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:\s*[-–]\s*\d{1,2})?(?:,?\s+20\d\d)?|\d{1,2}[- ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?:ember|uary|ch|il|e|y|ust|tember|ober)?[- ,]+20\d\d)\b|20\d\d年\d{1,2}月\d{1,2}日/gi;
const matches = (text, re) => unique([...text.matchAll(re)].map(m=>m[0])).slice(0,12);
const same = (a,b) => a.length === b.length && a.every((x,i)=>x===b[i]);
const overlaps = (a,b) => a.some(x=>b.includes(x));
const clamp = (s,n) => s.length<=n?s:s.slice(0,n-1)+'…';
const mkId = (kind, value) => kind+'-'+hash(value).slice(0,24);
const localDay = d => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Phnom_Penh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));

function prepare(mail, ownerAddresses) {
  const receivedAt = norm(mail.receivedAt);
  if (!receivedAt || !Number.isFinite(Date.parse(receivedAt)) || !/(?:Z|[+-]\d\d:\d\d)$/.test(receivedAt)) throw Error('INVALID_RECEIVED_AT');
  const mid = headerId(mail.internetMessageId || mail.messageId);
  const sourceRef = norm(mail.sourceRef || mail.entryId) || (mid ? 'Message-ID:'+mid : '');
  if (!mid && !sourceRef) throw Error('SOURCE_ID_REQUIRED');
  if (mail.direction !== 'inbound' && mail.direction !== 'outbound') throw Error('DIRECTION_REQUIRED');
  const subject = norm(mail.subject);
  const body = cleanBody(mail.body);
  const sender = mailAddr(mail.sender);
  const participants = unique([sender,...tokens(mail.recipients).map(mailAddr)].filter(x=>x&&!ownerAddresses.includes(x)));
  const keys = unique([...poKeys(subject),...tokens(mail.businessKeys).map(x=>norm(x).toUpperCase())]);
  const mentionedPo = poKeys(body);
  const routine = ROUTINE.test(subject);
  const period = matches(subject,DATES);
  const periodKey = routine ? (period.length?period.join('|').toLowerCase():localDay(receivedAt)) : '';
  const lines = body.split('\n').map(l=>l.trim()).filter(Boolean);
  const attention = lines.filter(l=>RISK.test(l)||ACTION.test(l));
  const picked = [...new Set([...lines.slice(0,3),...attention.slice(0,6)])].slice(0,9);
  const attachmentNames = unique(tokens(mail.attachments).map(a=>typeof a==='string'?norm(a):norm(a?.name)));
  const refs = unique([headerId(mail.inReplyTo),...tokens(mail.references).flatMap(r=>norm(r).match(/<[^>]+>/g)||norm(r).split(/\s+/)).map(headerId)]);
  return {
    id:mkId('mail',mid?'mid:'+mid:'source:'+sourceRef), mid, sourceRef, receivedAt,
    direction:mail.direction, subject, title:normalizeSubject(subject), sender, participants, keys, mentionedPo,
    conversationId:norm(mail.conversationId), refs, routine, periodKey, attachmentNames,
    missingBody:typeof mail.body!=='string'||!body, bodyDigest:hash(body),
    contentKey:hash(JSON.stringify([mail.direction,sender,body,attachmentNames])),
    excerpt:picked.map(l=>clamp(l,240)).join('\n').slice(0,1100),
    dates:matches(subject+'\n'+body,DATES), amounts:matches(subject+'\n'+body,MONEY),
    important:RISK.test(subject+'\n'+body)||ACTION.test(body),
    sourceDigest:hash(JSON.stringify([subject,body,mail.direction,sender,attachmentNames]))
  };
}
export function newState() { return {version:1,messages:{},cases:{},outbox:{},conflicts:{},inputIssues:{}}; }
const copy = x => structuredClone(x);
function validateState(state) {
  if (!state || state.version!==1 || !state.messages || !state.cases || !state.outbox || !state.conflicts || !state.inputIssues) throw Error('STATE_SCHEMA_INVALID');
}
function compatible(c,m) {
  if (c.routine!==m.routine || (m.routine && c.periodKey!==m.periodKey)) return false;
  if (c.keys.length && m.keys.length && !same(c.keys,m.keys)) return false;
  return true;
}
function chooseCase(state,m) {
  const linked=unique(Object.values(state.messages).filter(x=>x.mid && m.refs.includes(x.mid)).map(x=>x.caseId));
  const cases=Object.values(state.cases);
  if (linked.length) return linked.length===1 && compatible(state.cases[linked[0]],m)?{id:linked[0]}:{review:'REFERENCE_CONFLICT'};
  const conv=cases.filter(c=>m.conversationId && c.conversations.includes(m.conversationId) &&
    c.title===m.title && compatible(c,m));
  if (conv.length===1) return {id:conv[0].id};
  if (conv.length>1) return {review:'AMBIGUOUS_CONVERSATION'};
  // Generic matching titles are not strong enough to merge independent cases.
  const byKey=cases.filter(c=>!m.routine && c.title===m.title && m.keys.length &&
    same(c.keys,m.keys) && overlaps(c.participants,m.participants));
  if (byKey.length===1) return {id:byKey[0].id};
  return byKey.length>1?{review:'AMBIGUOUS_BUSINESS_KEY'}:{};
}
function summary(m,c,kind,reason) {
  return {eventId:mkId('event',m.id+'|'+kind+'|'+(reason||'')),
    kind,caseId:c.id,subject:m.subject,direction:m.direction,receivedAt:m.receivedAt,
    sender:m.sender,sourceRef:m.sourceRef,keys:m.keys.length?m.keys:c.keys,
    mentionedPo:m.mentionedPo,dates:m.dates,amounts:m.amounts,
    attachments:m.attachmentNames,excerpt:m.excerpt,missingBody:m.missingBody,
    attention:m.important,reviewReason:reason||'',needsReview:Boolean(reason)||m.missingBody&&!m.routine};
}
function queue(state,item) {
  if (!state.outbox[item.eventId]) state.outbox[item.eventId]={...item,delivery:'pending'};
}
export function ingest(previous, emails, {ownerAddresses=[]}={}) {
  validateState(previous);
  if (!Array.isArray(emails)) throw Error('EMAIL_ARRAY_REQUIRED');
  const state=copy(previous), results=[];
  const prepared=[];
  for (const mail of emails) {
    try {prepared.push(prepare(mail,ownerAddresses.map(mailAddr).filter(Boolean)));}
    catch(e) {
      const reason=String(e.message||e), sourceRef=norm(mail?.sourceRef||mail?.entryId);
      const issueId=mkId('input',sourceRef+'|'+norm(mail?.internetMessageId||mail?.messageId)+'|'+norm(mail?.receivedAt)+'|'+reason);
      if (!state.inputIssues[issueId]) state.inputIssues[issueId]={id:issueId,sourceRef,reason,status:'review'};
      results.push({id:issueId,status:'invalid',reason});
    }
  }
  prepared.sort((a,b)=>Date.parse(a.receivedAt)-Date.parse(b.receivedAt)||a.id.localeCompare(b.id));
  for (const m of prepared) {
    const old=state.messages[m.id];
    if (old) {
      if(old.sourceDigest!==m.sourceDigest){
        const conflictId=mkId('conflict',m.id+'|'+m.sourceDigest);
        if(!state.conflicts[conflictId]){
          state.conflicts[conflictId]={id:conflictId,mailId:m.id,sourceRef:m.sourceRef,status:'review'};
          const c=state.cases[old.caseId];
          queue(state,{...summary(m,c,'review','MESSAGE_ID_CONTENT_CONFLICT'),eventId:conflictId});
        }
        results.push({id:m.id,status:'conflict'});
      } else results.push({id:m.id,status:'duplicate'});
      continue;
    }
    const chosen=chooseCase(state,m);
    const caseId=chosen.id||mkId('case',m.id);
    const existed=Boolean(state.cases[caseId]);
    const c=state.cases[caseId]||{id:caseId,title:m.title,routine:m.routine,periodKey:m.periodKey,
      keys:[],participants:[],conversations:[],messageIds:[],contentKeys:[],status:'open',latestAt:null};
    const changed=!c.contentKeys.includes(m.contentKey);
    c.keys=unique([...c.keys,...m.keys]);
    c.conversations=unique([...c.conversations,m.conversationId]);
    c.participants=unique([...c.participants,...m.participants]);
    c.messageIds.push(m.id);
    if(changed)c.contentKeys.push(m.contentKey);
    if(!c.latestAt||Date.parse(m.receivedAt)>=Date.parse(c.latestAt))c.latestAt=m.receivedAt;
    if(chosen.review)c.status='review';
    state.cases[caseId]=c;
    state.messages[m.id]={id:m.id,mid:m.mid,caseId,receivedAt:m.receivedAt,sourceRef:m.sourceRef,
      sourceDigest:m.sourceDigest,contentKey:m.contentKey,direction:m.direction};
    if(changed||chosen.review)queue(state,summary(m,c,chosen.review?'review':existed?'update':'new',chosen.review));
    results.push({id:m.id,caseId,status:chosen.review?'review':changed?'changed':'same_content'});
  }
  return {state,results};
}
export function pendingDigest(state) {
  validateState(state);
  const pending=Object.values(state.outbox).filter(x=>x.delivery==='pending').sort((a,b)=>Date.parse(a.receivedAt)-Date.parse(b.receivedAt)||a.eventId.localeCompare(b.eventId));
  const cases={};
  for(const p of pending)(cases[p.caseId]??=[]).push(p);
  const groups=Object.entries(cases).map(([caseId,events])=>({caseId,
    subject:events[events.length-1].subject,
    type:events.some(e=>e.needsReview||e.attention)?'attention':state.cases[caseId]?.routine?'routine':'business',
    events}));
  return {eventIds:pending.map(p=>p.eventId),groups,held:Object.values(state.outbox).filter(x=>x.delivery==='uncertain').map(x=>x.eventId),
    inputIssues:Object.values(state.inputIssues).filter(x=>x.status==='review')};
}
// Only the existing authorized sender calls this once it has a real provider receipt.
export function confirmDelivery(previous,eventIds,{status,receiptId}={}) {
  validateState(previous);
  if(status!=='delivered'||!norm(receiptId))throw Error('DELIVERY_RECEIPT_REQUIRED');
  if(!Array.isArray(eventIds)||!eventIds.length)throw Error('EVENT_IDS_REQUIRED');
  const state=copy(previous);
  for(const id of unique(eventIds)){
    const event=state.outbox[id];
    if(!event)throw Error('UNKNOWN_EVENT');
    if(event.delivery==='delivered' && event.receiptId!==receiptId)throw Error('RECEIPT_CONFLICT');
    event.delivery='delivered';event.receiptId=norm(receiptId);
  }
  return state;
}
// A timeout after sending may mean success. Hold until receipt is reconciled.
export function holdUncertainDelivery(previous,eventIds) {
  validateState(previous);
  if(!Array.isArray(eventIds)||!eventIds.length)throw Error('EVENT_IDS_REQUIRED');
  const state=copy(previous);
  for(const id of unique(eventIds)){
    const event=state.outbox[id];
    if(!event||event.delivery==='delivered')throw Error('INVALID_HOLD');
    event.delivery='uncertain';
  }
  return state;
}
// Explicitly release a hold only after the original sender verifies no delivery occurred.
export function releaseUndelivered(previous,eventIds,{confirmedNotDelivered}={}) {
  validateState(previous);
  if(confirmedNotDelivered!==true)throw Error('DELIVERY_NOT_RECONCILED');
  const state=copy(previous);
  for(const id of unique(eventIds)){
    if(state.outbox[id]?.delivery!=='uncertain')throw Error('NOT_HELD');
    state.outbox[id].delivery='pending';
  }
  return state;
}
export function renderDigest(digest) {
  const lines=['公司郵件摘要（系統規則）'];
  for(const group of digest.groups){
    lines.push('\n'+({attention:'需注意',routine:'例行報表',business:'業務案件'}[group.type]||'案件')+'｜'+clamp(group.subject,150));
    for(const e of group.events){
      const at=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Phnom_Penh',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(e.receivedAt));
      lines.push(at+' '+(e.direction==='outbound'?'寄出':'收到')+' · '+(e.kind==='update'?'新進展':e.kind==='review'?'待核對':'新郵件'));
      if(e.keys.length)lines.push('單號：'+e.keys.join('、'));
      if(e.attachments.length)lines.push('附件：'+e.attachments.map(x=>clamp(x,100)).join('、'));
      if(e.missingBody)lines.push('正文未取得／空白，不能判斷內容。');
      else if(e.excerpt)lines.push('原文重點：'+e.excerpt);
      if(e.dates.length)lines.push('信中日期：'+e.dates.join('、'));
      if(e.amounts.length)lines.push('信中金額：'+e.amounts.join('、'));
      if(e.reviewReason)lines.push('需核對：'+e.reviewReason);
    }
  }
  if(digest.held.length)lines.push('\n'+digest.held.length+'個通知回執不明，待原發送者核對，未重發。');
  if(digest.inputIssues.length)lines.push(digest.inputIssues.length+'封郵件來源或欄位異常待核對。');
  return lines.join('\n');
}
