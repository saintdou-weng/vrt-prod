/* 2026-12-15 I60：車縫儀表板卡片可以往下點：卡片 → 月份 → 當月每筆紀錄 → 單筆明細＋同線近期歷史。
   只讀頁面已有的 DB，不改任何資料。線別卡（最差／最佳線別）只看那條線；日期卡直接看那一天。 */
(function(){try{
  if(window.__vrtSewDrill)return;window.__vrtSewDrill=1;
  var d=document;
  function lang(){var l=(localStorage.getItem('vrt_ui_lang')||localStorage.getItem('sew_lang')||'zh');return l==='en'||l==='km'?l:'zh'}
  function T(zh,en,km){var l=lang();return l==='en'?en:l==='km'?km:zh}
  var PAGE=(location.pathname.split('/').pop()||'').toLowerCase();
  /* 每頁：哪些卡片、資料從哪裡來。車縫＝儀表板卡片＋DB；裁剪＝頁首數字卡＋CUT */
  var CFG=/^cutting_v3/.test(PAGE)?{sel:'.hstat',data:function(){try{return CUT}catch(e){return []}},val:function(c){var v=c.querySelector('.hstat-v');return v?v.textContent:''},lab:function(c){var l=c.querySelector('.hstat-l');return l?l.textContent:''},only:/裁剪|款號|cut|style|កាត់|ម៉ូដ/i}
          :{sel:'#dashKpiGrid>div',data:function(){try{return DB}catch(e){return window.DB}},val:function(c){return c.children[1]?c.children[1].textContent:''},lab:function(c){return c.children[2]?c.children[2].textContent:''}};
  function db(){var a=CFG.data();return Array.isArray(a)?a:[]}
  function ln(r){try{return normLineNo(r.lineNo||'')}catch(e){return String(r.lineNo||'')}}
  function dt(r){try{return normalizeDate(r.date)||''}catch(e){return String(r.date||'').slice(0,10)}}
  function eff(rs){try{if(typeof calcFactoryEff==='function')return Math.round(calcFactoryEff(rs).eff*10)/10}catch(e){}var w=0,s=0;rs.forEach(function(r){var k=Number(r.workers)||1,e=Number(r.efficiency)||0;if(e>0){w+=k;s+=e*k}});return w?Math.round(s/w*10)/10:0}
  function pcs(rs){return rs.reduce(function(s,r){return s+(Number(r.pieces)||0)},0)}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function n(x){return Number(x||0).toLocaleString()}
  function effC(e){return e>=45?'#059669':e>=30?'#d97706':'#dc2626'}

  var box,body,crumb,stack=[];
  function ui(){
    if(box)return;
    var st=d.createElement('style');st.textContent=
      '#vsdBox{position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.45);display:none;align-items:center;justify-content:center;padding:12px}'+
      '#vsdBox.on{display:flex}#vsdBox .p{background:#f8fafc;color:#1e2640;border-radius:12px;width:min(920px,100%);max-height:88vh;display:flex;flex-direction:column;box-shadow:0 10px 40px #0005;overflow:hidden}'+
      '#vsdBox .h{background:#1e3a5f;color:#fff;padding:10px 14px;display:flex;gap:8px;align-items:center}#vsdBox .h b{flex:1;font-size:15px}'+
      '#vsdBox .h button{background:#ffffff22;color:#fff;border:1px solid #ffffff55;border-radius:8px;padding:4px 10px;font:inherit;cursor:pointer}'+
      '#vsdBox .c{padding:6px 14px;font-size:12px;color:#475569;border-bottom:1px solid #e2e8f0}#vsdBox .b{overflow:auto;padding:10px 14px}'+
      '#vsdBox table{border-collapse:collapse;width:100%;font-size:13px}#vsdBox th{position:sticky;top:0;background:#e2e8f0;text-align:left;padding:6px;white-space:nowrap}'+
      '#vsdBox td{padding:6px;border-bottom:1px solid #e2e8f0;white-space:nowrap}#vsdBox tr.k{cursor:pointer}#vsdBox tr.k:hover td{background:#e0ecff}'+
      '#vsdBox .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px;margin-bottom:10px}#vsdBox .g div{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:6px 8px}#vsdBox .g small{display:block;color:#64748b}'+
      '#vsdBox h4{margin:10px 0 6px;font-size:13px}'+CFG.sel+'{cursor:pointer}';
    d.head.appendChild(st);
    box=d.createElement('div');box.id='vsdBox';box.setAttribute('data-no-i18n','');box.setAttribute('role','dialog');box.setAttribute('data-keynote','off');box.setAttribute('data-pkn-no','1');
    box.innerHTML='<div class="p"><div class="h"><button data-a="back">‹ '+T('上一層','Back','ថយក្រោយ')+'</button><b></b><button data-a="x">✕</button></div><div class="c"></div><div class="b"></div></div>';
    d.body.appendChild(box);body=box.querySelector('.b');crumb=box.querySelector('.c');
    box.addEventListener('click',function(e){
      if(e.target===box){close();return}
      var a=e.target.closest('[data-a]');if(a){if(a.dataset.a==='x')close();else back();return}
      var tr=e.target.closest('tr.k');if(tr&&tr._go)tr._go();
      e.stopPropagation();
    });
    d.addEventListener('keydown',function(e){if(e.key==='Escape'&&box.classList.contains('on'))close()});
  }
  function close(){box.classList.remove('on');stack=[]}
  function back(){stack.pop();if(!stack.length){close();return}draw(stack[stack.length-1])}
  function go(v){stack.push(v);draw(v)}
  function draw(v){
    box.querySelector('.h b').textContent=v.title;
    box.querySelector('[data-a="back"]').style.visibility=stack.length>1?'visible':'hidden';
    crumb.textContent=stack.map(function(s){return s.short||s.title}).join(' › ');
    body.innerHTML='';v.render(body);body.scrollTop=0;
  }
  function table(head,rows){
    var t=d.createElement('table');t.innerHTML='<thead><tr>'+head.map(function(h){return '<th>'+esc(h)+'</th>'}).join('')+'</tr></thead>';
    t.setAttribute('data-keynote','off');var tb=d.createElement('tbody');rows.forEach(function(r){var tr=d.createElement('tr');tr.innerHTML=r.cells.join('');if(r.go){tr.className='k';tr._go=r.go}tb.appendChild(tr)});t.appendChild(tb);t.dataset.vlDone=String(t.rows.length);return t;
  }
  function td(x,style){return '<td'+(style?' style="'+style+'"':'')+'>'+esc(x)+'</td>'}

  /* 第 1 層：月份 */
  function months(label,recs){
    return {title:label,short:label,render:function(el){
      var g={};recs.forEach(function(r){var m=dt(r).slice(0,7);if(m)(g[m]=g[m]||[]).push(r)});
      var ks=Object.keys(g).sort().reverse();
      el.appendChild(table([T('月份','Month','ខែ'),T('筆數','Records','កំណត់ត្រា'),T('件數','Pieces','ចំនួន'),T('效率','Efficiency','ប្រសិទ្ធភាព'),T('線別數','Lines','ខ្សែ')],
        ks.map(function(m){var rs=g[m],e=eff(rs),ls={};rs.forEach(function(r){ls[ln(r)]=1});
          return {cells:[td(m,'font-weight:700'),td(n(rs.length)),td(n(pcs(rs))),td(e+'%','color:'+effC(e)+';font-weight:700'),td(Object.keys(ls).length)],go:function(){go(rows(label+' · '+m,rs))}}})));
      if(!ks.length)el.textContent=T('沒有資料','No data','គ្មានទិន្នន័យ');
    }};
  }
  /* 第 2 層：每筆紀錄 */
  function rows(label,recs){
    return {title:label,short:label.split(' · ').pop(),render:function(el){
      var rs=recs.slice().sort(function(a,b){return dt(b).localeCompare(dt(a))||ln(a).localeCompare(ln(b),undefined,{numeric:true})});
      var max=400,shown=rs.slice(0,max);
      el.appendChild(table([T('日期','Date','កាលបរិច្ឆេទ'),T('線別','Line','ខ្សែ'),T('款號','Style','ម៉ូដ'),'PO',T('人數','Workers','កម្មករ'),T('件數','Pieces','ចំនួន'),T('效率','Eff.','ប្រសិទ្ធភាព')],
        shown.map(function(r){var e=Number(r.efficiency)||0;return {cells:[td(dt(r)),td(ln(r),'font-weight:700'),td(r.styleNo||''),td(r.po||''),td(r.workers||''),td(n(r.pieces)),td(e?Math.round(e*10)/10+'%':'','color:'+effC(e))],go:function(){go(record(r))}}})));
      if(rs.length>max){var p=d.createElement('p');p.style.color='#64748b';p.textContent=T('只列最新 '+max+' 筆，共 '+n(rs.length)+' 筆','Showing newest '+max+' of '+n(rs.length),'បង្ហាញ '+max+' ចុងក្រោយ ក្នុង '+n(rs.length));el.appendChild(p)}
    }};
  }
  /* 第 3 層：單筆明細＋同線歷史（第 4 層：點歷史那天再看那天的紀錄） */
  function record(r){
    var L=ln(r),D=dt(r);
    return {title:T('紀錄','Record','កំណត់ត្រា')+' · '+D+' · '+L,short:D+' '+L,render:function(el){
      var skip={_id:1,id:1,__kmfs:1},g=d.createElement('div');g.className='g';
      var LB={date:T('日期','Date','កាលបរិច្ឆេទ'),lineNo:T('線別','Line','ខ្សែ'),section:T('組別','Section','ផ្នែក'),styleNo:T('款號','Style','ម៉ូដ'),po:'PO',selfKey:T('自編單號','Self key','លេខខ្លួនឯង'),color:T('顏色','Color','ពណ៌'),size:T('尺碼','Size','ទំហំ'),pieces:T('件數','Pieces','ចំនួន'),cartons:T('箱數','Cartons','កេស'),workers:T('人數','Workers','កម្មករ'),efficiency:T('效率 %','Efficiency %','ប្រសិទ្ធភាព %'),attendedMinutes:T('出勤分鐘','Attended min','នាទីវត្តមាន'),producedMinutes:T('產出分鐘','Produced min','នាទីផលិត'),otWorkers:T('加班人數','OT workers','កម្មករបន្ថែមម៉ោង'),otPcs:T('加班件數','OT pieces','ចំនួនបន្ថែមម៉ោង'),remark:T('備註','Remark','កំណត់សម្គាល់'),tSrc:T('來源','Source','ប្រភព'),fabricItem:T('布料','Fabric','ក្រណាត់'),fabricType:T('布種','Fabric type','ប្រភេទក្រណាត់'),colorCode:T('色號','Color code','លេខពណ៌'),ydsPerPcs:T('碼/件','Yds/pc','យ៉ាត/ឯកតា'),totalYds:T('總碼數','Total yds','យ៉ាតសរុប'),src:T('來源','Source','ប្រភព')};
      Object.keys(r).filter(function(k){return !skip[k]&&r[k]!==''&&r[k]!=null&&typeof r[k]!=='object'}).sort(function(a,b){return (LB[a]?0:1)-(LB[b]?0:1)}).forEach(function(k){var x=d.createElement('div');x.innerHTML='<small>'+esc(LB[k]||k)+'</small><b>'+esc(r[k])+'</b>';g.appendChild(x)});
      el.appendChild(g);
      var h=d.createElement('h4');h.textContent=T('同線近 15 天','Same line, last 15 days','ខ្សែដដែល ១៥ ថ្ងៃចុងក្រោយ')+' · '+L;el.appendChild(h);
      var by={};db().forEach(function(x){if(ln(x)===L){var k=dt(x);if(k&&k<=D)(by[k]=by[k]||[]).push(x)}});
      var days=Object.keys(by).sort().reverse().slice(0,15);
      el.appendChild(table([T('日期','Date','កាលបរិច្ឆេទ'),T('款號','Style','ម៉ូដ'),T('件數','Pieces','ចំនួន'),T('效率','Eff.','ប្រសិទ្ធភាព')],
        days.map(function(k){var rs=by[k],e=eff(rs),sty={};rs.forEach(function(x){if(x.styleNo)sty[x.styleNo]=1});
          return {cells:[td(k,k===D?'font-weight:800':''),td(Object.keys(sty).join(', ')),td(n(pcs(rs))),td(e+'%','color:'+effC(e)+';font-weight:700')],go:function(){go(rows(L+' · '+k,rs))}}})));
      if(r.styleNo){
        var h2=d.createElement('h4');h2.textContent=T('同款號其他線／日','Same style on other days','ម៉ូដដដែល ថ្ងៃផ្សេង')+' · '+r.styleNo;el.appendChild(h2);
        var same=db().filter(function(x){return x.styleNo===r.styleNo&&x!==r}).sort(function(a,b){return dt(b).localeCompare(dt(a))}).slice(0,15);
        el.appendChild(table([T('日期','Date','កាលបរិច្ឆេទ'),T('線別','Line','ខ្សែ'),T('件數','Pieces','ចំនួន'),T('效率','Eff.','ប្រសិទ្ធភាព')],
          same.map(function(x){var e=Number(x.efficiency)||0;return {cells:[td(dt(x)),td(ln(x)),td(n(x.pieces)),td(e?Math.round(e*10)/10+'%':'','color:'+effC(e))],go:function(){go(record(x))}}})));
      }
    }};
  }

  d.addEventListener('click',function(e){
    var card=e.target.closest&&e.target.closest(CFG.sel);if(!card)return;
    var all=db();if(!all.length)return;
    var val=String(CFG.val(card)||'').trim(),lab=String(CFG.lab(card)||'').trim();
    if(CFG.only&&!CFG.only.test(lab))return;
    e.preventDefault();e.stopPropagation();
    ui();stack=[];
    var lines={};all.forEach(function(r){lines[ln(r)]=1});
    if(lines[val]&&val){go(months(lab+' · '+val,all.filter(function(r){return ln(r)===val})));return}
    if(/^\d{4}-\d{2}-\d{2}$/.test(val)){var day=all.filter(function(r){return dt(r)===val});go(months(lab,all));go(rows(lab+' · '+val,day));return}
    go(months(lab,all));
  },true);
  /* go() 之後才顯示 */
  var _go=go;go=function(v){_go(v);if(box)box.classList.add('on')};
}catch(e){}})();
