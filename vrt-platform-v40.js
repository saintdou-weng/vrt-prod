/* VRT PROD v4.19 — one connection setting, unchanged IndexedDB names. */
(function(g){'use strict';
 const ERP_URL='https://saintdou-weng.github.io/PSJERP/';   // v4.18: repo renamed vrt-asset → PSJERP
 const KEY='vrt_portal_gas_url',aliases=['vrt_prod_gas_url','vrt_gas_url','smv_gas_url','vrt_smv_gas_url','vrt_ie_gas_url'];
 const valid=v=>/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec(?:\?.*)?$/.test(String(v||'').trim());
 const read=k=>{try{return localStorage.getItem(k)||''}catch(_){return''}};
 function set(url){url=String(url||'').trim();if(!valid(url))throw new Error('請使用 Google Apps Script Web App 的 /exec 網址');try{localStorage.setItem(KEY,url);aliases.forEach(k=>localStorage.setItem(k,url))}catch(_){}g.dispatchEvent(new CustomEvent('vrt:connection',{detail:{url}}));return url}
 function get(){let url=read(KEY);if(valid(url))return url;for(const k of aliases){url=read(k);if(valid(url))return set(url)}for(const k of ['vrt_sp_set','vrt_smv_settings','vrt_ie_smv_settings'])try{const s=JSON.parse(read(k)||'{}');url=s.gasUrl||s.gasURL||s.cloudEndpoint;if(valid(url))return set(url)}catch(_){}url=g.VRT_DEPLOY_CONFIG?.gasUrl;if(valid(url))return set(url);return''}
 g.VRTPlatform={version:'4.21.0',getGasUrl:get,setGasUrl:set,validGasUrl:valid,erpUrl:ERP_URL};get();
 addEventListener('storage',e=>{if(e.key===KEY&&valid(e.newValue))set(e.newValue)});
 /* v4.15: PROD ↔ ERP 互相入口 — every PROD page carries a small "VRT ERP ↗" link next to the version badge (ERP pages link back to the portal). */
 function ready(){/* v4.44：在生產平台入口頁的分頁裡（?embed=1）不再重複放「VRT ERP ↗／PROD」小標，入口頁上面已經有 */let emb=false;try{emb=!!window.VRT_HUBS||window.parent!==window&&(/[?&]embed=1/.test(location.search)||!!window.parent.VRTPlatform||!!window.parent.VRT_HUBS)}catch(_){}if(emb){const u0=get();if(u0)document.querySelectorAll('input').forEach(e=>{if(/gas|endpoint/i.test(e.id)&&!e.value)e.value=u0});return}const badge=document.createElement('a');badge.href='portal_v2.html?v=4.22.0';badge.textContent='PROD v4.22';badge.title='本頁程式版本 · 返回平台';badge.setAttribute('data-no-i18n','');badge.className='vrt-badge';badge.style.cssText='position:fixed;right:8px;top:2px;z-index:9990;background:#14213d;color:#fff;font:11px system-ui;padding:3px 7px;border-radius:4px;text-decoration:none';document.body.appendChild(badge);
  const erp=document.createElement('a');erp.href=ERP_URL;erp.target='_blank';erp.rel='noopener';erp.textContent='PSJ ERP ↗';erp.title='PSJ ERP（PSJERP）另開新分頁';erp.setAttribute('data-no-i18n','');erp.className='vrt-badge';erp.style.cssText='position:fixed;right:86px;top:2px;z-index:9990;background:#1d3557;color:#bfdbfe;font:11px system-ui;padding:3px 7px;border-radius:4px;text-decoration:none;border:1px solid #2a5298';document.body.appendChild(erp);
  const u=get();if(u)document.querySelectorAll('input').forEach(e=>{if(/gas|endpoint/i.test(e.id)&&!e.value)e.value=u});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
 /* v4.47（Paul 11/22「全部都要」）：模組頁「單獨打開」時也有介面動效——用行政中心共用的 ux_motion.js（HRA／Admin OS／GASCheck 同一支）。
    在入口頁的分頁裡（iframe）不載入：入口頁自己的 vrt-ui-fx 已經處理，避免按鈕上移兩次、兩顆回到頂部。網址加 ?fx=off 可關。 */
 function motion(){try{if(g.VRT_HUBS||g.top!==g.self||/[?&](fx=off|embed=1)/.test(location.search)||localStorage.getItem('ac_ui_fx')==='off'||document.getElementById('uxMotionCss'))return}catch(_){return}
  const s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/ux_motion.js?v=2';s.async=true;
  Object.assign(s.dataset,{cards:'.kpi,.metric,.kpi-card,.stat-card,.hstat,.mcard,.hra-kpi',grid:'.kpi-strip,.kpis,.metrics,.cards,.grid',nav:'.header,.topbar,header,.hdr',skip:'table,thead,.tabs,.tab,#tabBar,nav,.seg,[role=tablist],.vtt-tabs,.vp-grid,.pi-sw,.sty-per,.sty-cu'});document.head.appendChild(s)}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',motion);else motion();
})(window);
/* ── 回平台選單（2026-11-22 Paul：每頁最上面一條，不用退出再進來；頁面最上面已經有回選單的連結就不加；放在平台框架裡面時不加）── */
(function(){var O={href:'vrt_hub_v1.html',name:'生產平台',skip:/^(vrt_hub_v1|portal_v2|index)\.html$/,alt:/\/(portal_v2|vrt_hub_v1)\.html$/};
 function run(){try{if(window.top!==window.self||document.getElementById('fx-home')||/[?&]embed=1/.test(location.search))return;
  var file=location.pathname.split('/').pop()||'index.html';if(O.skip.test(file))return;
  var target=new URL(O.href,location.href).pathname,ls=document.querySelectorAll('a[href]');
  for(var i=0;i<ls.length;i++){var a=ls[i];if(/^\s*PROD v/i.test(a.textContent||''))continue;var u;try{u=new URL(a.getAttribute('href'),location.href)}catch(e){continue}
   if(u.pathname===target||(O.alt&&O.alt.test(u.pathname))){var r=a.getBoundingClientRect();if(r.width>0&&r.height>0&&r.top<180)return}}
  var b=document.createElement('a');b.id='fx-home';b.href=O.href;b.setAttribute('data-fx','off');b.title='回 '+O.name+' 選單 Back to menu';
  b.innerHTML='<span style="font-size:15px">‹</span> 🏠 <b>'+O.name+'</b> 選單 Menu';
  b.style.cssText='font:600 13px/1 system-ui,"Noto Sans TC",sans-serif;color:#fff;background:#0f172a;text-decoration:none;display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;width:100%;box-sizing:border-box;position:relative;z-index:5';
  var bs=getComputedStyle(document.body);if((bs.display==='flex'&&!/column/.test(bs.flexDirection))||bs.display==='grid'){b.style.cssText+=';position:fixed;top:6px;left:50%;transform:translateX(-50%);width:auto;border-radius:999px;z-index:80;box-shadow:0 2px 10px rgba(15,23,42,.3);opacity:.94';document.body.appendChild(b)}
  else{document.body.insertBefore(b,document.body.firstChild);
   /* 2026-12-16：語言切換（中／EN／ខ្មែរ）原本固定在最上面正中間，剛好蓋住這一條的「生產平台 選單 Menu」字 → 移到這一條右邊；手機上這一條字靠左，兩個不打架 */
   document.body.classList.add('fxhome-bar');var sl=document.createElement('style');sl.textContent='body.fxhome-bar #vrtLangSw{left:auto!important;right:8px!important;transform:none!important;top:5px!important}@media(max-width:560px){body.fxhome-bar #fx-home{justify-content:flex-start!important}}';document.head.appendChild(sl)}
  /* 生產平台：右上小標與智慧匯入鈕原本貼在最上面，往下讓開這一條 */document.body.classList.add('fxhome');var st=document.createElement('style');st.textContent='body.fxhome .vrt-badge,body.fxhome #vrtSiBtn{top:'+(b.offsetHeight+3)+'px!important}';document.head.appendChild(st)}catch(e){}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(run,700)});else setTimeout(run,700)})();

