'use strict';
// IE original Excel files live in archive buckets (p:ie_source_*), 9-24 MB each. They must never block
// IE data from reaching the cloud, never be downloaded on every device, and never be overwritten by a
// device's smaller copy (2026-12-26: IE cloud stuck since 12/16 because these buckets timed out).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'..','vrt-smart-sync-v3.js'),'utf8');
const DATA='p:ie_updates_0',ARC='p:ie_source_04',tool='smv';
const upd={id:'v39:ie.updates:u1',_vrtEntity:'ie.updates',_smartBucket:'ie_updates_0',_vrtValue:{id:'u1',style:'A050',currentSmv:0.52}};
const upd2={id:'v39:ie.updates:u2',_vrtEntity:'ie.updates',_smartBucket:'ie_updates_0',_vrtValue:{id:'u2',style:'1734',currentSmv:9.1}};
const srcDoc={id:'v39:ie.sourceDocuments:s1',_vrtEntity:'ie.sourceDocuments',_smartBucket:'ie_source_04',_vrtValue:{id:'SRC-1',name:'OBD.xlsx',base64:'AAAA'}};
function boot(manifest,lsState,calls){
  const store=new Map();if(lsState)store.set('vrt_smart_sync_v32_state_'+tool,JSON.stringify(lsState));
  const ls={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
  const fetch=async(url,init)=>{const u=new URL(url),p=init&&init.body?JSON.parse(init.body):null,action=(p&&p.action)||u.searchParams.get('action');calls.push({action,bucket:(p&&p.bucket)||u.searchParams.get('bucket'),p});
    let data={};if(action==='smartManifest')data=manifest;else if(action==='smartBucket'&&!p){if(u.searchParams.get('bucket')===ARC)throw new Error('archive bucket must not be downloaded');data={records:[upd],hash:manifest.hashes[DATA]}}
    else if(action==='smartBucket')data={ok:true};else if(action==='smartCommit')data={revision:'rev1',updatedAt:'now'};else throw new Error('unexpected '+action);
    return{ok:true,status:200,text:async()=>JSON.stringify({ok:true,data})}};
  const bc={document:{readyState:'loading',addEventListener(){},querySelectorAll(){return[]}},location:{pathname:'/t',href:'https://example.test/t'},URL,fetch,Date,setTimeout,clearTimeout,TextEncoder,crypto:globalThis.crypto,indexedDB:{open(){const e=new Error('no idb');e.name='QuotaExceededError';throw e}},localStorage:ls,sessionStorage:ls};bc.window=bc;
  vm.runInNewContext(src,bc);return{S:bc.VRTSmartSync,store};
}
test('push uploads IE data without touching or waiting for the cloud archive bucket',async()=>{
  const manifest={exists:true,revision:'rev0',hashes:{[DATA]:'cloud-data',[ARC]:'cloud-arc-new'},counts:{[DATA]:1,[ARC]:19},meta:{}};
  // baseline: cloud data unchanged since last sync, cloud archive changed by another device
  const st={remoteHashes:{[DATA]:'cloud-data',[ARC]:'cloud-arc-old'},localHashes:{[DATA]:'local-old',[ARC]:'local-arc'},remoteMetaHash:'',localMetaHash:''};
  const calls=[];const{S}=boot(manifest,st,calls);
  const res=await S.push({url:'https://example.test/x',tool,records:[upd,upd2,srcDoc],meta:{},archiveBuckets:'^p:ie_source_'});
  assert.equal(res.ok,true,JSON.stringify(res));assert.ok(!res.needsPull);
  const ups=calls.filter(c=>c.action==='smartBucket'&&c.p).map(c=>c.bucket);assert.deepEqual(ups,[DATA]);
  const commit=calls.find(c=>c.action==='smartCommit').p;
  assert.equal(commit.hashes[ARC],'cloud-arc-new');assert.equal(commit.counts[ARC],19);assert.equal(commit.recordCount,2+19);assert.deepEqual(commit.deleted,[]);
});
test('without the option the same situation still waits for a pull (other modules unchanged)',async()=>{
  const manifest={exists:true,revision:'rev0',hashes:{[DATA]:'cloud-data',[ARC]:'cloud-arc-new'},counts:{[DATA]:1,[ARC]:19},meta:{}};
  const st={remoteHashes:{[DATA]:'cloud-data',[ARC]:'cloud-arc-old'},localHashes:{[DATA]:'local-old',[ARC]:'local-arc'},remoteMetaHash:'',localMetaHash:''};
  const calls=[];const{S}=boot(manifest,st,calls);
  const res=await S.push({url:'https://example.test/x',tool,records:[upd,upd2,srcDoc],meta:{}});
  assert.equal(res.needsPull,true);assert.equal(calls.filter(c=>c.action==='smartCommit').length,0);
});
test('pull skips archive downloads and keeps this device\'s original files',async()=>{
  const manifest={exists:true,revision:'rev0',hashes:{[DATA]:'cloud-data2',[ARC]:'cloud-arc-new'},counts:{[DATA]:1,[ARC]:19},meta:{}};
  const calls=[];const{S}=boot(manifest,null,calls);
  const res=await S.pull({url:'https://example.test/x',tool,localRecords:[upd2,srcDoc],meta:{},archiveBuckets:'^p:ie_source_',allowVolatileBucketCache:true});
  assert.equal(res.ok,true);assert.equal(res.missingBuckets.length,0,JSON.stringify(res.missingBuckets));
  assert.ok(calls.every(c=>c.bucket!==ARC));
  assert.ok(res.records.some(r=>r.id===srcDoc.id));assert.ok(res.records.some(r=>r.id===upd.id));
});
test('an archive bucket the cloud does not have yet is still uploaded',async()=>{
  const manifest={exists:true,revision:'rev0',hashes:{[DATA]:'cloud-data'},counts:{[DATA]:1},meta:{}};
  const st={remoteHashes:{[DATA]:'cloud-data'},localHashes:{[DATA]:'local-old'},remoteMetaHash:'',localMetaHash:''};
  const calls=[];const{S}=boot(manifest,st,calls);
  const res=await S.push({url:'https://example.test/x',tool,records:[upd,upd2,srcDoc],meta:{},archiveBuckets:'^p:ie_source_'});
  assert.equal(res.ok,true,JSON.stringify(res));
  assert.deepEqual(calls.filter(c=>c.action==='smartBucket'&&c.p).map(c=>c.bucket).sort(),[DATA,ARC].sort());
});
