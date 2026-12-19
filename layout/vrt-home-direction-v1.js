/* Optional homepage navigation grid; existing links/events are retained. */
(function(){
'use strict';
const D=document,H=D.documentElement;
if(!H.dataset.peHomeOrder||new URLSearchParams(location.search).has('qr'))return;
const prod=H.dataset.peHomeOrder==='prod', selectGrid=prod?'#hub8':'#page .quick-grid', selector=prod?'a[href]':'a.quick-link[href]', KEY='vrt_home_direction_v1:'+H.dataset.peHomeOrder;
let active=null,dispose=null,frame=0;
function install(grid){
const labels={
 adjust:['🔒 調整首頁卡片','🔒 Arrange home cards','🔒 រៀបកាតទំព័រដើម'],
 lock:['🔓 鎖定順序','🔓 Lock order','🔓 ចាក់សោលំដាប់'],
 select:['選擇要移動的卡片','Pick a card to move','ជ្រើសកាតដើម្បីផ្លាស់ទី'],
 reset:['還原預設','Restore default','ស្ដារលំនាំដើម'],
 up:['向上交換','Swap up','ប្ដូរឡើងលើ'],
 down:['向下交換','Swap down','ប្ដូរចុះក្រោម'],
 left:['向左交換','Swap left','ប្ដូរទៅឆ្វេង'],
 right:['向右交換','Swap right','ប្ដូរទៅស្ដាំ'],
 moved:['已交換','Swapped','បានប្ដូរ'],
 mem:['只記在這個瀏覽器。','Saved in this browser only.','រក្សាទុកក្នុងកម្មវិធីរុករកនេះ។']
};
const word=k=>labels[k][/^en/i.test(D.documentElement.lang)?1:/^(km|kh)/i.test(D.documentElement.lang)?2:0];
const elem=(tag,cl)=>{const e=D.createElement(tag);if(cl)e.className=cl;return e;};
const id=e=>{const u=new URL(e.getAttribute('href'),location.href);return u.hash.slice(1)||(prod&&u.pathname==='/PSJERP/'?'erp':'')};
const cards=()=>[...grid.children].filter(e=>e.matches(selector)&&id(e)&&!['smart-import','settings','data-management'].includes(id(e)));
const caption=e=>e.querySelector('b')?.textContent.trim()||id(e);
const read=()=>{try{const s=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(s)?[...new Set(s.filter(x=>typeof x==='string').slice(0,60))]:[];}catch(_){return[];}};
let order=read(),base=[],editing=false,selected='',painting=0,labelSig='', notice='';
function save(o){order=o.slice();try{localStorage.setItem(KEY,JSON.stringify(order));}catch(_){}}
function apply(){
 const current=cards(),map=new Map(current.map(e=>[id(e),e]));
 if(map.size!==current.length)return;
 const present=new Set(map.keys());base=[...base,...present].filter(k=>present.has(k)&&present.delete(k)); // first encounter is the unaltered render order
 const keys=new Set(map.keys()),next=[...order,...base].filter(k=>keys.delete(k)).map(k=>map.get(k));
 if(next.length!==current.length||next.every((e,i)=>e===current[i]))return;
 const slots=current.map(e=>{const n=D.createComment('SEC home card');e.before(n);return n;});
 next.forEach((e,i)=>slots[i].after(e));slots.forEach(e=>e.remove());
}
function neighbor(rows,key,dir){
 const pivot=rows.find(r=>r.key===key);if(!pivot)return null;
 const horizontal=dir==='left'||dir==='right';
 const sign=dir==='left'||dir==='up'?-1:1;
 return rows.map(r=>{
  const x=r.x-pivot.x,y=r.y-pivot.y;
  return {r,p:sign*(horizontal?x:y),s:Math.abs(horizontal?y:x)};
 }).filter(o=>o.p>4&&(!horizontal||o.s<=5)).sort((a,b)=>a.p-b.p||a.s-b.s)[0]?.r.key||null;
}
function geometry(){
 return cards().map(e=>{const r=e.getBoundingClientRect();return{key:id(e),x:r.left,y:r.top,w:r.width,h:r.height};}).filter(r=>r.w>0&&r.h>0);
}
const root=elem('div','pe-home-order'),toggle=elem('button'),panel=elem('div','shco-panel'),pick=elem('select'),note=elem('span','shco-note'),live=elem('span','shco-live'),reset=elem('button');
root.id='pe-home-order';root.dataset.fx='off';root.dataset.vt='off';toggle.type=reset.type='button';
panel.id='pe-home-order-panel';panel.hidden=true;toggle.setAttribute('aria-controls',panel.id);
live.setAttribute('aria-live','polite');panel.append(pick);
const directions={};
for(const [k,a] of Object.entries({up:'↑',down:'↓',left:'←',right:'→'})){
 const b=elem('button');b.type='button';b.textContent=a;b.onclick=()=>swap(k);directions[k]=b;panel.append(b);
}
panel.append(reset,note,live);root.append(toggle,panel);grid.before(root);
toggle.onclick=()=>{editing=!editing;notice='';paint();if(editing)pick.focus();};
reset.onclick=()=>{if(!editing)return;save([]);notice='';refresh();};
pick.onchange=()=>{selected=pick.value;notice='';paint();};
function swap(dir){
 if(!editing)return;
 const other=neighbor(geometry(),selected,dir);if(!other)return;
 const current=cards(),keys=current.map(id),i=keys.indexOf(selected),j=keys.indexOf(other);
 if(i<0||j<0||i===j)return;
 [keys[i],keys[j]]=[keys[j],keys[i]];save(keys);
 notice=word('moved')+': '+caption(current[i])+' ⇄ '+caption(current[j]);refresh();
}
function put(e,s){if(e.textContent!==s)e.textContent=s;}
let drag=null;
function clearDrag(){if(!drag)return;drag.target?.classList.remove('pe-drop');drag.handle.classList.remove('pe-dragging');drag=null;}
function hit(e,card){const found=D.elementFromPoint(e.clientX,e.clientY)?.closest(selector);return found!==card&&found?.parentElement===grid&&cards().includes(found)?found:null}
function setupHandle(card){
 if(card.querySelector('.pe-home-handle'))return;
 const h=elem('span','pe-home-handle');h.textContent='⠿';h.setAttribute('aria-hidden','true');h.title='拖動交換 / Drag to swap';card.append(h);
 h.addEventListener('click',e=>{e.preventDefault();e.stopPropagation()});
 h.addEventListener('pointerdown',e=>{if(!editing||drag||e.button!==0)return;e.preventDefault();e.stopPropagation();h.setPointerCapture(e.pointerId);drag={handle:h,card,ptr:e.pointerId,target:null};h.classList.add('pe-dragging')});
 h.addEventListener('pointermove',e=>{if(drag?.ptr!==e.pointerId)return;const next=hit(e,card);if(next===drag.target)return;drag.target?.classList.remove('pe-drop');drag.target=next;next?.classList.add('pe-drop')});
 h.addEventListener('pointerup',e=>{if(drag?.ptr!==e.pointerId)return;const next=hit(e,card);clearDrag();if(!editing||!next)return;const current=cards(),keys=current.map(id),i=current.indexOf(card),j=current.indexOf(next);if(i<0||j<0)return;[keys[i],keys[j]]=[keys[j],keys[i]];selected=id(card);save(keys);notice=word('moved')+': '+caption(card)+' ⇄ '+caption(next);refresh()});
 h.addEventListener('pointercancel',clearDrag);h.addEventListener('lostpointercapture',clearDrag);
}
function paint(){
 const current=cards(),visible=current.length>1&&grid.getClientRects().length>0;
 root.hidden=!visible;panel.hidden=!editing;toggle.setAttribute('aria-expanded',String(editing));
 put(toggle,word(editing?'lock':'adjust'));put(reset,word('reset'));put(note,word('mem'));put(live,notice);
 pick.setAttribute('aria-label',word('select'));
 if(!current.some(e=>id(e)===selected))selected=current[0]?id(current[0]):'';
 const terms=current.map(e=>[id(e),caption(e)]),sig=JSON.stringify(terms);
 if(sig!==labelSig){
  labelSig=sig;pick.replaceChildren(...terms.map(([k,v])=>{const o=elem('option');o.value=k;o.textContent=v;return o;}));
 }
 pick.value=selected;
 grid.classList.toggle('pe-home-editing',editing);
 if(editing)current.forEach(setupHandle);else clearDrag();
 for(const e of current)e.classList.toggle('shco-selected',editing&&id(e)===selected);
 if(!editing||!visible)return;
 const g=geometry();
 for(const [k,b] of Object.entries(directions)){
  b.setAttribute('aria-label',word(k));b.title=word(k);b.disabled=!neighbor(g,selected,k);
 }
}
function refresh(){apply();paint();}
function later(){if(!painting)painting=requestAnimationFrame(()=>{painting=0;refresh();});}

const mo=new MutationObserver(later);mo.observe(grid,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','hidden','inert']});
const lo=new MutationObserver(later);lo.observe(H,{attributes:true,attributeFilter:['lang']});
const ro=typeof ResizeObserver==='function'?new ResizeObserver(later):null;ro?.observe(grid);
window.addEventListener('resize',later,{passive:true});refresh();
return ()=>{if(painting)cancelAnimationFrame(painting);mo.disconnect();lo.disconnect();ro?.disconnect();window.removeEventListener('resize',later);root.remove()};
}
const css=D.createElement('style');css.textContent="#pe-home-order[hidden],#pe-home-order .shco-panel[hidden]{display:none!important}\n#pe-home-order .shco-panel{display:flex;align-items:center;gap:5px;flex-wrap:wrap;min-width:0}\n#pe-home-order .shco-note,#pe-home-order .shco-live{font:11px system-ui}\n:is(#hub8,#page .quick-grid) .shco-selected{outline:3px solid #ffd76a!important;outline-offset:-4px}";css.textContent += '.pe-home-handle{display:none!important}.pe-home-editing>a:has(>.pe-home-handle){position:relative}.pe-home-editing>a>.pe-home-handle{position:absolute;inset-inline-end:4px;inset-block-end:4px;z-index:2;display:grid!important;place-items:center;min-width:34px;min-height:34px;border-radius:7px;background:#edf4fb;color:#173044;border:1px solid #819bb2;cursor:grab;touch-action:none;user-select:none}.pe-home-editing>a.pe-drop{outline:3px solid #299d70!important;outline-offset:-4px}.pe-home-handle.pe-dragging{cursor:grabbing}';D.head.append(css);
function scan(){frame=0;const g=D.querySelector(selectGrid);if(active!==g){dispose?.();active=g;dispose=g?install(g):null}}
new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(scan)}).observe(D.body,{childList:true,subtree:true});scan();
})();