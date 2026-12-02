/* VRT 機修零件 · 採購紀錄的日／週／月／年呈現 v1.0（2026-12-02）
   Paul：採購零件的月／年還是一筆一筆列，要學車縫／通勤：
   - 年（或全部）＝每月一張卡（金額、筆數、發票數、品項數）＋每月把「不同的品項」合併列出（同一品項加總數量、金額）
   - 月＝那個月的品項合併表＋每天卡片；點月份卡→切到那個月
   - 「📋 列出每一筆」可以展開原本的逐筆表（編輯／刪除都在那裡）
   - 中文介面時：類型、單位翻成中文；簡體品名轉繁體常用字；常見英文零件名翻中文（翻不完的保留原文，不中英夾雜） */
(function(g){
  'use strict';
  const zh=()=>{try{const l=(0,eval)('typeof _lang!=="undefined"?_lang:"zh"');return !/^(en|km)/i.test(String(l||'zh'))}catch(_){return true}};
  const gv=n=>{try{return (0,eval)(n)}catch(_){return undefined}}; /* 頁面用 let 宣告的全域變數（FILTER、PARTS…）不在 window 上 */
  const E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const Lx=(a,b)=>zh()?a:b;
  const TYPE={PURCHASE:'採購',RETURN:'退貨',ADJUST:'調整',ADJUSTMENT:'調整',TRANSFER:'調撥',ISSUE:'領用',OUT:'領用',IN:'入庫',RENT:'租用',RENTAL:'租用',REPAIR:'維修',OPENING:'期初'};
  const UNIT={JOB:'次',JOBS:'次',TIME:'次',TIMES:'次',LOT:'批',PCS:'個',PC:'個',PIECE:'個',PIECES:'個','个':'個',PACK:'包',PK:'包',PKT:'包',SET:'組',SETS:'組',BOTTLE:'瓶',BTL:'瓶',BOX:'盒',ROLL:'卷',ROLLS:'卷',PAIR:'雙',PRS:'雙',M:'米',METER:'米',MTR:'米',KG:'公斤',G:'克',L:'公升',LTR:'公升',TUBE:'支',CAN:'罐',BAG:'袋',SHEET:'張',UNIT:'台',UNITS:'台',MACHINE:'台',DOZEN:'打',DOZ:'打',CARTON:'箱',CTN:'箱','SOURCE UNIT':'原單位','条':'條','台':'台','套':'套'};
  const S2T={'机':'機','车':'車','针':'針','电':'電','压':'壓','脚':'腳','线':'線','钳':'鉗','刀':'刀','皮':'皮','带':'帶','板':'板','结':'結','维':'維','修':'修','转':'轉','印':'印','热':'熱','齿':'齒','轮':'輪','轴':'軸','螺':'螺','丝':'絲','钉':'釘','弹':'彈','簧':'簧','梭':'梭','壳':'殼','芯':'芯','马':'馬','达':'達','剪':'剪','钢':'鋼','铁':'鐵','铜':'銅','铝':'鋁','灯':'燈','开':'開','关':'關','闭':'閉','护':'護','罩':'罩','盖':'蓋','垫':'墊','圆':'圓','层':'層','双':'雙','单':'單','组':'組','节':'節','调':'調','节':'節','质':'質','载':'載','缝':'縫','纫':'紉','绷':'繃','锁':'鎖','边':'邊','钮':'鈕','头':'頭','导':'導','条':'條','连':'連','杆':'桿','动':'動','给':'給','进':'進','送':'送','布':'布','牙':'牙','针':'針','位':'位','个':'個','门':'門','号':'號','码':'碼','长':'長','过':'過','换':'換','气':'氣','阀':'閥','油':'油','泵':'泵','烫':'燙','斗':'斗','蒸':'蒸','汽':'汽','炉':'爐','风':'風','扇':'扇','罗':'羅','块':'塊','万':'萬','用':'用','表':'錶','准':'準','绕':'繞','卷':'捲','拉':'拉','链':'鏈','钩':'鉤','环':'環','偏':'偏','心':'心','凸':'凸','轮':'輪','销':'銷','键':'鍵','盘':'盤','变':'變','压':'壓','器':'器','继':'繼','电器':'電器','测':'測','试':'試','断':'斷','检':'檢','验':'驗','台':'台','标':'標','签':'籤','袋':'袋','剪':'剪','钻':'鑽','磨':'磨','锤':'錘','尺':'尺','笔':'筆','纸':'紙','胶':'膠','粘':'黏','贴':'貼','扣':'扣','绳':'繩','网':'網','滤':'濾','镜':'鏡','显':'顯','示':'示','屏':'屏','线路':'線路','电脑':'電腦','数':'數','据':'據','软':'軟','件':'件','备':'備','储':'儲','仓':'倉','库':'庫','货':'貨','运':'運','费':'費','价':'價','钱':'錢','卖':'賣','买':'買','厂':'廠','产':'產','业':'業','务':'務','设':'設','计':'計','图':'圖','书':'書','样':'樣','后':'後','前':'前','里':'裡','面':'面','发':'發','广':'廣','东':'東','华':'華','国':'國','际':'際','实':'實','现':'現','态':'態','术':'術','艺':'藝'};
  const PH=[[/\bspreader\b/ig,'拉布機'],[/\bmain[\s-]*board\b/ig,'主機板'],[/\bgarment\b/ig,'成衣'],[/\bnumbering\b/ig,'編號'],[/\bstickers?\b/ig,'貼紙'],[/\blabels?\b/ig,'標籤'],[/\bdouble[\s-]*needle\b/ig,'雙針'],[/\bsewing[\s-]*machine\b/ig,'縫紉機'],[/\bscreen\b|\bdisplay\b/ig,'螢幕'],[/\btape\b/ig,'膠帶'],[/\bbrush\b/ig,'刷子'],[/\bsolenoid\b/ig,'電磁閥'],[/\bpulley\b/ig,'皮帶輪'],[/\bthermostat\b/ig,'溫控器'],[/\bheater\b|\bheating\s*element\b/ig,'發熱管'],[/\bhose\b/ig,'水管'],[/\btension\b/ig,'張力器'],[/\blooper\b/ig,'彎針'],[/\bpresser\b/ig,'壓腳'],[/\brental\b|\brent\b/ig,'租'],[/\bunconfirmed\b/ig,'待確認'],[/\bunclassified\b/ig,'未分類'],[/\bheat\s*transfer\b/ig,'熱轉印'],[/\brepair\s*service\b/ig,'維修服務'],[/\belectrical\s*part\b/ig,'電器零件'],[/\bmain\s*board\b/ig,'主機板'],[/\bcontrol\s*box\b/ig,'控制箱'],[/\bbartack\b/ig,'打結車'],[/\bbutton\s*hole\b|\bbuttonhole\b/ig,'鎖眼車'],[/\boverlock\b/ig,'拷克車'],[/\bflatlock\b|\binterlock\b/ig,'繃縫車'],[/\blockstitch\b|\bsingle\s*needle\b/ig,'平車'],[/\bventilator\b|\bfan\b/ig,'風扇'],[/\bconsumables?\b/ig,'耗材'],[/\bchemicals?\b/ig,'化學品'],[/\belectrical\b/ig,'電器'],[/\bcontrol\b/ig,'控制'],[/\bequipment\b/ig,'設備'],[/\btools?\b/ig,'工具'],[/\bcutting\b/ig,'裁剪'],[/\bironing\b/ig,'燙整'],[/\bdrive\b/ig,'傳動'],[/\bother\b/ig,'其他'],[/\bmaterials?\b/ig,'材料'],[/\bparts?\b/ig,'零件'],[/\bmain\b/ig,'主'],[/\brepair\b/ig,'維修'],[/\bservice\b/ig,'服務'],[/\bsewing\b/ig,'縫紉'],[/\bsensor\b/ig,'感應器'],[/\bpower\s*supply\b/ig,'電源'],[/\bspeed\b/ig,'速度'],[/\bservo\b/ig,'伺服'],[/\bsmall\b/ig,'小'],[/\blarge|big\b/ig,'大'],[/\bnew\b/ig,'新'],[/\band\b|&/ig,'及']];
  const EN=[[/\bbobbin\s*case\b/ig,'梭殼'],[/\bbobbin\b/ig,'梭芯'],[/\bpresser\s*foot\b/ig,'壓腳'],[/\bneedle\s*plate\b/ig,'針板'],[/\bfeed\s*dog\b/ig,'送布牙'],[/\brotary\s*hook\b|\bhook\b/ig,'旋梭'],[/\bneedles?\b/ig,'機針'],[/\bscrews?\b/ig,'螺絲'],[/\bbelts?\b/ig,'皮帶'],[/\bsprings?\b/ig,'彈簧'],[/\bmotor\b/ig,'馬達'],[/\bknife|knives|blade\b/ig,'刀片'],[/\bscissors\b/ig,'剪刀'],[/\boil\b/ig,'機油'],[/\bbulb|lamp|light\b/ig,'燈'],[/\bswitch\b/ig,'開關'],[/\bbearing\b/ig,'軸承'],[/\bgear\b/ig,'齒輪'],[/\bshaft\b/ig,'軸'],[/\bthread\b/ig,'線'],[/\bguide\b/ig,'導線器'],[/\bcover\b/ig,'蓋'],[/\bwasher\b/ig,'墊片'],[/\bnut\b/ig,'螺帽'],[/\bbolt\b/ig,'螺栓'],[/\bspare\s*parts?\b/ig,'零件'],[/\bmachine\b/ig,'機台'],[/\biron\b/ig,'熨斗'],[/\bboiler\b/ig,'鍋爐'],[/\bpedal\b/ig,'踏板'],[/\bcable\b/ig,'線材'],[/\bfilter\b/ig,'濾網'],[/\bvalve\b/ig,'閥'],[/\bpump\b/ig,'泵'],[/\bholder\b/ig,'座'],[/\bplate\b/ig,'板'],[/\bset\b/ig,'組'],[/\bboard\b/ig,'電路板']];
  function t2t(s){return String(s||'').replace(/[一-鿿]/g,c=>S2T[c]||c);}
  function nameZh(s){s=String(s||'');if(!zh())return s;if(/[一-鿿]/.test(s))return t2t(s);let x=s;PH.forEach(([re,v])=>{x=x.replace(re,v)});EN.forEach(([re,v])=>{x=x.replace(re,v)});x=x.replace(/\s*\/\s*/g,'／').replace(/([一-鿿])[\s-]+(?=[一-鿿])/g,'$1');const left=x.replace(/[一-鿿\d\s#*×x.\-\/()（）,，:+]/gi,'');return left.length<=2?x.replace(/\s+/g,''):s; /* 翻不完整就保留原文，不中英夾雜 */}
  function typeZh(s){s=String(s||'PURCHASE').toUpperCase();return zh()?(TYPE[s]||s):s;}
  function unitZh(s){s=String(s||'');if(!zh())return s;return UNIT[s.toUpperCase()]||UNIT[s]||t2t(s);}
  g.VRTPartsZh={nameZh,typeZh,unitZh,t2t};
  /* 月／年分析頁（renderMonthly）的類別、文字也翻中文 */
  function zhTree(root){if(!root||!zh())return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;const out=[];while(n=w.nextNode()){const v=n.nodeValue;if(/[A-Za-z]{3,}/.test(v)&&!/^\s*[A-Z]{1,3}\s*$/.test(v)&&!/\$|@|http/.test(v)){const p=n.parentElement;if(p&&/^(SCRIPT|STYLE|INPUT|TEXTAREA|OPTION|BUTTON)$/.test(p.tagName))continue;out.push(n)}}
    out.forEach(n=>{const parts=n.nodeValue.split(/\s+\/\s+/);const z=parts.map(p=>nameZh(p.trim()));if(z.some((v,i)=>v!==parts[i].trim()))n.nodeValue=z.join('／')})}
  g.VRTPartsZh.tree=zhTree;
  (function wm(k){if(typeof g.renderMonthly==='function'&&!g.renderMonthly.__pp){const o=g.renderMonthly;const nw=function(){const r=o.apply(this,arguments);try{zhTree(document.querySelector('#app'))}catch(_){}return r};nw.__pp=1;g.renderMonthly=nw;return}if(k<60)setTimeout(()=>wm(k+1),500)})(0);
  let SHOW_ALL=false;
  function wrap(){
    if(typeof g.renderHistory!=='function'||g.renderHistory.__pp)return false;
    const orig=g.renderHistory;
    const nw=function(){
      orig.apply(this,arguments);
      try{
        /* 逐筆表也翻成中文 */
        const tb=document.querySelector('#app .v39-table tbody');
        if(tb&&zh())tb.querySelectorAll('tr').forEach(tr=>{const td=tr.children;if(td.length<9)return;td[4].textContent=typeZh(td[4].textContent.trim());const q=td[5].textContent.trim().match(/^([\d.,\-]+)\s*(.*)$/);if(q)td[5].textContent=q[1]+' '+unitZh(q[2]);const br=td[3].innerHTML.split('<br>');td[3].innerHTML=br.map(x=>E(nameZh(x.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&')))).join('<br>');});
        const mode=typeof g.partsDateMode==='function'?g.partsDateMode(((gv('FILTER')||{}).date)||'all'):'all';
        if(!(mode==='year'||mode==='all'||mode==='month'))return;
        const xs=g.filteredTxns();const tw=document.querySelector('#app .tw');if(!tw)return;
        const amt=x=>typeof g.purchaseAmount==='function'?(+g.purchaseAmount(x)||0):((+x.qty||0)*(+x.unitPrice||0));
        const mny=v=>'$'+(Math.round(v*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
        const pName=x=>nameZh(x.name||((gv('PARTS')||[]).find(p=>p.partNo===x.partNo)||{}).name||x.partNo||'');
        const keyLen=mode==='month'?10:7,G=new Map();
        xs.forEach(x=>{const k=String(x.date||'').slice(0,keyLen)||'—';const o=G.get(k)||{k,n:0,a:0,inv:new Set(),items:new Map()};o.n++;o.a+=amt(x);if(x.invoiceNo)o.inv.add(x.invoiceNo);const ik=(x.partNo||'')+'|'+(x.unit||'')+'|'+(x.type||'PURCHASE');const it=o.items.get(ik)||{name:pName(x),partNo:x.partNo||'',unit:unitZh(x.unit||''),type:typeZh(x.type),q:0,a:0,n:0,sup:new Set()};it.q+=+x.qty||0;it.a+=amt(x);it.n++;if(x.supplier)it.sup.add(x.supplier);o.items.set(ik,it);G.set(k,o)});
        const L2=[...G.values()].sort((a,b)=>b.k.localeCompare(a.k)),mx=Math.max(1,...L2.map(v=>v.a));
        const box=document.createElement('div');box.id='pp-cards';
        const itemsTable=o=>'<div class="tw" style="max-height:none"><table class="v39-table"><thead><tr><th>'+Lx('品名','Item')+'</th><th>'+Lx('料號','Part no.')+'</th><th>'+Lx('類型','Type')+'</th><th>'+Lx('合計數量','Total qty')+'</th><th>'+Lx('合計金額','Total amount')+'</th><th>'+Lx('筆數','Rows')+'</th><th>'+Lx('供應商','Supplier')+'</th></tr></thead><tbody>'+[...o.items.values()].sort((a,b)=>b.a-a.a).map(it=>'<tr><td>'+E(it.name)+'</td><td>'+E(t2t(it.partNo)===it.name?'':t2t(it.partNo))+'</td><td>'+E(it.type)+'</td><td>'+(Math.round(it.q*100)/100)+' '+E(it.unit)+'</td><td><b>'+mny(it.a)+'</b></td><td>'+it.n+'</td><td>'+E([...it.sup].join('、'))+'</td></tr>').join('')+'</tbody></table></div>';
        let h='<style>#pp-cards .pp-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:8px 0}#pp-cards .pp-c{border:1.5px solid rgba(148,163,184,.4);background:rgba(255,255,255,.06);border-radius:12px;padding:8px 10px;text-align:left;cursor:pointer;font:inherit;color:inherit}#pp-cards .pp-c:hover{border-color:#60a5fa}#pp-cards .pp-c b{display:block;font-size:13px}#pp-cards .pp-c strong{display:block;font-size:19px}#pp-cards .pp-c small{opacity:.75;font-size:11.5px}#pp-cards .pp-c i{display:block;height:5px;border-radius:9px;background:#60a5fa;margin-top:5px}#pp-cards h4{margin:14px 0 6px}</style>';
        h+='<p style="opacity:.8;font-size:12.5px;margin:4px 0">'+(mode==='month'?Lx('這個月：上面每天一張卡，下面把同一品項合併加總。','This month: a card per day; same items merged below.'):Lx('每月一張卡（點月份切到那個月），下面每個月把不同品項合併列出。','A card per month (tap to open); each month lists its distinct items.'))+'</p>';
        h+='<div class="pp-g">'+L2.map(v=>'<button type="button" class="pp-c" data-k="'+E(v.k)+'"><b>'+E(v.k)+'</b><strong>'+mny(v.a)+'</strong><small>'+v.n+Lx(' 筆',' rows')+' · '+v.inv.size+Lx(' 張發票',' inv.')+' · '+v.items.size+Lx(' 品項',' items')+'</small><i style="width:'+Math.max(3,v.a/mx*100)+'%"></i></button>').join('')+'</div>';
        if(mode==='month'){const all={items:new Map()};L2.forEach(v=>v.items.forEach((it,k)=>{const o=all.items.get(k);if(o){o.q+=it.q;o.a+=it.a;o.n+=it.n;it.sup.forEach(s=>o.sup.add(s))}else all.items.set(k,Object.assign({},it,{sup:new Set(it.sup)}))}));h+='<h4>📦 '+Lx('本月品項合計','Items this month')+'（'+all.items.size+'）</h4>'+itemsTable(all);}
        else L2.forEach(v=>{h+='<h4>🗓 '+E(v.k)+' · '+mny(v.a)+' · '+v.items.size+Lx(' 品項',' items')+'</h4>'+itemsTable(v)});
        h+='<p><button type="button" class="btn" id="pp-all">'+(SHOW_ALL?'▲ '+Lx('收起逐筆紀錄','Hide rows'):'📋 '+Lx('列出每一筆（可編輯／刪除）','List every row (edit / delete)')+'（'+xs.length+'）')+'</button></p>';
        box.innerHTML=h;tw.parentNode.insertBefore(box,tw);tw.style.display=SHOW_ALL?'':'none';
        box.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const k=b.dataset.k;try{if(mode==='month'){gv('PART_PERIOD_SELECTED').day=k;g.setPartsPeriod('day')}else{gv('PART_PERIOD_SELECTED').month=k;g.setPartsPeriod('month')}}catch(_){}});
        box.querySelector('#pp-all').onclick=()=>{SHOW_ALL=!SHOW_ALL;g.renderHistory()};
      }catch(e){console.warn('[parts-period]',e)}
    };
    nw.__pp=1;g.renderHistory=nw;return true;
  }
  let n=0;(function tick(){if(wrap()||++n>60)return;setTimeout(tick,500)})();
})(window);
