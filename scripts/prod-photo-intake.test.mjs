import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {photoCandidate,importPhoto} from './prod-photo-intake.mjs';
const H=s=>createHash('sha256').update(s).digest('hex').slice(0,24);
function mock({failAt}={}){
 const t='item_photos',idx='idx_accessory',unrelated=[{id:'other',kind:'idx',domain:'fabric',itemKey:'OTHER'}],old={id:'prior',kind:'idx',domain:'accessory',itemKey:'EXISTING',slot:'ref',hash:H('old')};
 let rev=1,commits=0;
 const data={[idx]:[old],idx_fabric:unrelated,idx_style:[]},staged={},writes=[];
 const get=()=>({exists:true,revision:String(rev),hashes:Object.fromEntries(Object.keys(data).map(k=>[k,H(JSON.stringify(data[k]))])),counts:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length])),recordCount:Object.values(data).flat().length,meta:{},summary:{}});
 return {data,writes,get commits(){return commits},call:async(a,p,w)=>{
  if(a==='smartManifest')return p.tool===t?get():{exists:true,revision:'master1',hashes:{},counts:{}};
  if(a==='smartBucket'&&!w){if(failAt==='readback'&&commits&&p.bucket===idx)return {records:[]};return {records:structuredClone(data[p.bucket]||[])}}
  if(a==='smartBucket'&&w){writes.push(p.bucket);staged[p.bucket]=p.records;if(failAt==='image'&&p.bucket.startsWith('img_'))throw Error('FAIL_IMAGE');return {}}
  if(a==='smartCommit'){assert.equal(p.allowShrink,false);assert.deepEqual(p.deleted,[]);assert.equal(p.baseRevision,String(rev));for(const k of p.changedBuckets)data[k]=staged[k];rev++;commits++;return {}}
  throw Error(a);
 }};
}
const p=(key,data)=>({key,name:key,row:5,data,thumb:'thumb',w:24,h:24,ah:'0'.repeat(64),bytes:10});
const args=items=>({domain:'accessory',name:'Synthetic accessory pictures.xlsx',today:'2026-12-28',parsed:{items,extracted:items.length,held:[],mixed:false,table:true},master:{revision:'master1',keys:new Set(['NEW','NEW2'])}});
test('candidate names only route material picture spreadsheets; not missing-photo lists or IE',()=>{
 assert.equal(photoCandidate('ACESSORY PIC Example.XLS'),'accessory');
 assert.equal(photoCandidate('Fabric photo.xlsx'),'fabric');
 assert.equal(photoCandidate('VRT_Trim_Photo_Missing_List.xlsx'),'');
 assert.equal(photoCandidate('IE Weekly approved.xlsx'),'');
 assert.equal(photoCandidate('Style Photos Example.xlsx'),'style');
});
test('stage originals before indexes, append only, reread and exact retry is zero write',async()=>{
 const c=mock(),a=args([p('NEW','data-one'),p('NEW2','data-two')]);
 const r=await importPhoto(c.call,a);assert.equal(r.added,2);assert.equal(c.commits,1);
 assert.deepEqual(c.writes.map(k=>k.split('_')[0]),['img','img','idx']);
 assert.equal(c.data.idx_accessory.length,3);assert.equal(c.data.idx_fabric.length,1);
 const again=await importPhoto(c.call,a);assert.equal(again.skipped,2);assert.equal(again.added,0);assert.equal(c.commits,1);
});
test('missing current exact code held, no write',async()=>{
 const c=mock(),r=await importPhoto(c.call,args([p('UNKNOWN','x')]));
 assert.equal(r.held[0].reason,'NO_CURRENT_MASTER');assert.equal(c.commits,0);
});
test('original staging error never commits',async()=>{
 const c=mock({failAt:'image'});await assert.rejects(importPhoto(c.call,args([p('NEW','d')])),/FAIL_IMAGE/);assert.equal(c.commits,0);
});
test('post-commit index failure is not reported success',async()=>{
 const c=mock({failAt:'readback'});await assert.rejects(importPhoto(c.call,args([p('NEW','d')])),/PHOTO_BUCKET_READBACK_FAILED/);
});

test('a different existing same-code image remains review, never appended',async()=>{
 const c=mock(),a=args([p('NEW','first')]);await importPhoto(c.call,a);
 const b=p('NEW','second');b.w=40;b.h=40;
 const r=await importPhoto(c.call,args([b]));assert.equal(r.added,0);assert.equal(r.held[0].reason,'EXISTING_PHOTO_DIFFERENT_REVIEW');assert.equal(c.commits,1);
});

test('style duplicate needs verified original, not new master; a new unknown style remains held',async()=>{
 const c=mock(),a=args([p('NEW','style-data')]);a.domain='style';a.parsed.schema='style';
 await importPhoto(c.call,a);assert.equal(c.commits,1);
 const b=args([p('NEW','style-data'),p('UNKNOWN','unknown-data')]);b.domain='style';b.parsed.schema='style';b.master.keys=new Set();
 const r=await importPhoto(c.call,b);assert.equal(r.skipped,1);assert.equal(r.held[0].reason,'NO_CURRENT_MASTER');assert.equal(c.commits,1);
});
test('style header is not imported into material index',async()=>{
 const c=mock(),a=args([p('NEW','x')]);a.parsed.schema='style';await assert.rejects(importPhoto(c.call,a),/PHOTO_SCHEMA_DOMAIN_MISMATCH/);assert.equal(c.commits,0);
});