/* v4.49（Paul 11/22）卡片互動微變色：滑鼠移入（電腦）或手指按下（手機）時，卡片背景與邊框柔和變色，看得出現在要按哪一張。
   用半透明色光（inset 陰影，可以平滑過渡）疊在原本底色上（淺色主題＝淺藍／淺綠／粉紅／粉橘；深色主題同色光約 12% 透明度，文字對比不變），四色輪替。只變色，不動位置（不跟 3D 傾斜打架）。 */
(function(){if(document.getElementById('vrtTintCss'))return;
 var C='.cards>.card,.sty-it,.pi-it,.mcard,.rr-k>div,.fi-sh,.sh-cont-hd,.card[onclick],.card[data-k],.sh-rel>button';
 var T=[['96,165,250','.55'],['74,222,128','.55'],['244,114,182','.5'],['251,146,60','.55']],cs='';
 function each(sel,fn){return sel.split(',').map(fn).join(',')}
 T.forEach(function(t,i){var nth=':nth-child(4n+'+(i+1)+')';
  var rule='{box-shadow:inset 0 0 0 2000px rgba('+t[0]+',.12),0 2px 8px rgba(15,23,42,.08)!important;border-color:rgba('+t[0]+','+t[1]+')!important}';
  cs+='@media (hover:hover){'+each(C,function(x){return x+nth+':hover'})+rule+'}';
  cs+='@media (hover:none){'+each(C,function(x){return x+nth+':active'})+rule+'}'});
 cs+='@media (hover:hover){'+C+'{transition:border-color 150ms ease-out,box-shadow 150ms ease-out,transform .2s}}'
   +'@media (hover:none){'+C+'{-webkit-tap-highlight-color:transparent;transition:none}}';
 var st=document.createElement('style');st.id='vrtTintCss';st.textContent=cs;(document.head||document.documentElement).appendChild(st);
 /* iPhone 要有 touchstart 監聽，:active 才會在按下時出現 */
 try{document.addEventListener('touchstart',function(){},{passive:true})}catch(e){}})();
