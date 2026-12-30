import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSubject,cleanBody,newState,ingest,pendingDigest,confirmDelivery,holdUncertainDelivery,releaseUndelivered} from './mail-summary.mjs';
const M = (id,over={})=>({internetMessageId:'<'+id+'@example.invalid>',sourceRef:'original:'+id,
  receivedAt:'2026-12-30T02:00:00Z',direction:'inbound',subject:'PO#123456 Delivery issue',
  sender:'vendor@example.invalid',recipients:['manager@example.invalid'],body:'Please confirm delivery by 2027-01-02. USD 100.',...over});
const OWNER={ownerAddresses:['manager@example.invalid']};
const I=(ms,s=newState())=>ingest(s,ms,OWNER);
test('subject normalization and quoted text excluded',()=>{
  assert.equal(normalizeSubject('RE: FW:  PO#123456 Delivery issue'),'po#123456 delivery issue');
  assert.equal(cleanBody('New answer\nFrom: x\nSent: yesterday\nTo: y\nSubject: z\nOld text'),'New answer');
  assert.equal(cleanBody('New answer\n> quoted\nPlease confirm.'),'New answer\nPlease confirm.');
});
test('three linked incoming/outgoing messages form a single case and digest',()=>{
  const r=I([M('a'),M('b',{receivedAt:'2026-12-30T02:10:00Z',subject:'RE: PO#123456 Delivery issue',direction:'outbound',sender:'manager@example.invalid',recipients:['vendor@example.invalid'],inReplyTo:'<a@example.invalid>',body:'We will check.'}),M('c',{receivedAt:'2026-12-30T02:20:00Z',subject:'RE: PO#123456 Delivery issue',references:['<a@example.invalid> <b@example.invalid>'],body:'Confirmed delivery 2027-01-03.'})]);
  assert.equal(Object.keys(r.state.cases).length,1);
  assert.equal(pendingDigest(r.state).groups[0].events.length,3);
  assert.equal(r.results[2].status,'changed');
});
test('same title and conversation but different PO keys never merge',()=>{
  const r=I([M('a',{subject:'Delivery update',businessKeys:['PO:123456'],conversationId:'x'}),M('b',{subject:'Delivery update',businessKeys:['PO:654321'],conversationId:'x'})]);
  assert.equal(Object.keys(r.state.cases).length,2);
});
test('linked but conflicting PO is held as independent review',()=>{
  const r=I([M('a'),M('b',{subject:'RE: PO#654321 Delivery issue',inReplyTo:'<a@example.invalid>'})]);
  assert.equal(Object.keys(r.state.cases).length,2);
  assert.equal(r.results[1].status,'review');
});
test('same generic title and counterparty alone cannot merge',()=>{
  const r=I([M('a',{subject:'Update'}),M('b',{subject:'Update'})]);
  assert.equal(Object.keys(r.state.cases).length,2);
});
test('same explicit business key and title and counterparty can merge without references',()=>{
  const r=I([M('a'),M('b',{subject:'RE: PO#123456 Delivery issue',body:'Next update.'})]);
  assert.equal(Object.keys(r.state.cases).length,1);
});
test('routine daily reports across local dates are separate even with same title and conversation',()=>{
  const r=I([M('a',{subject:'Daily attendance record',conversationId:'daily',receivedAt:'2026-12-29T16:50:00Z'}),M('b',{subject:'Daily attendance record',conversationId:'daily',receivedAt:'2026-12-29T17:10:00Z'})]);
  assert.equal(Object.keys(r.state.cases).length,2);
});
test('important no attachment email extracts actual evidence',()=>{
  const r=I([M('a',{subject:'Urgent shipment delay',attachments:[]})]);
  const e=pendingDigest(r.state).groups[0].events[0];
  assert.equal(e.attention,true);assert.deepEqual(e.amounts,['USD 100']);assert.deepEqual(e.dates,['2027-01-02']);
  assert.equal(e.attachments.length,0);assert.equal(e.sourceRef,'original:a');
});
test('missing body clearly indicated, no invented analysis',()=>{
  const r=I([M('a',{subject:'Urgent shipment delay',body:undefined})]);
  const e=pendingDigest(r.state).groups[0].events[0];
  assert.equal(e.missingBody,true);assert.equal(e.needsReview,true);assert.equal(e.excerpt,'');
});
test('same original/duplicate content do not generate new events; new reply does',()=>{
  let r=I([M('a')]);
  let state=confirmDelivery(r.state,pendingDigest(r.state).eventIds,{status:'delivered',receiptId:'synthetic-1'});
  r=I([M('a'),M('a-copy',{conversationId:'x',inReplyTo:'<a@example.invalid>'}),M('new',{conversationId:'x',inReplyTo:'<a@example.invalid>',body:'Revised date 2027-01-03.'})],state);
  assert.deepEqual(r.results.map(x=>x.status).sort(),['changed','duplicate','same_content']);
  assert.equal(pendingDigest(r.state).eventIds.length,1);
});
test('same message ID with different body does not overwrite',()=>{
  let r=I([M('a')]);const old=r.state.messages[r.results[0].id].sourceDigest;
  r=I([M('a',{body:'Different content.'})],r.state);
  assert.equal(r.results[0].status,'conflict');assert.equal(r.state.messages[r.results[0].id].sourceDigest,old);
  assert.equal(Object.keys(r.state.conflicts).length,1);
});
test('delivery retries and uncertain receipt handling',()=>{
  const r=I([M('a')]);const d=pendingDigest(r.state);
  assert.throws(()=>confirmDelivery(r.state,d.eventIds,{status:'delivered'}),/RECEIPT/);
  assert.deepEqual(pendingDigest(r.state).eventIds,d.eventIds);
  let s=holdUncertainDelivery(r.state,d.eventIds);
  assert.equal(pendingDigest(s).eventIds.length,0);assert.deepEqual(pendingDigest(s).held,d.eventIds);
  assert.throws(()=>releaseUndelivered(s,d.eventIds,{}),/RECONCILED/);
  s=releaseUndelivered(s,d.eventIds,{confirmedNotDelivered:true});
  assert.deepEqual(pendingDigest(s).eventIds,d.eventIds);
  s=confirmDelivery(s,d.eventIds,{status:'delivered',receiptId:'synthetic-2'});
  assert.equal(pendingDigest(s).eventIds.length,0);
  assert.throws(()=>confirmDelivery(s,d.eventIds,{status:'delivered',receiptId:'other'}),/CONFLICT/);
});
test('invalid entries remain in review and later valid messages are processed',()=>{
  let r=I([M('bad',{receivedAt:'2026-12-30'}),M('good')]);
  assert.equal(r.results[0].status,'invalid');assert.equal(pendingDigest(r.state).inputIssues.length,1);
  assert.equal(pendingDigest(r.state).eventIds.length,1);
});
test('rendered digest contains actual snippets and no fabricated conclusion',async()=>{
 const {renderDigest}=await import('./mail-summary.mjs');
 const r=I([M('a',{subject:'Shipment delay',body:'Please confirm USD 100 by 2027-01-02.'})]);
 const text=renderDigest(pendingDigest(r.state));
 assert.match(text,/需注意/);assert.match(text,/USD 100/);assert.match(text,/2027-01-02/);
 assert.doesNotMatch(text,/已核可|已回覆/);
});
