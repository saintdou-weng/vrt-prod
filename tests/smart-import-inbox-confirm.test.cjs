/* v1.4.1: the cloud inbox item is marked done only when the page confirms the import (markDone), never at hand-off / queue time */
'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
function fakeIDB(){const stores={};const req=()=>({readyState:'pending',result:undefined,onsuccess:null,onerror:null});
  const db={objectStoreNames:{contains:n=>!!stores[n]},createObjectStore:(n,o)=>{stores[n]={key:o.keyPath,m:new Map()}},close(){},
    transaction:(n)=>{const t={oncomplete:null,onerror:null,onabort:null};const s=stores[n];
      t.objectStore=()=>({getAll(){const r=req();r.result=[...s.m.values()].map(v=>JSON.parse(JSON.stringify(v)));r.readyState='done';return r},
        get(k){const r=req();r.result=s.m.has(k)?JSON.parse(JSON.stringify(s.m.get(k))):undefined;r.readyState='done';return r},
        put(v){s.m.set(v[s.key],JSON.parse(JSON.stringify(v)));const r=req();r.readyState='done';return r},
        delete(k){s.m.delete(k);const r=req();r.readyState='done';return r}});
      setTimeout(()=>t.oncomplete&&t.oncomplete(),0);return t}};
  return {open(){const q=req();setTimeout(()=>{q.result=db;q.onupgradeneeded&&q.onupgradeneeded();q.onsuccess&&q.onsuccess()},0);return q}}}
(async()=>{
  const calls=[];const store={vrt_portal_gas_url:'https://gas.test/exec'};
  const g={console,setTimeout,clearTimeout,Promise,indexedDB:fakeIDB(),
    localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}},
    location:{pathname:'/vrt-prod/blank.html',hash:'',search:''},navigator:{language:'zh-TW'},
    document:{readyState:'loading',addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({style:{},setAttribute(){},appendChild(){},addEventListener(){}}),head:{appendChild(){}},body:{appendChild(){}}},
    addEventListener(){},dispatchEvent(){},
    fetch:async(u,o)=>{calls.push(JSON.parse(o.body));return {json:async()=>({ok:true})}}};
  g.window=g;g.globalThis=g;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','vrt-smart-import-v1.js'),'utf8'),g);
  const S=g.VRTSmartImport;assert.strictEqual(S.version,'1.4.6');
  // fill the ledger the way a hand-off leaves it, through the module's own idb (forget() deletes, ledger() reads)
  const d=await new Promise(r=>{const q=g.indexedDB.open('VRT_SmartImport',2);q.onsuccess=()=>r(q.result);q.onupgradeneeded=()=>{}});
  const put=v=>new Promise(r=>{const t=d.transaction('ledger','readwrite');t.objectStore('ledger').put(v);t.oncomplete=r});
  await S.ledger();
  await put({hash:'h1',module:'cutting',status:'handed',name:'a.xlsx',inboxId:'IN1'});
  await put({hash:'h1k',module:'cutting',status:'handed',name:'a.xlsx',inboxId:'IN1',parent:'a.xlsx'});
  await put({hash:'h2',module:'qc',status:'handed',name:'q.xlsx',inboxId:'IN2'});
  await put({hash:'h3',module:'cutting',status:'queued',name:'b.xlsx',inboxId:'IN3'});
  await put({hash:'h4',module:'cutting',status:'handed',name:'old.xlsx'});
  await S.markDone('cutting');
  const L=Object.fromEntries((await S.ledger()).map(x=>[x.hash,x.status]));
  assert.deepStrictEqual(L,{h1:'done',h1k:'done',h2:'handed',h3:'queued',h4:'done'});
  assert.deepStrictEqual(calls.map(c=>[c.action,c.id,c.status]),[['inboxDone','IN1','done']],'only the confirmed cutting file is marked done in the cloud, once');
  // the hand-off code no longer reports 'done' to the cloud for handed / queued files
  const src=fs.readFileSync(path.join(__dirname,'..','vrt-smart-import-v1.js'),'utf8');
  assert.ok(/if\(status==='done'\)await inboxConfirm/.test(src));
  console.log('smart-import-inbox-confirm: ok');
})().catch(e=>{console.error(e);process.exit(1)});
