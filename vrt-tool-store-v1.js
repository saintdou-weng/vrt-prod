/* vrt-tool-store-v1.js — 2026-12-26
   各生產模組在這台電腦的資料庫（IndexedDB）怎麼讀、怎麼寫，原本只寫在首頁 portal_v2.html 裡。
   搬成共用檔，讓首頁、生產總覽、訂單、裝箱、IE、排單產能都用同一份規則，從雲端把別的模組資料補到這台電腦。
   VRTToolStore.ensure(['sewing','prodplan'], {maxAgeMin:30}) → 這台電腦沒有、或超過 30 分鐘沒拉過，就用智慧拉取補（只下載，不上傳）。
   只有首頁設 window.VRT_TOOLSTORE_GLOBALS=true 時才把舊名稱（TOOLS、idbGetAll…）放到全域，其他頁面一律用 VRTToolStore，不會蓋掉頁面自己的同名函式。 */
(function(g){
if(g.VRTToolStore)return;
// ─── DATA DEFINITIONS (how to read/write each tool) ────────
const TOOLS = {
  // v4.14: same cloud layout as vrt-qc-v42.js — records + KPI rows (kpi_YYYY-MM buckets) + source METADATA only (never the base64
  // attachment); on write the local attachments are kept and merged with the cloud metadata, KPI rows land in their own store.
  qc:{read:async()=>{const records=await VRTProdStorage.all('VRT_FinalQC','records',{keyPath:'id'}),kpi=await VRTProdStorage.all('VRT_FinalQC','kpi',{keyPath:'id'}),sources=await VRTProdStorage.all('VRT_FinalQC','sources',{keyPath:'id'});const rows=records.concat(kpi.map(k=>({...k,_vrtEntity:'qc.kpi',_smartBucket:'kpi_'+String(k.date||'').slice(0,7)})),sources.map(s=>({id:s.id,_vrtEntity:'qc.source',_vrtValue:{id:s.id,name:s.name,size:s.size,hash:s.hash||s.id,updatedAt:s.updatedAt||'',hasLocalAttachment:!!s.base64}})));return{tool:'qc',records:rows,recordCount:rows.length,schemaVersion:413,sourceAttachmentPolicy:'metadata-only'}},
      write:async data=>{const rows=data.records||[];const plain=rows.filter(r=>!r._vrtEntity),kpi=rows.filter(r=>r._vrtEntity==='qc.kpi').map(r=>{const k={...(r._vrtValue||r)};delete k._vrtEntity;delete k._smartBucket;delete k._vrtValue;return k}),srcMeta=rows.filter(r=>r._vrtEntity==='qc.source').map(r=>r._vrtValue).filter(Boolean);
        await VRTProdStorage.replaceAll('VRT_FinalQC','records',plain,{keyPath:'id'});if(kpi.length||rows.some(r=>r._vrtEntity==='qc.kpi'))await VRTProdStorage.replaceAll('VRT_FinalQC','kpi',kpi,{keyPath:'id'});
        const local=await VRTProdStorage.all('VRT_FinalQC','sources',{keyPath:'id'}),byId=new Map(local.map(s=>[s.id,s]));const merged=srcMeta.map(m=>{const l=byId.get(m.id);return l?{...l,name:m.name||l.name,size:m.size||l.size,hash:m.hash||l.hash,updatedAt:m.updatedAt||l.updatedAt}:{id:m.id,name:m.name,size:m.size,hash:m.hash,updatedAt:m.updatedAt||''}});for(const l of local)if(!srcMeta.some(m=>m.id===l.id))merged.push(l);
        await VRTProdStorage.replaceAll('VRT_FinalQC','sources',merged,{keyPath:'id'});return rows.length}},
  sewing:{
    read:async()=>{const recs=await idbGetAll('VRT_SewingProduction',1,'daily_records'),eff=await idbGetAll('VRT_SewingProduction',1,'eff_records');if(!recs.length)return null;return{tool:'sewing',recordCount:recs.length,records:recs,eff,summary:{source:'VRT_SewingProduction'}}},
    write:async data=>{let recs=Array.isArray(data.records)?data.records:[];if(!recs.length&&data.lsKeys?.sewing_prod_v1)try{recs=JSON.parse(data.lsKeys.sewing_prod_v1)}catch(_){};if(!recs.length)return 0;await idbReplaceAll('VRT_SewingProduction',1,'daily_records',recs);if(Array.isArray(data.eff))await idbReplaceAll('VRT_SewingProduction',1,'eff_records',data.eff);try{localStorage.setItem('vrt_sewing_record_count',String(recs.length));localStorage.setItem('vrt_sewing_max_date',recs.reduce((m,r)=>String(r.date||'')>m?String(r.date||''):m,''))}catch(_){}return recs.length}
  },
  cutting:{
    read:async()=>{const recs=await idbGetAll('CuttingProd',2,'cutting_records');return recs.length?{tool:'cutting',recordCount:recs.length,records:recs}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:(data.idbStore?.records||[]);if(!recs.length)return 0;return await idbReplaceAll('CuttingProd',2,'cutting_records',recs)}
  },
  orders:{
    /* 2026-12-26：訂單雲端格式（v4.14 起）：po_lines 是一般列；表頭／週報／匯入／解析紀錄是「信封」列（_vrtEntity）。
       原本這裡把信封列整批當成 PO 明細存進 po_lines、週報表沒補 → 首頁自動補資料後，訂單頁的週報、三方比對變空白。
       現在照訂單頁 ordApplyCloud 的方式拆回各表；讀的時候（有 shared/orders-parsers.js 才能）照訂單頁 ordCloudRecords 組回信封。 */
    read:async()=>{const po=(await idbGetAll('FactoryDB',15,'po_lines')).filter(r=>r&&!r._vrtEntity);if(!po.length)return null;const hdr=await idbGetAll('FactoryDB',15,'po_headers'),wk=await idbGetAll('FactoryDB',15,'weekly_snapshots'),imp=await idbGetAll('FactoryDB',15,'order_imports'),aud=await idbGetAll('FactoryDB',15,'parse_audit');
      const recs=po.slice();if(typeof ordEnvelope==='function'){const side={po_headers:hdr,weekly_snapshots:wk,order_imports:imp,parse_audit:aud};for(const [st,rows] of Object.entries(side)){const m=new Map();for(const r of rows){let e;try{e=ordEnvelope(st,r)}catch(_){continue}const o=m.get(e.id);if(!o||String(e.updatedAt||'')>String(o.updatedAt||'')||(String(e.updatedAt||'')===String(o.updatedAt||'')&&(Number(r.id)||0)>(Number(o._localId)||0))){e._localId=r.id;m.set(e.id,e)}}for(const e of m.values()){delete e._localId;recs.push(e)}}}
      return{tool:'orders',recordCount:po.length,records:recs,lsKeys:{orderSetsV3:localStorage.getItem('orderSetsV3')||'{}'},idbData:{po_headers:hdr,weekly_snapshots:wk,order_imports:imp,parse_audit:aud},summary:{weeklySnapshots:wk.length}}},
    write:async data=>{const all=Array.isArray(data.records)?data.records:[],plain=all.filter(r=>r&&!r._vrtEntity);const ENT={'orders.header':'po_headers','orders.weekly':'weekly_snapshots','orders.import':'order_imports','orders.audit':'parse_audit'},side={};
      for(const r of all){const st=r&&ENT[r._vrtEntity];if(st&&r._vrtValue&&!r.deleted)(side[st]=side[st]||[]).push(r)}
      let nid=Date.now()*1000;const dedupe=rows=>{const m=new Map();for(const e of rows){const v=e._vrtValue,u=v.uid||String(e.id||'').replace(/^orders\.\w+:/,'');const o=m.get(u);if(!o||String(v.updated_at||v.imported_at||'')>=String(o.updated_at||o.imported_at||''))m.set(u,v)}return [...m.values()].map(v=>{const x={...v};x.uid=x.uid||'';delete x.id;x.id=++nid;return x})};
      const id={};for(const st of ['po_headers','weekly_snapshots','order_imports','parse_audit']){if(side[st])id[st]=st==='po_headers'?side[st].map(e=>e._vrtValue):dedupe(side[st]);else if(data.idbData&&Array.isArray(data.idbData[st]))id[st]=data.idbData[st]}
      if(plain.length)id.po_lines=plain;for(const [k,v] of Object.entries(id))if(Array.isArray(v))await idbReplaceAll('FactoryDB',15,k,v);if(data.lsKeys?.orderSetsV3)try{localStorage.setItem('orderSetsV3',data.lsKeys.orderSetsV3)}catch(_){}return plain.length}
  },
  shipping:{read:async()=>{const recs=await idbGetAll('VRT_Shipping',1,'shipping_records'),meta=await idbKvGet('VRT_Shipping',1,'shipping_meta','state');return recs.length?{tool:'shipping',recordCount:recs.length,records:recs,summary:{filename:meta?.filename||'',savedAt:meta?.savedAt||''}}:null},write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;await idbReplaceAll('VRT_Shipping',1,'shipping_records',recs);await idbKvPut('VRT_Shipping',1,'shipping_meta','state',{filename:'Cloud',savedAt:new Date().toISOString(),count:recs.length});return recs.length}},
  smv:{
    read:async()=>{const d=await VRTDomain39.readDomain('smv'),records=VRTDomain39.pack('smv',d);return{tool:'smv',recordCount:records.length,records,...VRTDomain39.metaFor('smv',d)}},
    write:async data=>{await VRTDomain39.apply('smv',data.records||[],data);return(data.records||[]).length}
  },
  cuttingplan:{
    read:async()=>{const recs=await idbGetAll('CuttingProd',2,'plan_records');return recs.length?{tool:'cuttingplan',recordCount:recs.length,records:recs}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;return await idbReplaceAll('CuttingProd',2,'plan_records',recs)}
  },
  /* 2027-01-01：布料到廠推算（vrt-fabric-eta-v1.js；PSJERP 每天 ERP 匯入後算好推上來，這裡只讀） */
  fabriceta:{
    read:async()=>{const recs=await idbGetAll('VRT_FabricEta',1,'records');return recs.length?{tool:'fabriceta',recordCount:recs.length,records:recs}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;await idbReplaceAll('VRT_FabricEta',1,'records',recs);return recs.length}
  },
  podelivery:{
    read:async()=>{let recs=await idbGetAll('vrt_pocc_db',1,'records');if(!recs.length)try{recs=JSON.parse(localStorage.getItem('vrt_pocc_records')||'[]')}catch(_){};return recs.length?{tool:'podelivery',recordCount:recs.length,records:recs}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;await idbReplaceAll('vrt_pocc_db',1,'records',recs);return recs.length}
  },
  bom:{
    read:async()=>{let raw=await idbKvGet('vrt_bom2_v1',1,'kv','state');if(!raw){const ls=localStorage.getItem('vrt_bom2_state');if(ls&&ls.indexOf('_idbOnly')<0)raw=ls}if(!raw)return null;let cnt=1;try{const st=typeof raw==='string'?JSON.parse(raw):raw;cnt=(st.styles||st.boms||st.items||[]).length||1;raw=typeof raw==='string'?raw:JSON.stringify(raw)}catch(_){}return{tool:'bom',recordCount:cnt,bomState:raw}},
    write:async data=>{const raw=data.bomState;if(!raw)return 0;await idbKvPut('vrt_bom2_v1',1,'kv','state',raw);try{localStorage.setItem('vrt_bom2_state',JSON.stringify({_idbOnly:true,count:data.recordCount||1}))}catch(_){}return data.recordCount||1}
  },
  fg:{
    /* 2026-12-26：FG 雲端也帶 PO 交期參考（_vrtEntity:'fg.orderref'），存回 order_ref，不混進 FG 庫存 */
    read:async()=>{const recs=await idbGetAll('VRT_FGInventory',2,'fg_records'),oref=await idbGetAll('VRT_FGInventory',2,'order_ref');const all=recs.concat(oref.filter(r=>r&&r.key).map(r=>({...r,id:'oref|'+r.key,_vrtEntity:'fg.orderref'})));return recs.length?{tool:'fg',recordCount:all.length,records:all}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;const fg=recs.filter(r=>r&&!r._vrtEntity),oref=recs.filter(r=>r&&r._vrtEntity==='fg.orderref').map(r=>{const o={...r};delete o._vrtEntity;delete o.id;delete o._smartBucket;return o});
      if(oref.length)await idbReplaceAll('VRT_FGInventory',2,'order_ref',oref);return await idbReplaceAll('VRT_FGInventory',2,'fg_records',fg)}
  },
  spareparts:{
    read:async()=>{const d=await VRTDomain39.readDomain('spareparts'),records=VRTDomain39.pack('spareparts',d);return{tool:'spareparts',recordCount:records.length,records,...VRTDomain39.metaFor('spareparts',d)}},
    write:async data=>{await VRTDomain39.apply('spareparts',data.records||[],data);return(data.records||[]).length}
  },
  prodplan:{
    read:async()=>{const recs=await idbGetAll('VRT_ProductionPlan',1,'plan_records'),m=await idbKvGet('VRT_ProductionPlan',1,'plan_meta','state');return recs.length?{tool:'prodplan',recordCount:recs.length,records:recs,planVersions:m?.versions||[],summary:{source:m?.source||''}}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;await idbReplaceAll('VRT_ProductionPlan',1,'plan_records',recs);await idbKvPut('VRT_ProductionPlan',1,'plan_meta','state',{source:'Cloud',savedAt:new Date().toISOString(),versions:Array.isArray(data.planVersions)?data.planVersions:[]});return recs.length}
  },
  custstats:{
    read:async()=>{const st=await idbKvGet('vrt_custstats_v31',1,'data','current');if(!st||!Array.isArray(st.details)||!st.details.length)return null;const head=Object.assign({},st,{details:[]});return{tool:'custstats',recordCount:st.details.length,records:st.details,idbData:{custSummary:head},summary:{orderQty:st.overall?.orderQty||0,balanceQty:st.overall?.balanceQty||0}}},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[],head=data.idbData?.custSummary||data.summaryData||{};if(!recs.length&&!head.overall)return 0;const st=Object.assign({},head,{details:recs,source:'Cloud',savedAt:new Date().toISOString()});await idbKvPut('vrt_custstats_v31',1,'data','current',st);return recs.length}
  },
  fabric:{
    read:async()=>{let st=await idbKvGet('VRT_FabricStockDB',1,'app','state');if(!st){try{st=JSON.parse(localStorage.getItem('vrt_fabric_stock_v1')||'null')}catch(_){}}if(!st)return null;const recs=[...(st.movements||[]).map(r=>({...r,stockType:'fabric_movement'})),...(st.tombstones||[]).map(r=>({...r,stockType:'tombstone',deleted:true})),...(st.current||[]).map(r=>Object.assign({},r,{stockType:'current'})),...(st.old||[]).map(r=>Object.assign({},r,{stockType:'old_usage'})),...(st.accessory||[]).map(r=>Object.assign({},r,{stockType:'accessory'}))];return{tool:'fabricstock',recordCount:recs.length,records:recs,idbData:{fabricMeta:{savedAt:st.savedAt||'',sourceFiles:st.sourceFiles||[]}},summary:{current:(st.current||[]).length,old:(st.old||[]).length,accessory:(st.accessory||[]).length}}},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[],prior=await idbKvGet('VRT_FabricStockDB',1,'app','state')||{},st={...prior,...data.idbData?.fabricMeta};const merge=(a,b)=>{const m=new Map((a||[]).map(r=>[r.id||JSON.stringify(r),r]));for(const r of b){const k=r.id||JSON.stringify(r),old=m.get(k);if(!old||String(r.updatedAt||r.deletedAt||'')>=String(old.updatedAt||old.deletedAt||''))m.set(k,r)}return [...m.values()]};st.tombstones=merge(prior.tombstones,recs.filter(r=>r.deleted));const dead=new Set(st.tombstones.map(r=>r.id));for(const [key,type] of [['current','current'],['old','old_usage'],['accessory','accessory'],['movements','fabric_movement']])st[key]=merge(prior[key],recs.filter(r=>r.stockType===type&&!r.deleted)).filter(r=>!dead.has(r.id));await idbKvPut('VRT_FabricStockDB',1,'app','state',st);return recs.length}
  },
  fabricdelivery:{
    read:async()=>{const st=await idbKvGet('VRT_FabricDelivery',1,'app_state','state');if(!st)return null;const recs=[];(st.orders||[]).forEach(x=>recs.push({...x,syncType:'order'}));(st.greige||[]).forEach(x=>recs.push({...x,syncType:'greige'}));(st.tachiang||[]).forEach(x=>recs.push({...x,syncType:'tachiang'}));(st.outsource||[]).forEach(x=>recs.push({...x,syncType:'outsource'}));return recs.length?{tool:'fabricdelivery',recordCount:recs.length,records:recs,aliases:st.aliases||{},versionHistory:st.versions||[],summary:{orders:(st.orders||[]).length,greige:(st.greige||[]).length,tachiang:(st.tachiang||[]).length,outsource:(st.outsource||[]).length}}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;let st=await idbKvGet('VRT_FabricDelivery',1,'app_state','state')||{};st.orders=recs.filter(x=>x.syncType==='order').map(({syncType,...x})=>x);st.greige=recs.filter(x=>x.syncType==='greige').map(({syncType,...x})=>x);st.tachiang=recs.filter(x=>x.syncType==='tachiang').map(({syncType,...x})=>x);st.outsource=recs.filter(x=>x.syncType==='outsource').map(({syncType,...x})=>x);if(data.aliases)st.aliases=data.aliases;if(Array.isArray(data.versionHistory))st.versions=data.versionHistory;await idbKvPut('VRT_FabricDelivery',1,'app_state','state',st);return recs.length}
  },
  monthship:{
    read:async()=>{const recs=await idbGetAll('VRT_MonthlyShipping',1,'shipping_records'),m=await idbKvGet('VRT_MonthlyShipping',1,'shipping_meta','state');return recs.length?{tool:'monthship',recordCount:recs.length,records:recs,versions:m?.versions||[],qa:m?.qa||[]}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;await idbReplaceAll('VRT_MonthlyShipping',1,'shipping_records',recs);await idbKvPut('VRT_MonthlyShipping',1,'shipping_meta','state',{source:'Cloud',savedAt:new Date().toISOString(),versions:Array.isArray(data.versions)?data.versions:[],qa:data.qa||[]});return recs.length}
  },
  /* 2026-12-26：裁剪用布＋裝箱（vrt_cut_pack_v1.html 的 VRT_CutPack）也能從首頁拉 */
  packing:{read:async()=>{const recs=await idbGetAll('VRT_CutPack',1,'packing');return recs.length?{tool:'packing',recordCount:recs.length,records:recs}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;return await idbReplaceAll('VRT_CutPack',1,'packing',recs)}},
  cutdetail:{read:async()=>{const recs=await idbGetAll('VRT_CutPack',1,'cutdetail');return recs.length?{tool:'cutdetail',recordCount:recs.length,records:recs}:null},
    write:async data=>{const recs=Array.isArray(data.records)?data.records:[];if(!recs.length)return 0;return await idbReplaceAll('VRT_CutPack',1,'cutdetail',recs)}}
};

