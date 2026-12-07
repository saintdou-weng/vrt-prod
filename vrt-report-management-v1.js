/* VRT management report, Paul standard 2026/12/07. Read-only report projection. */
(function(g){
'use strict';
const VERSION='2026.12.07';
const PALETTE=['EAF1FB','FFF4D7','E5F4EB','FBE9E9'];
const number=v=>Number.isFinite(Number(v))?Number(v):null;
const safe=v=>v==null?'—':String(v);
function model(a){
 const p=a.plan,e=a.exceptions||{},f=a.fabric||{},c=a.comparison||{};
 const materials=e.material||[],gaps=e.lineGaps||[];
 const actions=[];
 if(materials.length)actions.push({issue:'先處理缺料與放行 / Clear material and release issues',owner:'Malen／採購／相關客戶窗口（建議）',due:'開裁／上線前確認；日期待排',result:'逐PO列可用料、缺口、供應商回覆及原單影響；未確認前不當作可做量。'});
 if(gaps.length)actions.push({issue:'接續組別空檔 / Reload line gaps',owner:'Paul／Malen／A Leak（建議）',due:'下一次排單確認前；日期待排',result:'先核有料可連續做的工作及下一批，再決定哪些組、哪些天需調整；不按總件數全面恢復。'});
 actions.push({issue:'核清舊貨及客戶需求 / Reconcile old goods and demand',owner:'Dillard／生管／倉庫（建議）',due:'對客回覆及採購前',result:'逐款色尺碼確認新舊需求、未做與未出；forecast不得直接當正式PO；舊成品出貨需客戶放行。'});
 actions.push({issue:'補齊報價與成本 / Complete costing evidence',owner:'Dillard／IE／採購／會計（建議）',due:'正式核價前',result:'此四表未提供完整BOM、費率、人員流動與運稅條款；另附當期資料後再估利潤、離職率與現金。'});
 return {version:VERSION,cutoff:a.cutoff,plan:p,materials,gaps,comparison:c,customers:(a.stats.customers||[]).filter(x=>x.balanceQty||x.planQty).slice().sort((x,y)=>y.balanceQty-x.balanceQty),actions,
 verdict:materials.length?'先處理物料與放行，再按實際可做工作調組。':'先核齊套與接續工作，再決定組別安排。',
 verdictEn:'Confirm complete material kits and follow-on work before changing line assignments.',
 totals:{planned:p.total,lines:p.activeLines.length,materialIssues:materials.length,lineGaps:gaps.length,cartons:a.shipping.totalCartons,netFabricGap:f.netGapQty},
 limitations:['本報告依匯入排單與客戶快照分析，不是逐PO已核實的現場完工日結。','布料交期明細的已到量不等於布倉自由餘量；同規格、品質、原單預留及替代核准仍要核清。','排定工時依現有生成器的產品別參考分鐘計算，並非逐款核准SMV；不據此估報價或承諾交期。','缺少人事、薪資、製造費用、完整BOM及正式新單條款時，不產生離職率、毛利或停工節省金額。']};
}
function facts(a){
 const m=model(a);
 return JSON.parse(JSON.stringify({standardVersion:VERSION,reportType:'排單與出貨管理報告',dataCutoff:a.cutoff,sourceFiles:a.sources,sourceSnapshotDate:a.stats.updated,derived:m,analysis:a},(k,v)=>v instanceof Map?Object.fromEntries(v):v));
}
function draftPackage(a,opt){
 const f=facts(a),s=g.VRTReportStyle;
 return {schema:'vrt-management-report-package-v1',standardVersion:VERSION,requiresReview:true,generatedAt:new Date().toISOString(),facts:f,prompt:s&&s.managementPrompt?s.managementPrompt(f,opt):null};
}
function chart(a,kind){
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=1600;c.height=640;const x=c.getContext('2d');if(!x)return null;
 x.fillStyle='#fff';x.fillRect(0,0,1600,640);
 let rows,title,unit='h';
 if(kind==='customers'){rows=a.plan.customerRows.map(z=>({name:z.customer,value:z.minutes/60})).sort((u,v)=>v.value-u.value).slice(0,7);title='主要客戶排定工作量 / Planned workload by customer';}
 else{rows=a.plan.weeks.map(z=>({name:z.name,value:z.minutes/60}));title='各週排定工作量 / Planned workload by week';}
 x.fillStyle='#203864';x.font='bold 30px "Microsoft JhengHei","Noto Sans CJK TC",sans-serif';x.fillText(title,55,48);
 const max=Math.max(1,...rows.map(z=>z.value))*1.18,L=330,W=1120,step=450/Math.max(rows.length,1);
 rows.forEach((z,i)=>{let y=100+i*step;x.font='22px "Microsoft JhengHei","Noto Sans CJK TC",sans-serif';x.fillStyle='#334155';x.textAlign='right';x.fillText(z.name.slice(0,24),L-18,y+25);x.fillStyle=['#2468B4','#8064A2','#2A9D8F'][i%3];x.fillRect(L,y,W*z.value/max,Math.min(38,step*.65));x.textAlign='left';x.fillStyle='#203864';x.fillText(Math.round(z.value).toLocaleString('en-US')+' '+unit,L+W*z.value/max+12,y+25)});
 x.font='20px "Microsoft JhengHei","Noto Sans CJK TC",sans-serif';x.fillStyle='#64748b';x.fillText('排單參考工時，非逐款核准SMV；不能直接當齊料可開工量。',55,600);
 const b=atob(c.toDataURL('image/png').split(',')[1]);return Uint8Array.from(b,z=>z.charCodeAt(0));
}
function build(a,h){
 const m=model(a),p=a.plan,C=h.COLORS,D=h.DX;
 const {Document,Table,TableRow,TableCell,WidthType,ShadingType,AlignmentType}=D;
 const {para,bilingual,heading,makeTable,noteBox,imagePara,pageBreak,int,one,pct,shortDate,dateKey,displayCustomer,footer,header}=h;
 const children=[],add=(...x)=>children.push(...x),en={cnSize:20,enSize:17};
 const t=(hs,rs,ws,opt={})=>makeTable(hs,rs,ws,{size:18,headerSize:17,line:240,...opt});
 const cards=[ [int(p.total),'本月排單件數','Planned pieces'],[String(p.activeLines.length),'排單組別','Scheduled lines'],[String(m.materials.length),'物料／放行問題','Material / release issues'],[String(m.gaps.length),'有排程空檔組別','Lines with gaps'] ];
 const tiles=new Table({width:{size:9700,type:WidthType.DXA},layout:D.TableLayoutType.FIXED,rows:[new TableRow({cantSplit:true,children:cards.map((v,i)=>new TableCell({width:{size:2425,type:WidthType.DXA},shading:{type:ShadingType.CLEAR,fill:i===2?(m.materials.length?'FBE9E9':'EAF1FB'):i===3?(m.gaps.length?'FFF4D7':'EAF1FB'):'EAF1FB'},margins:{top:130,bottom:130,left:90,right:90},children:[para(v[0],{size:30,bold:true,color:C.navy,align:AlignmentType.CENTER}),para(v[1],{size:19,bold:true,align:AlignmentType.CENTER}),para(v[2],{size:16,color:C.muted,align:AlignmentType.CENTER})]}))})]});
 add(para('VANTAGE RIVER TEXTILES CO., LTD.',{size:20,bold:true,color:C.muted}),heading('生產排單與出貨管理報告','Production Plan & Shipping Review'),para('致：台北及相關同仁　資料截至 '+dateKey(a.cutoff)+'　規範 '+VERSION,{size:18,color:C.muted}),bilingual(m.verdict,m.verdictEn,{...en,bold:true}),tiles,para(''),bilingual(`本月排單${int(p.total)}件，涉及${p.activeLines.length}組；目前檢出${m.materials.length}項物料／放行問題及${m.gaps.length}組排程空檔。先把可交付工作接到原組別空檔，沒有逐PO齊料及下一批接續證據前，不因帳面需求就全面恢復或補人。`,`The plan covers ${int(p.total)} pieces on ${p.activeLines.length} lines, with ${m.materials.length} material/release issues and ${m.gaps.length} lines showing gaps. Reload existing capacity first; confirm material kits and follow-on work before wider staffing changes.`,en));
 if(m.comparison.comparable){const c=m.comparison.summary;add(heading('與上次相比','Changes since previous plan'),t(['指標 Metric','本次變動 Change'],[['排單件數 Planned pcs',safe(c.piecesDelta)],['計畫人數 Planned people',safe(c.manpowerDelta)],['排定參考工時 Planned reference h',safe(c.hoursDelta)],['出口箱數 Shipment cartons',safe(c.exportCartonsDelta)]],[5600,4100]));}
 else add(noteBox('比較基準待補 / Baseline pending','目前沒有同月份可比較基準，不推定本期增加或減少；保存本期後，供下次比較。','No comparable same-month baseline is available. Save this snapshot for the next comparison.','amber'));
 add(noteBox('如何看這份報告 / Reading this review','以下為排單與資料快照判斷；正式單、可用料及現場完工狀態仍須逐PO核對。未提供的費用、離職及報價資料不自行補算。','This review uses schedule and source snapshots. Verify formal orders, available stock and completion by PO; missing costing and staffing inputs are not estimated silently.','blue'));
 add(pageBreak(),heading('一、客戶與舊貨狀態','1. Customers and open goods'));
 const cr=m.customers.map(x=>[displayCustomer(x.customer),int(x.planQty),int(x.balanceQty),int(x.finishedGoods),int(x.actualNotSewn),int(x.noFabric)]);
 add(t(['客戶 Customer','本月排單 Plan','未出 Open','成品 FG','未車 Unsewn','無布 No fabric'],cr.length?cr:[['待補資料','—','—','—','—','—']],[2100,1500,1500,1500,1500,1600],{leftCols:[0]}),bilingual('未出貨不等於未做；成品、未車、無布可能是不同或重疊口徑，不把各欄再相加。舊成品能否抵新需求，按款色尺碼及客戶放行核清。','Open shipments are not all unmade. Do not sum overlapping stock/status columns. Match old goods to new demand by style, colour and size, with customer approval.',en));
 const cc=chart(a,'customers');if(cc)add(imagePara(cc,640,256));
 add(bilingual('先看工作量落在哪些客戶，再看該客戶是否有可立即上線的料；工時多不代表已能開工。','Workload concentration identifies which customers to follow up; it does not prove material readiness.',en));
 add(pageBreak(),heading('二、各組安排與接續','2. Line assignments and continuity'));
 add(t(['組別 Line','人數 People','排單 Pcs','參考工時 h','排定期間 Horizon'],p.lineRows.map(x=>['L'+x.line,int(x.manpower),int(x.qty),one(x.minutes/60),shortDate(x.start)+'–'+shortDate(x.end)]),[1000,1300,1800,1900,3700]));
 const wc=chart(a,'weeks');if(wc)add(imagePara(wc,640,256));
 add(bilingual('我的安排：先保原單，再以正式單及齊套工作銜接空檔。裁剪、車縫、後整、QC及包裝要一起排；同一組不能在不同方案重複計入。','Protect current orders, then fill gaps with confirmed and fully kitted work. Schedule cutting, sewing, finishing, QC and packing together; do not allocate a line twice.',en),bilingual('後續若仍無接續單，分組、分天檢討安排；本表沒有連續齊料天數，不能直接判定應取消停工。','Review line-specific arrangements if follow-on work remains absent. This table does not establish continuous material cover or justify cancelling a shutdown.',en));
 add(pageBreak(),heading('三、物料缺口與出貨','3. Material gaps and shipping'));
 const mr=m.materials.slice(0,8).map(x=>[displayCustomer(x.customer),safe(x.po),x.cn,x.severity==='red'?'風險 Risk':'待核 Pending']);
 add(t(['客戶 Customer','PO','卡點 Constraint','狀態 Status'],mr.length?mr:[['—','—','原表未檢出明確卡點；仍需核料','待核 Pending']],[1800,1700,4500,1700],{leftCols:[0,1,2,3],rowFills:mr.map(x=>x[3].startsWith('風險')?C.redBg:C.amberBg)}));
 if(m.materials.length>8)add(para(`正文列前8項，共${m.materials.length}項；完整項目在專業報告資料包。`,{size:17,color:C.muted}));
 add(bilingual('採購順序：先核同規格合格自由餘量，再詢現貨及分批新購。已到布量不等於可挪用庫存；沒有原單預留及替代核准，先不放行。','Check approved free stock first, then available stock offers and phased purchasing. Arrivals do not establish free inventory; reservations and substitutions require confirmation.',en),heading('本月船期','Planned shipments'));
 const sr=a.shipping.shipments.slice(0,8).map(x=>[shortDate(x.date),displayCustomer(x.customer),int(x.cartons),safe(x.conditionCn||x.remark||'待核放行')]);
 add(t(['日期 Date','客戶 Customer','箱數 Cartons','條件 Condition'],sr.length?sr:[['—','—','—','尚無船期資料']],[1200,2200,1300,5000],{leftCols:[0,1,3]}),bilingual(`本月原表預計出貨${a.shipping.shipments.length}筆、${int(a.shipping.totalCartons)}箱。正文只列前8筆；完整船期在資料包。箱數不換算件數，排船不等於已出貨。`,`The source schedules ${a.shipping.shipments.length} shipments and ${int(a.shipping.totalCartons)} cartons. Up to eight are shown; the package contains the full list. Scheduled shipments are not actual dispatches.`,en));
 add(pageBreak(),heading('四、這次要落實的事','4. Actions and follow-up'));
 add(t(['事項 Action','建議負責 Owner','期限／結果 Timing / result'],m.actions.map(x=>[x.issue,x.owner,x.due+'；'+x.result]),[2300,2100,5300],{leftCols:[0,1,2]}),bilingual('以上為建議交辦，需確認人員及實際日期。下期逐項帶回已完成、延遲原因及未結影響；有更好的調組、採料或拆櫃方式，請一起列出成本、時間和原單影響。','Confirm assignments and actual dates. Carry unresolved actions into the next report with status, causes and impact. Alternative plans should state cost, timing and effects on existing orders.',en),heading('來源與試算界線','Sources and scope'),t(['來源 Source','本次檔案／資料 File / basis'],Object.entries(a.sources||{}).map(([k,v])=>[k,safe(v)]),[2300,7400],{leftCols:[0,1]}));
 add(para('客戶統計快照日：'+(a.stats.updated?dateKey(a.stats.updated):'原表未提供')+'；報告截止日與各來源日期可能不同，依各來源日期判讀。',{size:18,color:C.muted}));m.limitations.forEach(x=>add(para(x,{size:18,color:C.muted})));
 return new Document({creator:'Vantage River Textiles Co., Ltd.',title:'VRT Production Management Review',styles:{default:{document:{run:{font:'Noto Sans CJK TC',size:20,color:C.ink},paragraph:{spacing:{after:95,line:260}}}}},sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:850,right:1000,bottom:850,left:1000},pageNumbers:{start:1}}},headers:{default:header(a)},footers:{default:footer()},children}]});
}
g.VRTManagementReport={version:VERSION,model,facts,draftPackage,build,chart};
})(typeof globalThis!=='undefined'?globalThis:this);
