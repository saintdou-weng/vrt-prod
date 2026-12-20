/* Opt-in navigation ordering. No application actions or data access. */
(function(){
'use strict';
const D=document,H=D.documentElement;
if(!H.hasAttribute('data-vrt-local-menu-order')||H.hasAttribute('data-vrt-menu-order-initialized')||new URLSearchParams(location.search).has('qr'))return;
H.setAttribute('data-vrt-menu-order-initialized','');
const labels={
 filter:['篩選','Filters','តម្រង'],cards:['統計卡片','Summary cards','កាតសង្ខេប'],photos:['照片','Photos','រូបថត'],charts:['圖表','Charts','ក្រាប'],list:['列表','Lists','បញ្ជី'],
 menu:['選單順序','Menu order','លំដាប់ម៉ឺនុយ'],sections:['區塊順序','Section order','លំដាប់ផ្នែក'],
 locked:['🔒 調整','🔒 Reorder','🔒 រៀបលំដាប់'],lock:['🔓 鎖定順序','🔓 Lock order','🔓 ចាក់សោលំដាប់'],
 reset:['還原預設','Restore default','ស្ដារលំនាំដើម'],up:['上移','Move earlier','ផ្លាស់ទៅមុន'],down:['下移','Move later','ផ្លាស់ទៅក្រោយ'],fixed:['固定最後','Fixed at end','នៅចុងក្រោយ']
};
const compact=D.createElement('dialog'), topbar=D.createElement('div'), caption=D.createElement('strong'), dismiss=D.createElement('button');
const sortBtn=D.createElement('button'), fxBtn=D.createElement('button'), paletteBtn=D.createElement('button');
const compactOK=typeof compact.showModal==='function';
const slot=D.createElement('div');
compact.className='pe-order-dialog';compact.setAttribute('data-noswipe','');
compact.setAttribute('aria-label','排序 / Order');
topbar.className='pe-order-bar';
for(const button of [sortBtn,fxBtn,paletteBtn,dismiss])button.type='button';
caption.textContent='排序 / Order'; dismiss.textContent='✕';dismiss.setAttribute('aria-label','關閉 / Close');
compact.append(caption,dismiss,slot);topbar.append(fxBtn,sortBtn,paletteBtn);
dismiss.onclick=()=>compact.close();
sortBtn.onclick=()=>{if(!compact.open&&compact.isConnected){compact.showModal();dismiss.focus()}};
compact.addEventListener('close',()=>{if(sortBtn.isConnected)sortBtn.focus({preventScroll:true})});
const nativeBtns=()=>{
 const list=(sel)=>[...D.querySelectorAll(sel)].find(e=>e!==fxBtn&&e!==paletteBtn&&e.getClientRects().length>0);
 return [list('#sv-settings:not(dialog),#fxDock button.vx-settings-btn,.vx-settings-btn,button[data-vrt-effects-settings]'),list('#vpBtn,#tintBtn')];
};
const memPath=location.pathname.replace(/\/index\.html$/i,'/');
const memory=new Map(), controllers=new WeakMap();
let queued=false;
const word=k=>labels[k]?.[/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0]||k;
const node=(tag,cls,value)=>{const e=D.createElement(tag);if(cls)e.className=cls;if(value)e.textContent=value;return e;};
function read(scope){
 const key='vrt_local_menu_order_v1:'+memPath+'|'+scope;
 const legacy='vrt_local_menu_order_v1:'+location.pathname+'|'+scope;
 const alternate='vrt_local_menu_order_v1:'+memPath+'index.html|'+scope;
 if(!memory.has(key)){
   let raw;try{raw=JSON.parse(localStorage.getItem(legacy)||localStorage.getItem(key)||localStorage.getItem(alternate)||'null')}catch(_){}
   memory.set(key,{key,legacy,alternate,order:Array.isArray(raw?.order)?raw.order:[],locked:raw?.locked!==false});
 }
 return memory.get(key);
}
function save(s){try{const value=JSON.stringify({order:s.order,locked:s.locked});localStorage.setItem(s.key,value);if(s.legacy!==s.key)localStorage.setItem(s.legacy,value);if(/\/(?:index\.html)?$/i.test(location.pathname))localStorage.setItem(s.alternate,value)}catch(_){}}
function order(base,s){
 const ids=new Set(base);return [...s.order,...base].filter(k=>ids.delete(k));
}
function moveNodes(host,desired,current){
 if(desired.length!==current.length||desired.every((e,i)=>e===current[i]))return;
 // One temporary anchor preserves the position of the marked run; unmarked controls stay in place.
 const slots=current.map(n=>{const slot=D.createComment('menu order');n.before(slot);return slot;});
 for(const [i,n] of desired.entries())slots[i].after(n);
 for(const slot of slots)slot.remove();
}
function menuLabel(el){return (el.querySelector('.t')||el).textContent.trim();}
function btn(text,fn,opts={}){
 const b=node('button','sec-order-btn',text);b.type='button';b.onclick=fn;
 if(opts.label)b.setAttribute('aria-label',opts.label);
 if(opts.disabled)b.disabled=true;
 return b;
}
function control(host,scope,base,fixed,kind,layout,mount){
 let c=controllers.get(host);
 if(c&&c.scope!==scope){c.root.remove();c=null;}
 if(!c){
   const root=node('div','sec-order-ui');root.setAttribute('role','group');root.dataset.vrtOrderId=scope;
   const panel=node('div','sec-order-panel');
   const toggle=btn('',()=>{const s=read(scope);s.locked=!s.locked;save(s);refresh(c);toggle.focus();});
   root.append(toggle,panel);c={root,panel,toggle,scope};controllers.set(host,c);
 }
 if(!c.root.isConnected)mount(c.root);
 Object.assign(c,{base,fixed,kind,layout});
 refresh(c);
}
function refresh(c,focus){
 const s=read(c.scope),byId=new Map(c.base.map(x=>[x.id,x]));
 const ids=order([...byId.keys()],s);
 c.layout(ids);
 const signature=JSON.stringify([H.lang,s.locked,ids,c.base.map(x=>x.label),c.fixed.map(x=>x.label)]);
 if(c.signature!==signature){
   c.signature=signature;
   c.root.setAttribute('aria-label',word(c.kind));
   c.toggle.textContent=(s.locked?word(c.kind)+' '+word('locked'):word('lock'));
   c.toggle.setAttribute('aria-expanded',String(!s.locked));
   c.panel.hidden=s.locked;
   c.panel.replaceChildren();
   if(!s.locked){
     for(const [i,id] of ids.entries()){
       const {label}=byId.get(id),r=node('div','sec-order-item');
       r.append(node('span','',label));
       for(const [delta,key,symbol] of [[-1,'up',c.kind==='menu'?'←':'↑'],[1,'down',c.kind==='menu'?'→':'↓']]){
         const b=btn(symbol,()=>{
           if(s.locked)return;
           const next=order([...byId.keys()],s),at=next.indexOf(id),j=at+delta;
           if(at<0||j<0||j>=next.length)return;
           [next[at],next[j]]=[next[j],next[at]];s.order=next;save(s);
           refresh(c,{id,key});
         },{label:word(key)+' '+label,disabled:i+delta<0||i+delta>=ids.length});
         b.dataset.secOrderId=id;b.dataset.secOrderDir=key;r.append(b);
       }
       c.panel.append(r);
     }
     for(const item of c.fixed){const r=node('div','sec-order-item sec-order-fixed');r.append(node('span','',item.label),node('small','',word('fixed')));c.panel.append(r);}
     c.panel.append(btn(word('reset'),()=>{if(s.locked)return;s.order=[];save(s);refresh(c);c.toggle.focus();}));
   }
 }
 if(focus){
   const controls=[...c.panel.querySelectorAll('[data-sec-order-id]')].filter(b=>b.dataset.secOrderId===focus.id&&!b.disabled);
   (controls.find(b=>b.dataset.secOrderDir===focus.key)||controls[0]||c.toggle).focus({preventScroll:true});
 }
}

const originalOrder=new WeakMap(), wiredLegacyTabs=new WeakSet();
function menu(host){
 if(host.closest('form,dialog,[role="dialog"],[data-vrt-no-menu-order]'))return;
 const scope=host.dataset.vrtMenuOrder;
 if(!scope||scope.length>100)return;
 const all=[...host.children].filter(e=>e.matches('button[data-vrt-menu-key],a[data-vrt-menu-key],[role="tab"][tabindex][data-vrt-menu-key]'));
 const unique=new Set(all.map(e=>e.dataset.vrtMenuKey));
 if(unique.size!==all.length||unique.has(''))return;
 for(const tab of all){
   if(tab.matches('button,a')||wiredLegacyTabs.has(tab))continue;
   wiredLegacyTabs.add(tab);
   tab.addEventListener('keydown',e=>{
     if(e.defaultPrevented||e.target!==tab||e.repeat||![' ','Enter'].includes(e.key)||tab.getAttribute('aria-disabled')==='true')return;
     e.preventDefault();tab.click();
   });
 }
 if(originalOrder.get(host)?.scope!==scope)originalOrder.set(host,{scope,ids:[...unique]});
 const rank=new Map(originalOrder.get(host).ids.map((k,i)=>[k,i]));
 const base=all.map(el=>({el,id:el.dataset.vrtMenuKey,label:((el.querySelector('[data-vrt-menu-label]')||el).textContent||el.getAttribute('aria-label')||'').trim(),fixed:el.hasAttribute('data-vrt-menu-fixed')}))
   .sort((a,b)=>(rank.get(a.id)??999)-(rank.get(b.id)??999));
 const movable=base.filter(x=>!x.fixed),fixed=base.filter(x=>x.fixed);
 if(movable.length<2)return;
 const byId=new Map(movable.map(x=>[x.id,x.el]));
 control(host,'nav:'+scope,movable,fixed,'menu',ids=>{
   const current=[...host.children].filter(e=>all.includes(e));
   moveNodes(host,[...ids.map(id=>byId.get(id)),...fixed.map(x=>x.el)],current);
 },el=>{
   if(compactOK){slot.append(el);return;}
   const dock=[...D.querySelectorAll('[data-vrt-menu-dock]')].find(d=>d.dataset.vrtMenuDock===scope);
   if(dock)dock.append(el);else host.before(el);
 });
}
function scan(){
 queued=false;
 const hosts=[...D.querySelectorAll('[data-vrt-menu-order]')];
 for(const host of hosts)menu(host);
 const active=hosts.find(h=>controllers.get(h)?.root.parentElement===slot);
 if(compactOK&&active){
   if(!compact.isConnected)D.body.append(compact);
   /* 12/20 驗收：頁首已有共用「頁面工具」（調色盤＋特效）時，不再多一整列；只把「排序」放進同一組 */
   const shared=D.querySelector('.psj-shared-tools');
   if(shared){if(topbar.isConnected)topbar.remove();if(sortBtn.parentElement!==shared){sortBtn.classList.add('pe-order-docked');shared.append(sortBtn)}}
   else{if(sortBtn.parentElement!==topbar){sortBtn.classList.remove('pe-order-docked');topbar.insertBefore(sortBtn,paletteBtn)}if(topbar.nextElementSibling!==active)active.before(topbar);}
   const [fx,palette]=nativeBtns();
   const lang=/^en/i.test(H.lang)?1:/^(km|kh)/i.test(H.lang)?2:0;
   function label(b,a){if(b.textContent!==a[lang])b.textContent=a[lang]}
   label(sortBtn,['排序','Order','លំដាប់']);if(sortBtn.title!==sortBtn.textContent){sortBtn.title=sortBtn.textContent;sortBtn.setAttribute('aria-label',sortBtn.textContent)}label(fxBtn,['特效','Effects','បែបផែន']);label(paletteBtn,['調色盤','Palette','ពណ៌']);
   const wire=(b,n)=>{b.hidden=!n;b.onclick=n?()=>n.click():null};
   wire(fxBtn,fx);wire(paletteBtn,palette);
 }else{if(topbar.isConnected){if(compact.open)compact.close();topbar.remove();}if(sortBtn.classList.contains('pe-order-docked')&&sortBtn.isConnected){sortBtn.remove();sortBtn.classList.remove('pe-order-docked');topbar.insertBefore(sortBtn,paletteBtn)}}
 for(const pane of D.querySelectorAll('.sec-order-ui[data-vrt-order-id]'))if(![...D.querySelectorAll('[data-vrt-menu-order]')].some(h=>controllers.get(h)?.root===pane))pane.remove();
}
function queue(){if(queued)return;queued=true;requestAnimationFrame(scan);}
function boot(){
 const css=node('style','','.sec-order-ui[data-vrt-order-id]{margin:3px 0;min-width:0;color:var(--ink,#183446)}.sec-order-ui[data-vrt-order-id] .sec-order-panel[hidden]{display:none!important}.sec-order-ui[data-vrt-order-id] .sec-order-panel{box-sizing:border-box;display:grid;gap:4px;max-width:490px;margin-top:5px;padding:6px;border:1px solid #658197;border-radius:8px;background:var(--bg2,#edf5ff);color:var(--ink,#173044)}.sec-order-ui[data-vrt-order-id] .sec-order-item{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:5px;align-items:center;padding:1px 3px}.sec-order-ui[data-vrt-order-id] .sec-order-item>span{overflow-wrap:anywhere}.sec-order-ui[data-vrt-order-id] .sec-order-fixed{grid-template-columns:minmax(0,1fr) auto}.sec-order-ui[data-vrt-order-id] .sec-order-btn{font:700 12px system-ui;padding:4px 8px;min-width:36px;min-height:36px;max-width:100%;color:#173044;background:#eaf0f7;border:1px solid #839aae;border-radius:7px;cursor:pointer}.sec-order-ui[data-vrt-order-id] .sec-order-btn:disabled{opacity:.42;cursor:default}.sec-order-ui[data-vrt-order-id] .sec-order-btn:focus-visible{outline:2px solid #58b2f1;outline-offset:1px}@media print{.sec-order-ui[data-vrt-order-id]{display:none!important}}');
 css.textContent += '.psj-shared-tools>button.pe-order-docked{width:auto!important;min-width:34px!important;padding:0 5px!important;font:700 11px system-ui!important;white-space:nowrap}';
 css.textContent += '.pe-order-bar{display:flex;align-items:center;gap:4px;flex-wrap:wrap;max-width:100%;margin:2px 0;padding-inline:4px}.pe-order-bar>button,.pe-order-dialog>button{min-height:34px;padding:3px 8px;border:1px solid #8095a8;border-radius:8px;color:#173044;background:#edf4fb;font:700 12px system-ui;cursor:pointer}.pe-order-bar>button[hidden]{display:none!important}dialog.pe-order-dialog{box-sizing:border-box;position:fixed;inset:0;margin:auto;padding:12px;width:min(94vw,470px);max-height:75vh;max-height:75dvh;overflow:auto;overscroll-behavior:contain;z-index:999999;border:1px solid #7091ad;border-radius:12px;background:#f7fbff;color:#173044}dialog.pe-order-dialog:not([open]){display:none!important}.pe-order-dialog::backdrop{background:#121b2b66}.pe-order-dialog>button{float:inline-end}@media print{.pe-order-bar,.pe-order-dialog{display:none!important}}';
 D.head.append(css);
 new MutationObserver(ms=>{
   if(ms.some(x=>!x.target.closest?.('.sec-order-ui')&&(x.type==='attributes'||[...x.addedNodes,...x.removedNodes].some(n=>n.nodeType===1&&!n.matches('.sec-order-ui')))))queue();
 }).observe(H,{subtree:true,childList:true,attributes:true,attributeFilter:['lang','hidden','data-vrt-menu-key','data-vrt-menu-fixed','data-vrt-menu-order']});
 queue();
}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
