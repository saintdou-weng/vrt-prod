/* PROD 3D menu: mount the existing Westport world only while expanded. */
(() => {
'use strict';
const d=document,host=d.getElementById('prod-factory-menu');
if(!host||host.shadowRoot)return;
d.getElementById('vhs-bar')?.after(host);
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>
:host{display:block;margin:12px 16px;color:#16384c}details{border:1px solid #9bb5c4;border-radius:14px;background:#f3f8fa;overflow:hidden}
summary{cursor:pointer;min-height:42px;padding:8px 12px;font-weight:800;color:#fff;background:#194e60;display:flex;align-items:center;justify-content:space-between;gap:8px;list-style:none}
summary::-webkit-details-marker{display:none}.state{flex:none;padding:4px 7px;border:1px solid #add0db;border-radius:6px;font-size:12px;white-space:nowrap}
.view{margin:6px 10px;min-width:0}.view iframe{display:block;border:0;width:100%;height:clamp(265px,54svh,540px);border-radius:8px;background:#092336}
.viewbar{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:5px 10px;font-size:12px;flex-wrap:wrap}.viewbar a{margin:0;padding:5px 6px}.status:empty{display:none}
p{margin:10px 12px;font-size:13px}.nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,118px),1fr));gap:6px;padding:10px}
a{display:block;color:#12394e;background:#fff;border:1px solid #b8ced8;border-radius:9px;padding:10px;text-decoration:none;font-weight:650;text-align:center}
a:focus-visible,summary:focus-visible{outline:3px solid #d29000;outline-offset:-3px}.factory{margin:12px}
</style><details><summary><span class="name"></span><span class="state" aria-hidden="true"></span></summary><div class="view"></div><div class="viewbar"><span class="status" role="status"></span><a class="factory" target="_blank" rel="noopener noreferrer" href="https://saintdou-weng.github.io/ac-admin/apps/world/island1.html?visit=factory515"></a></div><nav class="nav"></nav></details>`;
const q=s=>root.querySelector(s);
const details=q('details'),key='prod_factory_menu_open';
const items=[['overview','總覽＋報告','Overview','ទិដ្ឋភាព'],['orders','訂單與交期','Orders','ការបញ្ជាទិញ'],['plan','排單／產能','Planning','ផែនការ'],['output','生產實績','Production','ផលិតកម្ម'],['style','款式／IE','Styles / IE','ម៉ូដ'],['fabric','布料／副料','Materials','ក្រណាត់'],['ship','成品與出貨','Shipping','ដឹកជញ្ជូន'],['parts','零件','Parts','គ្រឿងបន្លាស់'],['tools','機台與器具','Equipment','ឧបករណ៍'],['erp','ERP','ERP','ERP']];
const links=new Map([...d.querySelectorAll('#hub8 a[href]')].map(a=>[new URL(a.href).hash.slice(1)||(/PSJERP/i.test(a.href)?'erp':''),a.href]));
const nav=[];
for(const [k,...names] of items){if(!links.has(k))continue;const a=d.createElement('a');a.href=links.get(k);q('nav').append(a);nav.push([a,names]);}
const locale=()=>{const l=d.documentElement.lang||'';return /^en/i.test(l)?1:/^(km|kh)/i.test(l)?2:0};
const words=(zh,en,km)=>[zh,en,km][locale()];
let frame=null,timer=0,watch=0,phase='';
function paint() {
 q('.state').textContent=details.open?words('收起 ▴','Collapse ▴','បិទ ▴'):words('展開 ▾','Expand ▾','បើក ▾');
 q('.status').textContent=phase==='loading'?words('載入既有西港工廠…','Loading Westport…','កំពុងផ្ទុករោងចក្រ…'):phase==='slow'?words('載入較久，可用旁邊的入口開啟。','Loading is taking longer. Open in a new tab if needed.','អាចបើកក្នុងផ្ទាំងថ្មី។'):'';
}
function sync() {
 if(!details.open){clearTimeout(timer);clearInterval(watch);frame?.remove();frame=null;phase='';paint();return}
 if(frame){paint();return}
 const f=d.createElement('iframe');frame=f;phase='loading';paint();
 f.title=words('西港工廠 3D 訪客站','Westport factory 3D visitor station','រោងចក្រ 3D');
 f.referrerPolicy='no-referrer';f.allowFullscreen=true;
 f.addEventListener('load',()=>{
   if(frame!==f)return;
   let elapsed=0,didStart=false;
   const ready=()=>{
     if(frame!==f){clearInterval(watch);return}
     try{
       const w=f.contentWindow,u=w?.Upgrades515,app=w?.RailwayApp;
       const controls=w?.document.getElementById('vFoot');
       // The landmark adapter can copy visitorPath before the world sets state.visit.
       // Reconnect that one getter on the embedded world, then use its own visitor navigation.
       if(!u?.visitorPath&&u?.state?.visit?.points?.length)Object.defineProperty(u,'visitorPath',{configurable:true,enumerable:true,get:()=>u.state.visit});
       if(!didStart&&controls?.hidden&&u?.visitorPath&&typeof app?.openFactoryVisit515==='function'){didStart=true;app.openFactoryVisit515()}
       if(u?.visitorPath&&controls&&!controls.hidden){clearTimeout(timer);clearInterval(watch);phase='';paint();return}
     }catch(_){}
     if(++elapsed>=100)clearInterval(watch);
   };
   watch=setInterval(ready,500);ready();
 },{once:true});
 f.addEventListener('error',()=>{if(frame!==f)return;clearTimeout(timer);phase='slow';paint()},{once:true});
 f.src=q('.factory').href;q('.view').append(f);
 timer=setTimeout(()=>{if(frame===f){phase='slow';paint()}},18000);
}
const t=()=>{
 q('.name').textContent=words('🏭 3D 西港工廠與生產選單','🏭 Westport factory and PROD menu','🏭 រោងចក្រ 3D និងម៉ឺនុយ');
 q('.factory').textContent=words('用新分頁開啟 ↗','Open in a new tab ↗','បើកក្នុងផ្ទាំងថ្មី ↗');
 for(const [a,n] of nav)a.textContent=n[locale()];
 paint();
};
function storedOpen(){try{return localStorage.getItem(key)==='1'}catch(_){return false}}
function setOpen(open,persist=false){details.open=!!open;if(persist)try{localStorage.setItem(key,open?'1':'0')}catch(_){}sync()}
details.open=storedOpen();
q('summary').addEventListener('click',e=>{e.preventDefault();setOpen(!details.open,true)});
details.addEventListener('toggle',sync);
d.addEventListener('click',e=>{if(e.target.closest?.('#vhs-bar button[data-prod-factory-collapse]'))setOpen(false,true)},true);
window.addEventListener('pageshow',e=>{if(e.persisted)setOpen(storedOpen())});
new MutationObserver(t).observe(d.documentElement,{attributes:true,attributeFilter:['lang']});
t();sync();
})();