function portalPrimary(payload,tool){
  if(!payload)return[];if(tool==='bom'){try{const st=JSON.parse(payload.bomState||'{}');return st.styles||[]}catch(_){return[]}}
  if(Array.isArray(payload.records))return payload.records;if(Array.isArray(payload.idbStore?.records))return payload.idbStore.records;if(Array.isArray(payload.idbData?.po_lines))return payload.idbData.po_lines;if(Array.isArray(payload.data?.txns))return payload.data.txns;if(Array.isArray(payload.data?.parts))return payload.data.parts;return[];
}
function portalMeta(payload,tool){
  if(tool==='smv')return {domainVersion:39,ieSettings:payload.ieSettings||{},ieIntegration:payload.ieIntegration||{}};
  if(tool==='spareparts')return {domainVersion:39};
  if(tool==='qc')return {schemaVersion:413,sourceAttachmentPolicy:'metadata-only'};   // v4.14: identical to vrt-qc-v42.js so portal and module share one meta hash
  if(tool==='bom'){let st={};try{st=JSON.parse(payload.bomState||'{}')}catch(_){}return{customers:st.customers||[]}}
  const m={...payload};delete m.records;if(m.idbStore)m.idbStore={...m.idbStore,records:[]};if(m.idbData)m.idbData={...m.idbData};if(m.idbData)delete m.idbData.po_lines;if(m.data&&Array.isArray(m.data.txns))m.data={...m.data,txns:[]};return m;
}
function portalRebuild(tool,recs,meta,localPayload){
  meta=meta||{};if(tool==='bom'){let st={};try{st=JSON.parse(localPayload?.bomState||'{}')}catch(_){}st=Object.assign({customers:[],styles:[],settings:{},activity:[],meta:{}},st,{styles:recs,customers:Array.isArray(meta.customers)?meta.customers:(st.customers||[])});st.meta=Object.assign({},st.meta||{},{rev:meta.rev||st.meta?.rev||0,lastSync:new Date().toISOString()});return{bomState:JSON.stringify(st),recordCount:recs.length}}
  if(tool==='orders')return{...meta,records:recs,idbData:{...(meta.idbData||{}),po_lines:recs}};
  if(tool==='smv')return{...meta,records:recs,idbStore:{...(meta.idbStore||{}),records:recs}};
  if(tool==='spareparts')return{...meta,records:recs,dataMeta:{...(meta.dataMeta||meta.data||{})}};
  if(tool==='custstats')return{...meta,records:recs,summaryData:meta.summaryData?{...meta.summaryData,details:recs}:undefined};
  return{...meta,records:recs};
}