/* v4.50（Paul 11/22）列表點一列跳 Keynote（大字卡、可連續往下滑、款號／線別／PO… 可直接開物品頁）。入口頁本身不載入（它有自己的物品頁）。 */
(function(){try{if(window.VRT_HUBS||window.VRTKeynote||document.getElementById('vrtKnJs'))return;var s=document.createElement('script');s.id='vrtKnJs';s.src='vrt-row-keynote-v1.js?v=4.59.4';s.async=true;(document.head||document.documentElement).appendChild(s)}catch(e){}})();
/* v4.51（Paul 11/22：各分頁上面的 KPI 小卡點了沒反應）→ KPI 卡交給共用 psj-keynote（大字卡＋同區明細：各期走勢、各客戶／款式／線別、最大幾筆，可連續往下滑）；列表的列仍由 VRTKeynote 負責 */
(function(){try{if(window.VRT_HUBS||window.PSJKN||document.getElementById('vrtPknJs'))return;window.__vrtKpiLoose=1;var s=document.createElement('script');s.id='vrtPknJs';s.src='https://saintdou-weng.github.io/ac-admin/shared/psj-keynote.js?v=31';s.defer=true;(document.head||document.documentElement).appendChild(s)}catch(e){}})();

/* 2026-12-02 Paul：員工照片看起來反光（PSJHR 證件照多是白底、臉偏亮）→ 所有人員照片統一壓亮度、加對比，臉才看得清楚 */
(function(){try{if(document.getElementById('vrt-photo-deglare'))return;var s=document.createElement('style');s.id='vrt-photo-deglare';
var L='[data-mph],[data-ph],.emp-photo,.sh-photo,img.emp,img[data-emp-photo],.apc-h img';
/* 真正的反光原因：深色主題把整頁反相（html.vrt-inv），照片沒被反回來→臉變白。反相頁一律把照片反回來，再微調亮度 */
s.textContent='html:not(.vrt-inv) :is('+L+'){filter:brightness(.92) contrast(1.08)}html.vrt-inv :is('+L+'),html.vrt-inv [style*="url(\\"data:image"],html.vrt-inv [style*="url(data:image"]{filter:invert(1) hue-rotate(180deg) brightness(.95) contrast(1.06)!important}';
(document.head||document.documentElement).appendChild(s);}catch(e){}})();

