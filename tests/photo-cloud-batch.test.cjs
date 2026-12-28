const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{webcrypto}=require('node:crypto');
const src=fs.readFileSync(path.join(__dirname,'..','vrt-item-photos-v1.js'),'utf8');
const rule=src.slice(src.indexOf('function stable(v)'),src.indexOf('/* ── IndexedDB'));
const fn=src.slice(src.indexOf('async function verifiedPhotoBatch('),src.indexOf('async function pushOnce()'));
const {batch,hashText,bucketHash}=new Function('g','crypto','TextEncoder',`const TOOL='item_photos',VERSION='test';${rule}\n${fn}\nreturn {batch:verifiedPhotoBatch,hashText,bucketHash};`)({crypto:webcrypto,TextEncoder},webcrypto,TextEncoder);
async function mock({commitError=false,badReadback=false,missing=false}={}){
 const data='data:image/jpeg;base64,c3ludGhldGljLXBpY3R1cmU=',h=await hashText(data),im={id:'im_'+h,hash:h,kind:'img',data,_smartBucket:'img_'+h},r={id:'ix_new',hash:h,domain:'accessory',itemKey:'DTXX0001',slot:'ref',_smartBucket:'idx_accessory',_pend:1};
 const old={id:'ix_old',hash:'old',domain:'accessory',itemKey:'DTXX0002',slot:'ref',_smartBucket:'idx_accessory'},other={id:'other',domain:'style',itemKey:'EXAMPLE',_smartBucket:'idx_style'};
 let rev=0;const live={idx_accessory:[old],idx_style:[other]},staged={},posts=[];
 const manifest=async()=>({exists:true,revision:'r'+rev,hashes:Object.fromEntries(await Promise.all(Object.entries(live).map(async([k,v])=>[k,await bucketHash(v)]))),counts:Object.fromEntries(Object.entries(live).map(([k,v])=>[k,v.length])),meta:{}});
 const io={manifest,local:async()=>missing?null:im,read:async(m,k)=>{if(badReadback&&rev>0&&k.startsWith('img_'))return[];return structuredClone(live[k]||[])},post:async q=>{
  posts.push(q);if(q.action==='smartBucket')staged[q.bucket]=structuredClone(q.records);
  else {assert.equal(q.baseRevision,'r'+rev);assert.equal(q.allowShrink,false);assert.deepEqual(q.deleted,[]);assert.ok(!q.changedBuckets.includes('idx_style'));if(!badReadback)Object.assign(live,staged);else Object.assign(live,staged);rev++;if(commitError&&rev===1)throw Error('transient after commit');}
 }};
 return {r,im,io,live,posts};
}
test('photo originals staged before index, unrelated domain and old photo preserved, reimport verifies without write',async()=>{
 const m=await mock();await batch([m.r],m.io);assert.equal(m.live.idx_accessory.length,2);assert.equal(m.live.idx_style.length,1);assert.ok(m.posts[0].bucket.startsWith('img_'));assert.equal(m.posts[1].bucket,'idx_accessory');
 const n=m.posts.length;await batch([m.r],m.io);assert.equal(m.posts.length,n);
});
test('missing original does not publish dangling index',async()=>{
 const m=await mock({missing:true});await assert.rejects(batch([m.r],m.io),/缺少照片原圖/);assert.equal(m.posts.length,0);assert.equal(m.live.idx_accessory.length,1);
});
test('commit response lost, retry verifies existing records instead of adding duplicate',async()=>{
 const m=await mock({commitError:true});await assert.rejects(batch([m.r],m.io),/transient/);const n=m.posts.length;await batch([m.r],m.io);assert.equal(m.posts.length,n);assert.equal(m.live.idx_accessory.length,2);
});
test('cloud readback failure rejects and cannot clear pending',async()=>{
 const m=await mock({badReadback:true});await assert.rejects(batch([m.r],m.io),/原圖雲端回讀失敗/);
});
test('batch displays add errors and uses bounded eight-image commit',()=>{
 assert.match(src,/const PUSH_BATCH=8;/);assert.match(src,/failed\.push\(\.\.\.r\.err\)/);assert.match(src,/await verifiedPhotoBatch\(pend/);assert.match(src,/await idbPutMany\('idx',done\)/);assert.match(src,/QuotaExceeded\|quota/);
});
test('cloud-first material preview verifies nine source photos in two commits and exact repeat is zero-write',async()=>{
 const def=src.split('\n').filter(l=>/^const (normKey|ham|ymNow|isoLocal)=/.test(l)).join('\n');
 const run=new Function('g','crypto','TextEncoder',`const TOOL='item_photos',VERSION='test',PUSH_BATCH=8;${rule}\n${def}\n${fn}\nreturn materialCloudBatch;`)({crypto:webcrypto,TextEncoder},webcrypto,TextEncoder);
 const m=await mock(),saved=[],prep=async f=>{const data='data:image/jpeg;base64,'+Buffer.from(f.name).toString('base64');return {data,hash:await hashText(data),thumb:'thumb',w:100,h:100,bytes:100,ah:'10101010',sk:false}};
 const inputs=Array.from({length:9},(_,i)=>({file:{name:'synthetic-'+i+'.jpg'},ctx:{domain:'accessory',key:'TRIM'+i,slot:'ref',name:'synthetic'}}));
 const io={...m.io,prepare:prep,saved:r=>saved.push(r)};
 const result=await run(inputs,io);assert.equal(result.filter(x=>x.added===1).length,9);assert.equal(saved.length,9);
 assert.equal(m.posts.filter(x=>x.action==='smartCommit').length,2);assert.equal(m.live.idx_accessory.length,10);
 const n=m.posts.length,repeat=await run(inputs,io);assert.equal(repeat.filter(x=>x.dup===1).length,9);assert.equal(m.posts.length,n);
});
