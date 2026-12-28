const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{webcrypto}=require('node:crypto');
const src=fs.readFileSync(path.join(__dirname,'..','vrt-item-photos-v1.js'),'utf8');
const rule=src.slice(src.indexOf('function stable(v)'),src.indexOf('/* ── IndexedDB'));
const merge=src.slice(src.indexOf('function mergePhotoCache('),src.indexOf('async function reloadIdx('));
const pull=src.slice(src.indexOf('let pulling=null;'),src.indexOf('async function image(hash)'));
const make=new Function('g','crypto','TextEncoder',`\n${rule}\n${merge}\nreturn function(io){let IDX=new Map(io.local.map(r=>[r.id,r]));const ready=Promise.resolve(),gasUrl=()=>true,manifest=io.manifest,idbGet=io.idbGet,idbPut=io.idbPut,idbPutMany=io.idbPutMany,verifiedPhotoBucket=io.verifiedPhotoBucket,emit=()=>{},setStatus=io.status,push=async()=>{};\n${pull}\nreturn {pull,merge:rows=>mergePhotoCache(IDX,rows),rows:()=>[...IDX.values()],hash:bucketHash};};`)({crypto:webcrypto,TextEncoder},webcrypto,TextEncoder);
const photo=(id,extra={})=>({id,domain:'accessory',itemKey:'TRIM'+id,hash:'hash'+id,...extra});
test('partial IDB cache with matching marker is re-read, quota failure does not erase cloud index, next pull is zero-read',async()=>{
 const older=photo('1'),cloud=[older,photo('2'),photo('3')],statuses=[],writes=[],reads=[];
 let m;const io={local:[older],manifest:async()=>m,idbGet:async()=>({idx_accessory:m.hashes.idx_accessory}),idbPut:async(...a)=>writes.push(a),idbPutMany:async()=>{throw Object.assign(Error('full'),{name:'QuotaExceededError'})},verifiedPhotoBucket:async(_,k)=>{reads.push(k);return cloud},status:s=>statuses.push(s)};
 const x=make(io);m={exists:true,hashes:{idx_accessory:await x.hash(cloud)},counts:{idx_accessory:3}};
 await x.pull();assert.equal(reads.length,1);assert.equal(x.rows().length,3);assert.match(statuses.at(-1),/直接顯示雲端資料/);assert.equal(writes.at(-1)[1].idx_accessory,undefined);
 x.merge([older]);assert.equal(x.rows().length,3);await x.pull();assert.equal(reads.length,1);
});
test('cross-tab merge preserves current cloud values and pending local edits',()=>{
 const x=make({local:[photo('1',{caption:'new cloud'}),photo('2',{caption:'cloud only'})]});
 x.merge([photo('1',{caption:'old cache'}),photo('3',{_pend:1})]);assert.equal(x.rows().length,3);assert.equal(x.rows().find(r=>r.id==='1').caption,'new cloud');assert.equal(x.rows().find(r=>r.id==='3')._pend,1);
 x.merge([photo('3')]);assert.equal(x.rows().find(r=>r.id==='3')._pend,undefined);
});
test('one unreadable domain does not prevent other verified domains, error remains visible',async()=>{
 const statuses=[];const cloud=[photo('1')];let m;const x=make({local:[],manifest:async()=>m,idbGet:async()=>({}),idbPut:async()=>{},idbPutMany:async()=>{},verifiedPhotoBucket:async(_,k)=>{if(k==='idx_fabric')throw Error('network');return cloud},status:s=>statuses.push(s)});
 m={exists:true,hashes:{idx_fabric:'missing',idx_accessory:await x.hash(cloud)},counts:{idx_fabric:1,idx_accessory:1}};
 await x.pull();assert.equal(x.rows().length,1);assert.match(statuses.at(-1),/部分照片未能回讀/);
});