// Known stores used by the portal.  Existing databases are opened at their
// current version; missing stores are added without replacing existing data.
const IDB_SCHEMAS={
  VRT_SewingProduction:{ver:2,stores:{daily_records:{keyPath:'id'},eff_records:{keyPath:'id'},system_meta:{keyPath:'key'},analysis_history:{keyPath:'analysisDate'},analytics_monthly:{keyPath:'yearMonth'}}},
  CuttingProd:{ver:2,stores:{cutting_records:{keyPath:'id'},sewing_cache:{keyPath:'id'},plan_records:{keyPath:'id'},variance_records:{keyPath:'id'},history_records:{keyPath:'id'},style_records:{keyPath:'id'},plan_meta:null}},
  FactoryDB:{ver:15,stores:{po_lines:{keyPath:'id',autoIncrement:true},po_headers:{keyPath:'id',autoIncrement:true},weekly_snapshots:{keyPath:'id',autoIncrement:true},order_imports:{keyPath:'id',autoIncrement:true},parse_audit:{keyPath:'id',autoIncrement:true}}},
  VRT_SMV_Manager_v52:{ver:1,stores:{smv_snapshots:{keyPath:'id'}}},vrt_ie_smv_integrated_v2:{ver:1,stores:{state:null}},
  VRT_FabricEta:{ver:1,stores:{records:{keyPath:'id'}}},
  vrt_pocc_db:{ver:1,stores:{records:{keyPath:'id'}}},vrt_bom2_v1:{ver:1,stores:{kv:null}},VRT_FGInventory:{ver:2,stores:{fg_records:{keyPath:'id'},order_ref:{keyPath:'key'}}},
  vrt_spareparts:{ver:2,stores:{parts:{keyPath:'id'},txns:{keyPath:'id'},versions:{keyPath:'id'},suppliers:{keyPath:'id'},invoices:{keyPath:'id'},ocrhist:{keyPath:'id'}}},
  vrt_custstats_v31:{ver:1,stores:{data:null}},VRT_FabricStockDB:{ver:1,stores:{app:null}},
  VRT_Shipping:{ver:1,stores:{shipping_records:{keyPath:'id'},shipping_meta:null}},VRT_ProductionPlan:{ver:1,stores:{plan_records:{keyPath:'id'},plan_meta:null}},
  VRT_FabricDelivery:{ver:1,stores:{app_state:null}},VRT_MonthlyShipping:{ver:1,stores:{shipping_records:{keyPath:'id'},shipping_meta:null}},
  VRT_CutPack:{ver:1,stores:{packing:{keyPath:'id'},cutdetail:{keyPath:'id'},meta:{keyPath:'k'}}}
};

