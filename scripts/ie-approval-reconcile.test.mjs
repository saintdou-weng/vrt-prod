import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import R from '../vrt-ie-reconcile-v1.js';
import D from '../vrt-data-core-v39.js';
import {reconcileCloud} from './ie-approval-reconcile.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=Buffer.from('%PDF-1.4\nsynthetic attachment\n'),hash=sha(bytes);
const pending='Example_IE_Weekly_SMV_Updated_20261222.xlsx',approved='Example_IE_Weekly_SMV_Approved_20261223.xlsx';
function fixture(){
 const base={customer:'Example',style:'X100',module:'Full Style',previousSmv:9,currentSmv:10,testedBy:'Tester',testDate:'2026-12-22',approval:'pending',sourceFiles:[pending]};
 return {state:{styles:[{...base,id:'obd',approval:'approved',testDate:'2026-12-23',sourceFiles:[approved]}],updates:[{...base,id:'p'},{...base,id:'a',detailId:'obd',approval:'approved',testDate:'2026-12-23',sourceFiles:[approved]}]},queue:[
 {id:'w',fileName:approved,source:'telegram',group:'Example - IE Management',sender:'Example',receivedAt:'2026-12-24T08:01:00+07:00',status:'done'},
 {id:'r1',fileName:'X100.pdf',source:'telegram',group:'Example - IE Management',sender:'Example',receivedAt:'2026-12-24T08:02:00+07:00',status:'review',driveId:'file1',contentHash:hash},
 {id:'r2',fileName:'X100.pdf',source:'email',receivedAt:'2026-12-24T09:00:00+07:00',status:'review',driveId:'file2',contentHash:hash}]};
}
test('links submission and approval, retains both PDF receipts, preserves records, idempotent',()=>{
 const {state,queue}=fixture(),plan=R.makePlan(state,queue),r=R.applyPlan(state,plan);
 assert.equal(plan.changes.length,1);assert.equal(plan.attachments.length,1);assert.equal(plan.attachments[0].receipts.length,2);
 assert.equal(r.state.updates.length,2);assert.equal(r.state.styles.length,1);assert.equal(r.state.updates[0].approval,'pending');assert.equal(r.state.updates[0].approvalDuplicateOf,'a');assert.equal(R.verifyPlan(r.state,plan),true);assert.equal(R.applyPlan(r.state,R.makePlan(r.state,queue)).changedIds.length,0);
});
test('unrelated group, wrong customer/module, changed value, ambiguous family remain unmerged',()=>{
 const {state,queue}=fixture();queue[1].group='Other';state.updates[0].currentSmv=11;
 let p=R.makePlan(state,queue);assert.equal(p.changes.length,0);assert.equal(p.attachments.length,0);
 const f=fixture();f.state.updates.push({...f.state.updates[1],id:'a2',detailId:'obd2'});f.state.styles.push({...f.state.styles[0],id:'obd2'});p=R.makePlan(f.state,f.queue);assert.equal(p.changes.length,0);assert.equal(p.attachments.length,0);
});
test('same OBD re-sent, pending then approved Excel, and true changed operations',()=>{
 const s=D.initIE({}),base={customer:'Example',style:'X100',module:'Full Style',testDate:'2026-12-22',previousSmv:9,currentSmv:10,sourceType:'full_pi',approval:'pending',sourceFiles:['pending.xlsx']};
 const ops=[{no:1,component:'body',description:'synthetic',smv:10}];
 assert.equal(D.insertIE(s,{kind:'style',style:base,operations:ops}).added,1);
 assert.equal(D.insertIE(s,{kind:'style',style:{...base,approval:'approved',approvalDate:'2026-12-23',sourceFiles:['approved.xlsx']},operations:ops,file:'approved.xlsx'}).added,0);
 assert.equal(s.styles.length,1);assert.equal(s.styles[0].approval,'approved');assert.equal(s.updates[0].approval,'approved');
 assert.equal(D.insertIE(s,{kind:'style',style:base,operations:ops}).added,0);
 assert.equal(D.insertIE(s,{kind:'style',style:{...base,currentSmv:11},operations:[{...ops[0],smv:11}]}).added,1);
 assert.equal(s.styles.length,2);
});
test('weekly decisions recompute when initial state is stale; retain file names',()=>{
 const s=D.initIE({}),base={customer:'Example',style:'X100',module:'Full Style',testDate:'2026-12-22',previousSmv:9,currentSmv:10,approval:'pending',sourceFiles:[pending]};
 const a=D.weeklyDecisions(s,[base])[0],b=D.weeklyDecisions(s,[{...base,approval:'approved',approvalDate:'2026-12-23',sourceFiles:[approved]}])[0];
 D.applyWeeklyDecisions(s,[{...a,file:pending},{...b,file:approved}]);assert.equal(s.updates.length,1);assert.equal(s.updates[0].approval,'approved');assert.ok(s.updates[0].sourceFiles.includes(pending));assert.ok(s.updates[0].sourceFiles.includes(approved));
});
function mock({failReadback=false,badPdf=false}={}){
 const {state,queue}=fixture(),rows={};
 for(const k of ['styles','updates'])rows['p:ie_'+k+'_00']=state[k].map(x=>({id:'v39:ie.'+k+':'+x.id,_vrtEntity:'ie.'+k,_vrtValue:x,_smartBucket:'ie_'+k+'_00',recordDate:x.testDate,updatedAt:''}));
 rows['p:untouched']=[{id:'keep',_smartBucket:'untouched'}];
 const smart={hashText:async x=>sha(x),buildBuckets:async arr=>{const b={};for(const r of arr){const k='p:'+r._smartBucket;(b[k]??={records:[]}).records.push(r)}for(const v of Object.values(b)){v.count=v.records.length;v.hash=sha(JSON.stringify(v.records))}return b}};
 let rev=0,staged={},done=0,writes=0,commits=0;
 const call=async (action,p={},write=false)=>{
  if(write)writes++;
  if(action==='inboxList')return {rows:structuredClone(queue),total:queue.length};
  if(action==='inboxFile')return {base64:(badPdf?Buffer.from('wrong'):bytes).toString('base64')};
  if(action==='smartManifest'){const b=await smart.buildBuckets(Object.values(rows).flat());return {exists:true,revision:'r'+rev,hashes:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.hash])),counts:Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.count])),recordCount:Object.values(rows).flat().length,meta:{},summary:{}}}
  if(action==='smartBucket'){if(write){staged[p.bucket]=structuredClone(p.records);return {ok:true}}return {records:structuredClone(rows[p.bucket])}}
  if(action==='smartCommit'){assert.equal(p.baseRevision,'r'+rev);assert.equal(p.allowShrink,false);assert.equal(p.deleted.length,0);assert.ok(p.changedBuckets.every(k=>/ie_(styles|updates)/.test(k)));if(!failReadback)Object.assign(rows,staged);rev++;commits++;return {ok:true}}
  if(action==='inboxDone'){queue.find(r=>r.id===p.id).status='done';done++;return {ok:true}}
  throw Error(action);
 };
 return {call,smart,stats:()=>({writes,done,commits})};
}
test('cloud dry run never writes; apply verifies before completing; retry idempotent',async()=>{
 const m=mock();const preview=await reconcileCloud(m.call,m.smart);assert.equal(preview.receiptCount,2);assert.equal(m.stats().writes,0);
 const result=await reconcileCloud(m.call,m.smart,{dryRun:false});assert.equal(result.completedReceipts,2);assert.equal(m.stats().commits,1);
 await reconcileCloud(m.call,m.smart,{dryRun:false});assert.equal(m.stats().commits,1);assert.equal(m.stats().done,2);
});
test('cloud failed readback never marks done; corrupt PDF stays in review',async()=>{
 const a=mock({failReadback:true});await assert.rejects(reconcileCloud(a.call,a.smart,{dryRun:false}),/READBACK/);assert.equal(a.stats().done,0);
 const b=mock({badPdf:true});const r=await reconcileCloud(b.call,b.smart,{dryRun:false});assert.equal(r.receiptCount,0);assert.equal(b.stats().done,0);
});
