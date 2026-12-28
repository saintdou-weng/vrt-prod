/* VRT 3.9: pure data rules shared by the existing PROD pages and regression tests. */
(function(root){
  'use strict';
  const copy=x=>JSON.parse(JSON.stringify(x));
  const norm=x=>String(x==null?'':x).replace(/[\u200b\uFEFF]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
  const number=x=>x===null||x===undefined||String(x).trim()===''?null:(Number.isFinite(Number(String(x).replace(/,/g,'')))?Number(String(x).replace(/,/g,'')):null);
  const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((o,k)=>(o[k]=v[k],o),{}):v);
  function hash(x){const s=typeof x==='string'?x:stable(x);let a=2166136261,b=3339675911;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),2246822519)}return(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0')}
  function ymd(v){if(v instanceof Date&&!isNaN(v))return [v.getFullYear(),String(v.getMonth()+1).padStart(2,'0'),String(v.getDate()).padStart(2,'0')].join('-');if(typeof v==='number'&&root.XLSX){const d=root.XLSX.SSF.parse_date_code(v);return d?[d.y,String(d.m).padStart(2,'0'),String(d.d).padStart(2,'0')].join('-'):''}const s=String(v||'').replace(/^date\s*:\s*/i,'');const m=s.match(/(20\d\d)[-/](\d{1,2})[-/](\d{1,2})/);if(m)return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');const d=new Date(s);return /[A-Za-z]{3}/.test(s)&&!isNaN(d)?ymd(d):''}
  const full=m=>!norm(m)||/^(FULL STYLE( SMV)?|WHOLE GARMENT|整款|全款)$/.test(norm(m));
  const family=r=>[norm(r.customer),norm(r.style),full(r.module)?'FULL':norm(r.module)].join('|');
  const fields=['customer','style','module','category','testDate','testedBy','previousSmv','currentSmv','approval','approvalDate','effectiveDate','notes','sourceType','progress','adjustedSmv','adjustmentRate'];
  function revision(r,ops){let o={};fields.forEach(k=>o[k]=['customer','style','module'].includes(k)?(k==='module'&&full(r[k])?'FULL':norm(r[k])):r[k]??'');if(ops)o.operations=ops.map(p=>({no:p.no,component:p.component||'',description:p.description||'',descriptionZh:p.descriptionZh||'',machine:p.machine||'',smv:number(p.smv),reference:p.reference||''}));return hash(o)}
  function initIE(s){['updates','styles','operations','importLog','sourceDocuments','tombstones','balancing'].forEach(k=>{if(!Array.isArray(s[k]))s[k]=[]});s.schemaVersion=Math.max(s.schemaVersion||2,3);return s}
  function sources(old,r){old.sourceFiles=[...new Set([...(old.sourceFiles||[]),...(r.sourceFiles||[])])];return old}
  function insertIE(s,c){
    initIE(s);const result={added:0,unchanged:0,versions:0,operations:0};
    const r=copy(c.record||c.style),ops=copy(c.operations||[]);if(!norm(r.style)||norm(r.style)==='TO-CONFIRM')throw new Error('款式不可空白 / Style is required');
    for(const k of ['previousSmv','currentSmv']){r[k]=number(r[k]);if(r[k]!=null&&r[k]<0)throw new Error('SMV 不可為負數')}
    if(c.kind==='style'){
      const u=s.updates.find(x=>family(x)===family(r)&&x.testDate===r.testDate&&x.approval===r.approval&&number(x.currentSmv)!=null&&Math.abs(x.currentSmv-r.currentSmv)<.001);if(u){if(r.previousSmv==null)r.previousSmv=u.previousSmv;if(!r.category||r.category==='other')r.category=u.category;}
      r.operationCount=ops.length;r.missingSmvCount=ops.filter(o=>number(o.smv)==null).length;
      r.operationTotal=ops.reduce((n,o)=>n+(number(o.smv)||0),0);
      r.totalMismatch=r.currentSmv!=null&&Math.abs(r.operationTotal-r.currentSmv)>0.001;
      r.dataStatus=r.missingSmvCount||r.totalMismatch?'needs_confirmation':'ready';
    }
    const list=c.kind==='style'?s.styles:s.updates,fp=revision(r,c.kind==='style'?ops:undefined);
    // Re-sent OBDs with identical measurement and operation sequence are not new versions.
    // Only an explicitly parsed approval may upgrade a pending record; no date or value is inferred.
    if(c.kind==='style'&&ops.length&&r.testDate&&number(r.currentSmv)!=null){
      const operationKey=xs=>stable(xs.map(p=>({no:p.no,component:p.component||'',description:p.description||'',descriptionZh:p.descriptionZh||'',machine:p.machine||'',smv:number(p.smv),reference:p.reference||''})));
      const matching=list.filter(x=>!x.deleted&&!x.approvalDuplicateOf&&family(x)===family(r)&&x.testDate===r.testDate&&String(x.sourceType||'')===String(r.sourceType||'')&&smvEq(x.currentSmv,r.currentSmv)&&((number(x.previousSmv)==null&&number(r.previousSmv)==null)||smvEq(x.previousSmv,r.previousSmv))&&operationKey(s.operations.filter(o=>o.detailId===x.id).sort((a,b)=>(a.sequence||0)-(b.sequence||0)))===operationKey(ops));
      if(matching.length===1){
        const old=matching[0],linked=s.updates.filter(x=>!x.deleted&&!x.approvalDuplicateOf&&x.detailId===old.id);
        if(old.approval===r.approval||(old.approval==='approved'&&r.approval==='pending')||(old.approval==='pending'&&r.approval==='approved'&&r.approvalDate&&linked.length===1)){
          if(old.approval==='pending'&&r.approval==='approved'){
            for(const x of [old,...linked]){const prior=copy(x);delete prior.history;x.history=[...(x.history||[]),prior].slice(-10);x.approval='approved';x.approvalDate=r.approvalDate;if(r.effectiveDate)x.effectiveDate=r.effectiveDate;x.approvedFrom=c.file||'';}
          }
          for(const x of [old,...linked]){sources(x,r);x.updatedAt=new Date().toISOString();}
          result.unchanged++;return result;
        }
      }
    }
    const same=list.find(x=>x.fingerprint===fp||revision(x,c.kind==='style'?s.operations.filter(o=>o.detailId===x.id):undefined)===fp);
    if(same){sources(same,r);result.unchanged++;return result}
    const id=(c.kind==='style'?'OBD-':'IE-')+fp;
    if(s.tombstones.some(x=>x.id===id)){result.unchanged++;return result}
    const prior=list.filter(x=>family(x)===family(r)).sort((a,b)=>String(b.testDate||'').localeCompare(a.testDate||'')||String(b.createdAt||'').localeCompare(a.createdAt||''))[0];
    delete r.publishedToSmvAt;delete r.publishedToSmvVersion;
    Object.assign(r,{id,fingerprint:fp,createdAt:new Date().toISOString(),supersedes:prior?.id||'',revision:(prior?.revision||0)+1});
    list.push(r);result.added++;if(prior)result.versions++;
    if(c.kind==='style'){
      ops.forEach((o,i)=>s.operations.push({...o,id:id+':'+i,sequence:i+1,detailId:id,style:r.style,module:r.module,sourceFile:c.file||r.sourceFiles?.[0]||''}));result.operations=ops.length;
      const linked=s.updates.find(x=>family(x)===family(r)&&x.testDate===r.testDate&&x.approval===r.approval&&number(x.currentSmv)!=null&&Math.abs(x.currentSmv-r.currentSmv)<0.001&&(!x.detailId||x.detailId===id||x.detailId===r.originalId));
      if(linked){linked.detailId=id;sources(linked,r)}
      else{const u={...copy(r),id:'IE-'+hash(id),detailId:id,styleType:c.styleType||r.styleType||'current_old',progress:c.progress||'test_complete'};delete u.fingerprint;u.fingerprint=revision(u);s.updates.push(u)}
    }else{
      const linked=s.styles.find(x=>family(x)===family(r)&&x.testDate===r.testDate&&x.approval===r.approval&&number(x.currentSmv)!=null&&Math.abs(x.currentSmv-r.currentSmv)<0.001);
      if(linked){r.detailId=linked.id;sources(r,linked)}
    }
    s.importLog.push({id:'LOG-'+id,timestamp:r.createdAt,file:c.file||'',detectedType:c.detectedType||c.kind,result:r.style+' · '+(prior?'新增版本，保留舊版':'新增')+(ops.length?' · '+ops.length+' operations':'')});
    return result;
  }
  function currentIE(s){const m=new Map();(s.updates||[]).forEach(r=>{if(r.deleted||r.approvalDuplicateOf)return;const k=family(r),a=m.get(k);if(!a||String(r.testDate||'')>String(a.testDate||'')||(r.testDate===a.testDate&&String(r.createdAt||'')>=String(a.createdAt||'')))m.set(k,r)});return [...m.values()]}
  function eligibleIE(s,day){initIE(s);const m=new Map();s.updates.forEach(r=>{const st=s.styles.find(x=>x.id===r.detailId),date=r.effectiveDate||r.approvalDate||'';if(r.approval!=='approved'||!date||date>day||number(r.currentSmv)==null||r.currentSmv<=0||!full(r.module)||st&&(st.sourceType==='partial_obd'||st.missingSmvCount>0||st.totalMismatch||st.dataStatus==='needs_confirmation'))return;const k=family(r),old=m.get(k);if(!old||date>(old.effectiveDate||old.approvalDate)||date===(old.effectiveDate||old.approvalDate)&&String(r.createdAt||'')>String(old.createdAt||''))m.set(k,r)});return [...m.values()].filter(r=>!r.publishedToSmvAt)}
  function mergeIE(a,b){a=initIE(copy(a||{}));b=initIE(copy(b||{}));const out={...a};for(const k of ['updates','styles','operations','importLog','sourceDocuments','tombstones','balancing']){const m=new Map();[...a[k],...b[k]].forEach(r=>{const id=r.id||hash(r),old=m.get(id);if(!old)m.set(id,copy(r));else if(stable(old)!==stable(r)){if(k==='balancing'){m.set(id,String(r.updatedAt||'')>=String(old.updatedAt||'')?copy(r):old);return}m.set(id,{...old,...r,sourceFiles:[...new Set([...(old.sourceFiles||[]),...(r.sourceFiles||[])])]})}});out[k]=[...m.values()]}
    const dead=new Set(out.tombstones.map(t=>t.id));out.updates=out.updates.filter(r=>!dead.has(r.id));out.styles=out.styles.filter(r=>!dead.has(r.id));out.operations=out.operations.filter(r=>!dead.has(r.id)&&!dead.has(r.detailId));out.settings={...a.settings,...b.settings};out.integration={...a.integration,...b.integration};out.schemaVersion=3;out.generatedAt=[a.generatedAt||'',b.generatedAt||''].sort().pop();return out}
  function officialRows(snaps,day){const m=new Map();(snaps||[]).forEach(s=>(s.items||[]).forEach((r,i)=>{if(s._vrtEntity||s.approval&&s.approval!=='approved'||r.approval&&r.approval!=='approved'||number(r.curSMV)==null||number(r.curSMV)<=0)return;const date=r.effectiveDate||s.effectiveDate||s.reportDate||'';if(date>day)return;const k=[norm(s.section),norm(r.cust),norm(r.style)].join('|'),old=m.get(k),rank=date+'|'+(/^(IE_SMV_APPROVED|MANUAL_APPROVED)$/.test(s.source||'')?'2':'1')+'|'+(s.importedAt||'');if(!old||rank>old.rank)m.set(k,{...r,section:s.section,date,rank,snapshotId:s.id,itemIndex:i,source:s.fileName})}));return [...m.values()]}

  function resolveOfficial(index,style,customer,section){let xs=index.filter(r=>norm(r.style)===norm(style)&&(!section||norm(r.section)===norm(section)));if(customer){const exact=xs.filter(r=>norm(r.cust)===norm(customer));if(exact.length===1)return exact[0];if(exact.length>1)return null;const known=xs.filter(r=>norm(r.cust));if(known.length)return null}return xs.length===1?xs[0]:null}
  function officialByStyle(snaps,day){const index=officialRows(snaps,day).filter(r=>norm(r.section)!=='CUTTING'),out={};for(const k of new Set(index.map(r=>norm(r.style)))){const r=resolveOfficial(index,k);if(r)out[k]=r}return out}
  function snapshotFingerprint(s){return hash({section:norm(s.section),date:s.effectiveDate||s.reportDate,items:(s.items||[]).map(r=>({style:norm(r.style),cust:norm(r.cust),type:norm(r.type),origSMV:number(r.origSMV),curSMV:number(r.curSMV),newSMV:number(r.newSMV),pcsBox:number(r.pcsBox),remark:r.remark||'',effectiveDate:r.effectiveDate||s.effectiveDate||s.reportDate})).sort((a,b)=>stable(a).localeCompare(stable(b)))})}

  function rows(wb,name){return root.XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:true,defval:null,blankrows:true})}
  function column(h,terms){const exact=h.findIndex(v=>terms.some(t=>norm(v)===norm(t)));return exact>=0?exact:h.findIndex(v=>terms.some(t=>norm(v).includes(norm(t))))}
  function header(a,terms){return a.findIndex(r=>terms.every(t=>r.some(v=>norm(v).includes(norm(t)))))}
  function parsePartsWorkbook(wb,filename){
    const out={parts:[],txns:[],stockReports:[],needleChanges:[],invoiceSummaries:[],warnings:[],source:filename};
    for(const name of wb.SheetNames){const a=rows(wb,name),top=a.slice(0,4).flat().join(' ');
      if(/Needles Stock Report|Spareparts Stock Report/i.test(top)){
        const needle=/Needles Stock Report/i.test(top),h=header(a,['Stock Left','SIZE']);if(h<0)continue;
        const head=a[h],ix={no:0,name:column(head,[needle?'Needle Type':'Sparepart Type']),size:column(head,['SIZE']),used:column(head,['Monthly Used']),stock:column(head,['Stock Left']),order:column(head,['Monthly Order']),price:column(head,['Unite Price','Unit Price']),total:column(head,['Total Price']),remark:column(head,['Remark'])};
        const p=top.match(/(\d{1,2})\s*-\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})/);if(!p)throw new Error(name+': 缺少報表期間');
        const start=p[4]+'-'+p[3].padStart(2,'0')+'-'+p[1].padStart(2,'0'),end=p[4]+'-'+p[3].padStart(2,'0')+'-'+p[2].padStart(2,'0');
        let lastName='';const items=[];
        for(let i=h+1;i<a.length;i++){const r=a[i];if(number(r[ix.no])==null||!String(r[ix.size]??'').trim()&&!String(r[ix.name]??'').trim())continue;const nm=String(r[ix.name]||lastName).trim();if(!nm)continue;lastName=nm;
          const size=String(r[ix.size]??'').trim(),remark=String(r[ix.remark]||'').trim();
          const item={id:'STOCK-'+hash([needle,nm,size,remark,number(r[0])]),sourceRow:i+1,no:r[0],name:nm,size,machine:remark,used:number(r[ix.used]),stockLeft:number(r[ix.stock]),orderQty:number(r[ix.order]),unitPrice:number(r[ix.price]),totalPrice:number(r[ix.total]),daily:[],raw:copy(r)};
          head.forEach((d,j)=>{const date=ymd(d);if(date&&number(r[j])!=null)item.daily.push({date,qty:number(r[j]),kind:'reported_order_receive'})});
          const stockCols=head.map((v,j)=>norm(v).includes('STOCK LEFT')?j:-1).filter(j=>j>=0),bal=column(head,['Balance','Closing','結存']);item.balance=bal>=0?number(r[bal]):stockCols.length>1?number(r[stockCols[stockCols.length-1]]):null;items.push(item);
        }
        out.stockReports.push({id:(needle?'NEEDLE-':'PARTS-')+start+'_'+end,kind:needle?'needle':'machine',start,end,sourceFile:filename,sourceSheet:name,items,headers:copy(head),fingerprint:hash(items),updatedAt:''});
      }else if(norm(name)==='STOCK SNAPSHOTS'||header(a,['Period Start','Period End','Stock Left'])>=0){
        const h=header(a,['Period Start','Period End']),head=a[h],groups=new Map();for(let i=h+1;i<a.length;i++){const row=a[i],get=t=>row[column(head,[t])],start=ymd(get('Period Start')),end=ymd(get('Period End')),nm=String(get('Name')||'');if(!start||!end||!nm)continue;const kind=String(get('Kind')||(/needle/i.test(filename)?'needle':'machine')),id=(kind==='needle'?'NEEDLE-':'PARTS-')+start+'_'+end;let r=groups.get(id);if(!r){r={id,kind,start,end,sourceFile:filename,sourceSheet:name,items:[]};groups.set(id,r)}const x={id:String(get('Item ID')||'STOCK-'+hash([kind==='needle',nm,String(get('Size')||''),String(get('Machine')||'')])),no:get('No'),name:nm,size:String(get('Size')||''),machine:String(get('Machine')||''),used:number(get('Monthly Used Quantity')),stockLeft:number(get('Stock Left')),orderQty:number(get('Monthly Order Quantity')),unitPrice:number(get('Unit Price')),totalPrice:number(get('Total Price')),balance:number(get('Balance')),daily:[]};head.forEach((d,j)=>{const date=ymd(d);if(date&&number(row[j])!=null)x.daily.push({date,qty:number(row[j]),kind:'reported_order_receive'})});r.items.push(x)}groups.forEach(r=>{r.fingerprint=hash(r.items);out.stockReports.push(r)});
      }else if(header(a,['Invoice No','Subtotal (USD)'])>=0){
        const h=header(a,['Invoice No','Subtotal (USD)']),head=a[h];for(let i=h+1;i<a.length;i++){const get=t=>a[i][column(head,[t])],date=ymd(get('Date')),invoiceNo=String(get('Invoice No')||'').trim(),amount=number(get('Subtotal (USD)'));if(!date||!invoiceNo||amount==null)continue;const r={date,invoiceNo,amount,supplier:String(get('Supplier')||''),statementMonth:String(get('Month')||date.slice(0,7)),notes:String(get('Notes')||''),sourceFile:filename,sourceSheet:name,sourceRow:i+1};r.id='INVS-'+hash([date,invoiceNo,norm(r.supplier)]);out.invoiceSummaries.push(r)}
      }else if(norm(name)==='TRANSACTION DETAIL'||header(a,['Invoice No','Part No','Calculated Amount'])>=0||header(a,['Invoice No','Part No','Unit Price','Amount'])>=0){
        const h=header(a,['Invoice No','Part No','Qty']);if(h<0)continue;const head=a[h],col=ts=>column(head,ts);
        for(let i=h+1;i<a.length;i++){const r=a[i],partNo=String(r[col(['Part No'])]||'').trim();if(!partNo)continue;
          const v=t=>r[col(t)],tx={type:String(head.some(x=>norm(x)==='TYPE')?v(['Type'])||'PURCHASE':'PURCHASE'),partNo,name:String(v(['Standard Name'])||v(['Raw Item Name'])||partNo),spec:String(v(['Spec'])||''),category:String(v(['Category'])||'Other'),brand:String(v(['Brand'])||''),machineType:String(v(['Machine / Use'])||''),qty:number(v(['Qty']))||0,unit:String(v(['Unit'])||''),unitPrice:number(v(['Unit Price']))||0,amount:number(v(['Calculated Amount']))??number(v(['Source Amount']))??number(v(['Amount (USD)'])),invoiceNo:String(v(['Invoice No'])||''),invoiceDate:ymd(v(['Date'])),statementMonth:String(v(['Statement Month'])||''),supplier:String(v(['Supplier'])||''),sourceFile:String(v(['Source File'])||filename),sourceSheet:String(v(['Source Sheet'])||name),sourceRow:number(v(['Source Row']))||i+1,includeInMaster:norm(v(['Include in Master']))!=='NO',remark:String(v(['Notes'])||''),raw:copy(r)};
          tx.date=tx.invoiceDate;if(!tx.statementMonth)tx.statementMonth=String(tx.date||'').slice(0,7);tx.id=String(v(['Record ID'])||'PUR-'+hash([tx.sourceFile,tx.invoiceNo,tx.partNo,i+1]));out.txns.push(tx);
        }
      }else if(header(a,['Needle Type','Qty'])<0&&(norm(name)==='HTML IMPORT'||norm(name)==='INVENTORY'||!wb.SheetNames.some(n=>norm(n)==='HTML IMPORT')&&header(a,['Part No','Qty'])>=0&&header(a,['Invoice No'])<0)){
        const h=a.findIndex(r=>r.some(v=>norm(v)==='PART NO'));if(h<0)continue;const head=a[h],get=(r,t)=>r[column(head,t)];
        for(let i=h+1;i<a.length;i++){const r=a[i],partNo=String(get(r,['Part No'])||'').trim();if(!partNo)continue;out.parts.push({partNo,name:String(get(r,['Part Name','Name'])||partNo),spec:String(get(r,['Spec'])||''),category:String(get(r,['Category'])||'Other'),brand:String(get(r,['Brand'])||''),machineType:String(get(r,['Machine Type'])||''),unit:String(get(r,['Unit'])||'PCS'),qty:number(get(r,['Qty'])),unitPrice:number(get(r,['Unit Price','Price'])),minStock:number(get(r,['Min'])),maxStock:number(get(r,['Max'])),remark:String(get(r,['Remark'])||''),catalogOnly:norm(name)==='HTML IMPORT'});}
      }else if(norm(name)==='NEEDLE CHANGE'||header(a,['Needle Type','Qty'])>=0){
        const h=header(a,['Date','Needle Type','Qty']);if(h<0)continue;const head=a[h],get=(r,t)=>r[column(head,t)];for(let i=h+1;i<a.length;i++){const r=a[i],date=ymd(get(r,['Date'])),needleType=String(get(r,['Needle Type'])||'');if(!date||!needleType)continue;const rec={date,needleType,size:String(get(r,['Size'])||''),qty:number(get(r,['Qty'])),line:String(get(r,['Line'])||''),machine:String(get(r,['Machine'])||''),operator:String(get(r,['Operator'])||''),reason:String(get(r,['Reason'])||''),returned:number(get(r,['Returned'])),remark:String(get(r,['Remark'])||'')};rec.id=String(get(r,['Record ID'])||'NC-'+hash(rec));out.needleChanges.push(rec);}
      }
    }
    if(out.invoiceSummaries.length)out.warnings.push('2024 發票摘要獨立保留供核對；可辨識採購明細只是部分資料，不與摘要重複加總。');
    if(!out.invoiceSummaries.length&&!out.parts.length&&!out.txns.length&&!out.stockReports.length&&!out.needleChanges.length)throw new Error('未辨識有效資料。支援價格基準、零件庫存、機針庫存、Needle Change、Inventory / CSV。');return out;
  }
  function mergeReports(old,incoming){const m=new Map((old||[]).map(x=>[x.id,copy(x)]));let added=0,updated=0,unchanged=0;for(const r of incoming){const prior=m.get(r.id);if(prior?.fingerprint===r.fingerprint){unchanged++;continue}const merged=copy(r);if(prior){const items=new Map(prior.items.map(i=>[i.id,i]));r.items.forEach(i=>items.set(i.id,{...items.get(i.id),...i}));merged.deletedItemIds=prior.deletedItemIds||[];merged.items=[...items.values()].filter(i=>!merged.deletedItemIds.includes(i.id));if(hash(merged.items)===prior.fingerprint){unchanged++;continue}merged.history=[...(prior.history||[]),{fingerprint:prior.fingerprint,updatedAt:prior.updatedAt,items:prior.items,sourceDocumentId:prior.sourceDocumentId}];updated++}else added++;merged.fingerprint=hash(merged.items);merged.updatedAt=new Date().toISOString();m.set(r.id,merged)}return{records:[...m.values()],added,updated,unchanged}}
  function partUnit(v){const u=norm(v).replace(/\.$/,'');for(const [key,terms] of Object.entries({PCS:['PCS','PC','PIECE','PIECES','個','顆','件','支','根'],SET:['SET','SETS','套','組'],PACK:['PACK','PACKS','PK','包'],BOX:['BOX','BOXES','盒'],CARTON:['CARTON','CTN','箱'],BOTTLE:['BOTTLE','BTL','瓶'],CAN:['CAN','CANS','罐'],DOZEN:['DOZEN','DOZ','打'],MACHINE:['台'],METER:['M','METER','METRE','公尺','米'],YARD:['YD','YDS','YARD','YARDS','碼']}))if(terms.includes(u))return key;return u}
  /* v4.17 — IE weekly / monthly SMV update report (「IE更新 IE Update」 sheet): smart reconciliation instead of one new version per row.
     weeklyDecisions(state, records, opts) classifies every parsed row against the CURRENT version of its style family
     (same rule as currentIE: latest testDate, then createdAt; an OBD-derived update counts):
       new      — style family not in the platform → inserted as today (insertIE)
       approve  — platform row is 待簽核 / 退回, the report says 已簽核 and the SMV values are the same → approved IN PLACE (same id, history kept),
                  the linked OBD style (detailId or same family, same SMV) is approved too
       meta     — same approval + same SMV, only dates / notes / category / adjusted SMV differ → filled in place (no new version)
       version  — the SMV changed → new version, old one kept (insertIE)
       same     — nothing to change (file name is recorded as a source)
       older    — the report row is still pending / returned but the platform already holds the approved version with the same SMV
                  (an older report imported after the approved one) → never downgraded
     applyWeeklyDecisions(state, decisions, {file, stamp}) performs them; both are pure (no DOM, no storage). */
  const SMV_EPS=0.0005;
  const smvEq=(a,b)=>number(a)!=null&&number(b)!=null&&Math.abs(number(a)-number(b))<=SMV_EPS;
  const PROGRESS_RANK={not_tested:0,testing:1,smv_missing:1,test_complete:2,effective:3};
  function familyCurrent(s,r){const xs=(s.updates||[]).filter(x=>!x.deleted&&!x.approvalDuplicateOf&&family(x)===family(r));if(!xs.length)return null;return xs.reduce((a,x)=>!a||String(x.testDate||'')>String(a.testDate||'')||(x.testDate===a.testDate&&String(x.createdAt||'')>=String(a.createdAt||''))?x:a,null)}
  function styleKeyOf(v){return norm(v).replace(/\s+/g,'')}
  function sameModule(a,b){return full(a)&&full(b)||(!full(a)&&!full(b)&&norm(a)===norm(b))}
  /* fallback when the customer is spelled differently (WPL vs WHITE PLAINS LINEN): one and only one family with this style + module */
  function styleOnlyCurrent(s,r){const k=styleKeyOf(r.style),fams=new Set();(s.updates||[]).forEach(x=>{if(x.deleted||x.approvalDuplicateOf||styleKeyOf(x.style)!==k||!sameModule(x.module,r.module))return;fams.add(family(x))});if(fams.size!==1)return null;const fam=[...fams][0];const xs=(s.updates||[]).filter(x=>!x.deleted&&!x.approvalDuplicateOf&&family(x)===fam);return xs.reduce((a,x)=>!a||String(x.testDate||'')>String(a.testDate||'')||(x.testDate===a.testDate&&String(x.createdAt||'')>=String(a.createdAt||''))?x:a,null)}
  /* merge the report row's descriptive fields into a copy of the platform row; returns {next, changed} — SMV values and approval are NOT touched here */
  function mergeWeeklyMeta(cur,r){
    const next=copy(cur);let changed=false;const set=(k,v)=>{if(v!==undefined&&v!==null&&v!==''&&next[k]!==v){next[k]=v;changed=true}};
    if(r.approvalDate&&!next.approvalDate)set('approvalDate',r.approvalDate);else if(r.approvalDate&&next.approvalDate!==r.approvalDate&&next.approval===r.approval)set('approvalDate',r.approvalDate);
    if(r.effectiveDate)set('effectiveDate',r.effectiveDate);
    if(r.notes&&!String(next.notes||'').includes(String(r.notes)))set('notes',(next.notes?next.notes+'\n':'')+r.notes);
    if(r.adjustedSmv!=null&&!smvEq(next.adjustedSmv,r.adjustedSmv))set('adjustedSmv',number(r.adjustedSmv));
    if(r.adjustmentRate!=null&&number(next.adjustmentRate)!==number(r.adjustmentRate))set('adjustmentRate',number(r.adjustmentRate));
    if((!next.category||next.category==='other')&&r.category&&r.category!=='other')set('category',r.category);
    if(!next.testedBy&&r.testedBy)set('testedBy',r.testedBy);
    if(!next.testDate&&r.testDate)set('testDate',r.testDate);
    if(r.previousSmv!=null&&number(next.previousSmv)==null)set('previousSmv',number(r.previousSmv));
    if((PROGRESS_RANK[r.progress]||0)>(PROGRESS_RANK[next.progress]||0))set('progress',r.progress);
    ['reportFrequency','reportStart','reportEnd','preparedBy','styleType'].forEach(k=>{if(r[k]&&!next[k])set(k,r[k])});
    return {next,changed};
  }
  function weeklyDecisions(s,records,opts){
    initIE(s);opts=opts||{};const out=[];
    for(const rec of records){
      const r=copy(rec.record||rec);if(!norm(r.style)||norm(r.style)==='TO-CONFIRM'){out.push({rec,r,action:'skip',reason:'款式空白'});continue}
      r.previousSmv=number(r.previousSmv);r.currentSmv=number(r.currentSmv);
      let cur=familyCurrent(s,r),via='family';if(!cur&&opts.styleOnly!==false){cur=styleOnlyCurrent(s,r);if(cur)via='style'}
      if(!cur){out.push({rec,r,action:'new',reason:'平台沒有這款'});continue}
      const same=smvEq(cur.currentSmv,r.currentSmv)&&(number(cur.previousSmv)==null||r.previousSmv==null||smvEq(cur.previousSmv,r.previousSmv));
      if(!same){out.push({rec,r,cur,via,action:'version',reason:'SMV 不同：平台 '+(number(cur.currentSmv)==null?'—':cur.currentSmv)+' → 報告 '+(r.currentSmv==null?'—':r.currentSmv)});continue}
      if(r.approval==='approved'&&cur.approval!=='approved'){out.push({rec,r,cur,via,action:'approve',reason:(cur.approval==='returned'?'退回':'待簽核')+' → 已簽核'+(r.approvalDate?' '+r.approvalDate:'')});continue}
      if(r.approval!=='approved'&&cur.approval==='approved'){out.push({rec,r,cur,via,action:'older',reason:'平台已核可，報告仍為'+(r.approval==='returned'?'退回':'待簽核')+'，不降級'});continue}
      const m=mergeWeeklyMeta(cur,r);
      if(m.changed)out.push({rec,r,cur,via,action:'meta',reason:'補簽核日／生效日／備註等，不另開版本'});else out.push({rec,r,cur,via,action:'same',reason:'已是相同內容'});
    }
    return out;
  }
  function applyWeeklyDecisions(s,decisions,opts){
    initIE(s);opts=opts||{};const defaultFile=opts.file||'',stamp=opts.stamp||new Date().toISOString();
    const tot={added:0,approved:0,meta:0,versions:0,unchanged:0,older:0,skipped:0,styles:0,operations:0};
    const snap=x=>{const h=copy(x);delete h.history;return h};
    for(const proposed of decisions){
      const file=proposed.file||defaultFile;
      if(proposed.skip||proposed.action==='skip'){tot.skipped++;continue}
      const d=weeklyDecisions(s,[proposed.r])[0];if(!d||d.action==='skip'){tot.skipped++;continue}
      if(d.action==='new'||d.action==='version'){const rr=copy(d.r);rr.sourceFiles=[...new Set([...(rr.sourceFiles||[]),file].filter(Boolean))];const res=insertIE(s,{kind:'update',record:rr,file,detectedType:'ie_master'});tot.added+=res.added;tot.versions+=res.versions;tot.unchanged+=res.unchanged;continue}
      const cur=(s.updates||[]).find(x=>x.id===d.cur.id&&!x.approvalDuplicateOf);if(!cur){tot.skipped++;continue}
      if(d.action==='same'||d.action==='older'){sources(cur,{sourceFiles:[file]});if(d.action==='older')tot.older++;else tot.unchanged++;continue}
      const m=mergeWeeklyMeta(cur,d.r),before=snap(cur);Object.assign(cur,m.next);
      if(d.action==='approve'){cur.approval='approved';if(d.r.approvalDate)cur.approvalDate=d.r.approvalDate;if(!cur.effectiveDate&&d.r.effectiveDate)cur.effectiveDate=d.r.effectiveDate;cur.approvedFrom=file;tot.approved++}else tot.meta++;
      cur.history=[...(cur.history||[]),before].slice(-10);cur.updatedAt=stamp;sources(cur,{sourceFiles:[file]});cur.fingerprint=revision(cur);
      if(d.action==='approve'){
        (s.styles||[]).forEach(st=>{if(st.deleted||st.approval==='approved')return;if(!(st.id===cur.detailId||family(st)===family(cur)))return;if(!smvEq(st.currentSmv,cur.currentSmv))return;
          const b=snap(st);st.history=[...(st.history||[]),b].slice(-10);st.approval='approved';st.approvalDate=cur.approvalDate||st.approvalDate||'';st.effectiveDate=cur.effectiveDate||st.effectiveDate||'';st.approvedFrom=file;st.updatedAt=stamp;sources(st,{sourceFiles:[file]});tot.styles++});
      }
      s.importLog.push({id:'WK-'+hash([cur.id,stamp,d.action]),timestamp:stamp,file,detectedType:'ie_master',result:cur.style+' · '+(d.action==='approve'?'改為已簽核（原版本保留於 history）':'補齊欄位，不另開版本')});
    }
    if(decisions.length)s.importLog.push({id:'WKS-'+hash([defaultFile,stamp]),timestamp:stamp,file:defaultFile,detectedType:'ie_master_summary',result:'核可 '+tot.approved+' · 新增 '+tot.added+' · 新版本 '+tot.versions+' · 補欄位 '+tot.meta+' · 不變 '+tot.unchanged+(tot.older?' · 舊檔不降級 '+tot.older:'')+(tot.skipped?' · 略過 '+tot.skipped:'')});
    return tot;
  }
  root.VRTData39={partUnit,copy,norm,number,stable,hash,ymd,family,revision,initIE,insertIE,currentIE,eligibleIE,mergeIE,officialRows,resolveOfficial,officialByStyle,snapshotFingerprint,parsePartsWorkbook,mergeReports,weeklyDecisions,applyWeeklyDecisions,mergeWeeklyMeta,smvEq};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.VRTData39;
})(typeof window!=='undefined'?window:globalThis);