function _buildStores(db, schema) {
  Object.keys(schema.stores).forEach(name => {
    if (!db.objectStoreNames.contains(name)) {
      const opt = schema.stores[name];
      if (opt) db.createObjectStore(name, opt);
      else     db.createObjectStore(name);
    }
  });
}

function openHealedDB(dbName) {
  const schema = IDB_SCHEMAS[dbName];
  if (!schema) return Promise.reject(new Error('未知資料庫：' + dbName));
  const needed = Object.keys(schema.stores);

  function tryOpen(ver) {
    return new Promise((res, rej) => {
      const req = ver ? indexedDB.open(dbName, ver) : indexedDB.open(dbName);
      req.onupgradeneeded = e => _buildStores(e.target.result, schema);
      req.onblocked = () => (typeof g.log==='function'?g.log:console.warn)('⚠ ' + dbName + ' 升級被封鎖，請關閉其他使用中的模組分頁後重試', 'err');
      req.onsuccess = e => res(e.target.result);
      req.onerror   = () => rej(req.error);
    });
  }

  return tryOpen(schema.ver)
    .catch(err => {
      // VersionError：既有版本比 schema 高 → 不帶版本開啟
      if (err && err.name === 'VersionError') return tryOpen(null);
      throw err;
    })
    .then(db => {
      if (needed.every(s => db.objectStoreNames.contains(s))) return db;
      // 缺 store（先前被建成空庫）→ 升一版補建，資料不會遺失
      const nextVer = db.version + 1;
      db.close();
      return tryOpen(nextVer);
    });
}