/* V20261205.8: two-direction jump for long module pages; independent of FX. */
(function(){
'use strict';
const d=document,w=window,repo=location.pathname.split('/').filter(Boolean)[0]||'';
if(!['ac-admin','ac-hra-pay','ac-hra-portal','ac-gascheck','ac-gas-sec','ac-ga-exp','ac-audit','vrt-prod'].includes(repo)||w.VRTScrollEnds)return;
w.VRTScrollEnds=true;
function boot(){
const css=d.createElement('style');css.id='vrt-scroll-ends-css';css.textContent='#vrtScrollEnds{position:fixed!important;right:max(12px,env(safe-area-inset-right))!important;bottom:calc(18px + env(safe-area-inset-bottom))!important;z-index:1500!important;display:flex;flex-direction:column;gap:1px;padding:3px;border:1px solid #7890a8;border-radius:12px;background:#20354c;box-shadow:0 3px 12px #0003;touch-action:manipulation}#vrtScrollEnds[hidden]{display:none!important}#vrtScrollEnds button{all:unset!important;box-sizing:border-box!important;display:flex!important;align-items:center!important;justify-content:center!important;width:35px!important;height:35px!important;color:#f5faff!important;font:700 23px/1 system-ui!important;cursor:pointer!important;border-radius:8px!important;touch-action:manipulation!important}#vrtScrollEnds button:disabled{opacity:.32!important;cursor:default!important}#vrtScrollEnds button:focus-visible{outline:2px solid #a9e2ff!important}html[data-vrt-scroll-ends="1"] :is(#ui-top,#uxTop,.fx-top){display:none!important}@media print{#vrtScrollEnds{display:none!important}}';d.head.append(css);
const box=d.createElement('div');box.id='vrtScrollEnds';box.hidden=true;box.dataset.noswipe='1';box.dataset.fx='off';box.dataset.vt='off';box.setAttribute('role','group');box.setAttribute('aria-label','快速到頂／到底 · Jump to top or bottom');
const buttons=['↑','↓'].map((v,i)=>{let b=d.createElement('button');b.type='button';b.textContent=v;b.title=i?'直接到底 / Jump to bottom':'回到頂部 / Jump to top';b.setAttribute('aria-label',b.title);box.append(b);return b});d.body.append(box);
let recent=null,active=null,raf=0;const root=()=>d.scrollingElement||d.documentElement;
function visible(e){if(!e||!e.isConnected||!e.getClientRects().length)return false;const r=e.getBoundingClientRect();return r.width>=100&&r.height>=100&&r.bottom>0&&r.top<w.innerHeight}
function max(e){return Math.max(0,e.scrollHeight-e.clientHeight)}
function long(e){return visible(e)&&max(e)>Math.max(300,e.clientHeight*.65)}
function allowed(e){if(!e||e===box||e.closest('#vrtScrollEnds,.vfh,#osGraphHome,nav,[role=tablist],textarea,select,[contenteditable=true]'))return false;return /auto|scroll|overlay/.test(getComputedStyle(e).overflowY)}
function choose(){const r=root();if(recent&&recent!==r&&allowed(recent)&&long(recent))return recent;if(long(r))return r;let best=null,score=0;for(const e of d.querySelectorAll('main,#main,#home,.main,.content,.page,.panel,.table-wrap,.table-scroll,.pt-scroll,.list-scroll,[data-scroll],.scroll')){if(allowed(e)&&long(e)){let q=e.clientWidth*e.clientHeight;if(q>score){score=q;best=e}}}return best}
function refresh(){raf=0;const r=root();if(recent&&!visible(recent))recent=null;active=choose();const modal=d.querySelector('dialog[open],.modal.show,.modal.active');const show=!!active&&!d.fullscreenElement&&!d.documentElement.dataset.vrtMenuFull&&!modal;box.hidden=!show;if(show){d.documentElement.dataset.vrtScrollEnds='1';buttons[0].disabled=active.scrollTop<=3;buttons[1].disabled=max(active)-active.scrollTop<=3;}else delete d.documentElement.dataset.vrtScrollEnds}
function ask(){if(!raf)raf=requestAnimationFrame(refresh)}
buttons.forEach((b,i)=>b.onclick=()=>{let e=active||choose();if(!e)return;let y=i?max(e):0;try{e.scrollTo({top:y,behavior:w.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}catch(_){e.scrollTop=y}ask()});
d.addEventListener('scroll',e=>{let x=e.target;if(x===d||x===w||x===d.body||x===d.documentElement)recent=root();else if(x instanceof Element&&allowed(x)&&long(x))recent=x;ask()},{capture:true,passive:true});
d.addEventListener('pointerdown',e=>{if(e.target.closest?.('#vrtScrollEnds'))return;let x=e.target instanceof Element?e.target:null;while(x&&x!==d.body){if(allowed(x)&&long(x)){recent=x;ask();return}x=x.parentElement}if(long(root()))recent=root();ask()},{capture:true,passive:true});
w.addEventListener('resize',ask,{passive:true});d.addEventListener('fullscreenchange',ask);d.addEventListener('visibilitychange',ask);
new MutationObserver(rs=>{if(rs.some(r=>!box.contains(r.target)))ask()}).observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','open']});if(w.ResizeObserver){const ro=new ResizeObserver(ask);ro.observe(d.body);ro.observe(d.documentElement)}ask();
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

/* 20261220 (Paul): floating helpers that must stay on screen are stacked in one bottom-right column so they never
   cover each other: jump arrows at the bottom, the page's cloud button above them, sync status above that.
   Presentation only: no sync, data or button behaviour changes. */
(function(){'use strict';const d=document;if(d.getElementById('vrt-float-stack-css'))return;
const s=d.createElement('style');s.id='vrt-float-stack-css';s.textContent=
':is(#vcFab,#cloudBtn){right:max(14px,env(safe-area-inset-right))!important;left:auto!important;bottom:calc(18px + env(safe-area-inset-bottom))!important;width:42px!important;height:42px!important;font-size:19px!important}'+
'html[data-vrt-scroll-ends="1"] :is(#vcFab,#cloudBtn){bottom:calc(106px + env(safe-area-inset-bottom))!important}'+
'#vrtSmartSyncStatus{right:max(12px,env(safe-area-inset-right))!important;left:auto!important;bottom:calc(18px + env(safe-area-inset-bottom))!important;align-items:flex-end!important;max-width:min(240px,calc(100vw - 24px))!important}'+
'html[data-vrt-scroll-ends="1"] #vrtSmartSyncStatus{bottom:calc(106px + env(safe-area-inset-bottom))!important}'+
'html:has(#vcFab,#cloudBtn) #vrtSmartSyncStatus{bottom:calc(68px + env(safe-area-inset-bottom))!important}'+
'html[data-vrt-scroll-ends="1"]:has(#vcFab,#cloudBtn) #vrtSmartSyncStatus{bottom:calc(156px + env(safe-area-inset-bottom))!important}';
(d.head||d.documentElement).appendChild(s)})();