function idbGetAll(dbName, ver, store) {
  return openHealedDB(dbName).then(db => new Promise((res) => {
    if (!db.objectStoreNames.contains(store)) { db.close(); res([]); return; }
    const q = db.transaction(store, 'readonly').objectStore(store).getAll();
    q.onsuccess = () => { const r = q.result || []; db.close(); res(r); };
    q.onerror   = () => { db.close(); res([]); };
  })).catch(() => []);
}

function idbPutAll(dbName, ver, store, records) {
  return openHealedDB(dbName).then(db => new Promise((res, rej) => {
    if (!db.objectStoreNames.contains(store)) { db.close(); res(0); return; }
    const tx = db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    records.forEach(r => os.put(r));
    tx.oncomplete = () => { db.close(); res(records.length); };
    tx.onerror    = e  => { db.close(); rej(e); };
  }));
}

function idbReplaceAll(dbName, ver, store, records) {
  return openHealedDB(dbName).then(db => new Promise((res, rej) => {
    if (!db.objectStoreNames.contains(store)) { db.close(); res(0); return; }
    const tx=db.transaction(store,'readwrite'),os=tx.objectStore(store);os.clear();(records||[]).forEach(r=>os.put(r));
    tx.oncomplete=()=>{db.close();res((records||[]).length)};tx.onerror=e=>{db.close();rej(tx.error||e)};
  }));
}

// kv 型 store（out-of-line key，例如 BOM 的 vrt_bom2_v1/kv）
function idbKvGet(dbName, ver, store, key) {
  return openHealedDB(dbName).then(db => new Promise((res) => {
    if (!db.objectStoreNames.contains(store)) { db.close(); res(null); return; }
    const q = db.transaction(store, 'readonly').objectStore(store).get(key);
    q.onsuccess = () => { const r = q.result || null; db.close(); res(r); };
    q.onerror   = () => { db.close(); res(null); };
  })).catch(() => null);
}

function idbKvPut(dbName, ver, store, key, value) {
  return openHealedDB(dbName).then(db => new Promise((res, rej) => {
    if (!db.objectStoreNames.contains(store)) { db.close(); res(false); return; }
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => { db.close(); res(true); };
    tx.onerror    = e  => { db.close(); rej(e); };
  }));
}

const LS_PULLED='vrt_toolstore_pulled|';
function lastPulled(tool){try{return Number(localStorage.getItem(LS_PULLED+tool))||0}catch(_){return 0}}
function markPulled(tool){try{localStorage.setItem(LS_PULLED+tool,String(Date.now()))}catch(_){}}
function gasUrl(){try{return (g.VRTPlatform&&g.VRTPlatform.getGasUrl&&g.VRTPlatform.getGasUrl())||(g.VRT_DEPLOY_CONFIG&&g.VRT_DEPLOY_CONFIG.gasUrl)||localStorage.getItem('vrt_portal_gas_url')||''}catch(_){return ''}}
/* 單一模組：智慧拉取到它自己的資料庫（只下載；本機比雲端多的不動、不上傳） */
/* 雲端名稱跟本機不同的模組（本機還沒資料時也要拉對名字） */
const CLOUD_NAME={fabric:'fabricstock'};
async function pullTool(tool,opt){opt=opt||{};const cfg=TOOLS[tool],url=gasUrl();if(!cfg||!g.VRTSmartSync||!url)return {ok:false,skipped:true};
  const localPayload=cfg.read?await cfg.read():null,cloudTool=(localPayload&&localPayload.tool)||CLOUD_NAME[tool]||tool,localRecs=portalPrimary(localPayload,tool);
  const res=await g.VRTSmartSync.pull({url,tool:cloudTool,localRecords:localRecs,onStatus:opt.onStatus||(()=>{}),apply:async(recs,meta)=>{const data=portalRebuild(tool,recs,meta,localPayload);await cfg.write(data)}});
  if(res&&res.ok)markPulled(tool);return res}
/* 多個模組：這台沒有或太久沒拉才拉；回傳有沒有下載到新東西，頁面可以據此重畫 */
const inflight={};
async function ensure(tools,opt){opt=opt||{};const maxAge=(opt.maxAgeMin==null?30:opt.maxAgeMin)*60e3;let changed=false;const out={};
  for(const t of [].concat(tools||[])){if(!TOOLS[t])continue;
    let empty=false;try{const p=await TOOLS[t].read();empty=!p||!portalPrimary(p,t).length}catch(_){empty=true}
    if(!opt.force&&!empty&&Date.now()-lastPulled(t)<maxAge){out[t]='fresh';continue}
    try{const r=await(inflight[t]||(inflight[t]=pullTool(t,opt).finally(()=>{delete inflight[t]})));out[t]=r&&r.ok?(r.downloaded||0):'fail';if(r&&r.ok&&((r.downloaded||0)>0||empty)){changed=true;if(typeof opt.onTool==='function')try{opt.onTool(t,r)}catch(_){}}}catch(e){out[t]='fail';console.warn('[VRTToolStore] '+t+' 拉取失敗',e)}}
  return {changed,result:out}}
async function read(tool){const cfg=TOOLS[tool];if(!cfg)return [];try{return portalPrimary(await cfg.read(),tool)}catch(_){return []}}
/* 共用去重規則（2026-12-26）：
   車縫：同一天先認日報明細（norm）；明細沒有的線才用週報（weekly）；整天都沒有明細/週報才用目標報表（target），再沒有才用 Daily Output（dpo）。
   跟車縫頁 buildLineMap、首頁 VRTVisualCore.sewing 同方向，避免日報＋週報＋目標同一天重複加。
   裁剪：只算每日明細，不算週報彙總、月彙總列（同裁剪頁 isDailyRec）。 */
const sewSrc=r=>r.tSrc==='target'?'target':r.tSrc==='dpo'?'dpo':r.tSrc==='weekly'?'weekly':'norm';
const dayOf=r=>String((r&&r.date)||'').slice(0,10);
const lineOf=r=>String(r.lineNo||r.line||'').replace(/^(line|sewing|apron)\s*/i,'').trim().toUpperCase();
function sewPick(rows){const byDay=new Map();for(const r of rows||[]){if(!r||r.deleted||r.deleted_at)continue;const d=dayOf(r);if(!/^\d{4}-\d{2}-\d{2}$/.test(d))continue;if(!byDay.has(d))byDay.set(d,{norm:[],weekly:[],target:[],dpo:[]});byDay.get(d)[sewSrc(r)].push(r)}
  const out=[];for(const v of byDay.values()){if(v.norm.length||v.weekly.length){const have=new Set(v.norm.map(lineOf));out.push(...v.norm,...v.weekly.filter(r=>!have.has(lineOf(r))))}else out.push(...(v.target.length?v.target:v.dpo))}return out}
const cutDaily=r=>!!r&&r.src!=='ref'&&r.src!=='summary'&&r.lineNo!=='Weekly Report'&&r.lineNo!=='Monthly Summary'&&r.lineNo!=='Summary'&&Number(r.pieces)>0;
g.VRTToolStore={version:'1.0',sewPick,cutDaily,TOOLS,IDB_SCHEMAS,openHealedDB,idbGetAll,idbReplaceAll,idbKvGet,idbKvPut,primary:portalPrimary,meta:portalMeta,rebuild:portalRebuild,pull:pullTool,ensure,read,lastPulled};
if(g.VRT_TOOLSTORE_GLOBALS)Object.assign(g,{TOOLS,IDB_SCHEMAS,openHealedDB,_buildStores,idbGetAll,idbReplaceAll,idbKvGet,idbKvPut,portalPrimary,portalMeta,portalRebuild});
})(window);
