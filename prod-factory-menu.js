/* PROD 3D menu: open the existing VRT factory on demand; no drawing or game on this page. */
(() => {
'use strict';
const d=document,host=d.getElementById('prod-factory-menu');
if(!host||host.shadowRoot)return;
d.getElementById('vhs-bar')?.after(host);
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>
:host{display:block;margin:12px 16px;color:#16384c}details{border:1px solid #9bb5c4;border-radius:14px;background:#f3f8fa;overflow:hidden}
summary{cursor:pointer;padding:14px 16px;font-weight:800;color:#fff;background:#194e60}
p{margin:10px 12px;font-size:13px}.nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,118px),1fr));gap:6px;padding:10px}
a{display:block;color:#12394e;background:#fff;border:1px solid #b8ced8;border-radius:9px;padding:10px;text-decoration:none;font-weight:650;text-align:center}
a:focus-visible,summary:focus-visible{outline:3px solid #d29000;outline-offset:-3px}.factory{margin:12px}
</style><details><summary></summary><a class="factory" target="_blank" rel="noopener noreferrer" href="https://saintdou-weng.github.io/ac-admin/apps/world/island1.html?visit=factory515"></a><p></p><nav class="nav"></nav></details>`;
const q=s=>root.querySelector(s);
const details=q('details'),key='prod_factory_menu_open';
const items=[['overview','總覽＋報告','Overview','ទិដ្ឋភាព'],['orders','訂單與交期','Orders','ការបញ្ជាទិញ'],['plan','排單／產能','Planning','ផែនការ'],['output','生產實績','Production','ផលិតកម្ម'],['style','款式／IE','Styles / IE','ម៉ូដ'],['fabric','布料／副料','Materials','ក្រណាត់'],['ship','成品與出貨','Shipping','ដឹកជញ្ជូន'],['parts','零件','Parts','គ្រឿងបន្លាស់'],['tools','機台與器具','Equipment','ឧបករណ៍'],['erp','ERP','ERP','ERP']];
const links=new Map([...d.querySelectorAll('#hub8 a[href]')].map(a=>[new URL(a.href).hash.slice(1)||(/PSJERP/i.test(a.href)?'erp':''),a.href]));
const nav=[];
for(const [k,...names] of items){if(!links.has(k))continue;const a=d.createElement('a');a.href=links.get(k);q('nav').append(a);nav.push([a,names]);}
const t=()=>{const l=d.documentElement.lang||'',i=/^en/i.test(l)?1:/^(km|kh)/i.test(l)?2:0;
q('summary').textContent=['🏭 3D 西港工廠與生產選單','🏭 Sihanoukville factory and PROD menu','🏭 រោងចក្រ 3D និងម៉ឺនុយ'][i];
q('.factory').textContent=['開啟既有西港工廠 3D・訪客站 ↗','Open existing factory 3D · visitor station ↗','បើករោងចក្រ 3D ↗'][i];
q('p').textContent=['在新分頁開啟；PROD 首頁不載入廠區模型。','Opens in a new tab; no factory scene loads on the PROD homepage.','បើកក្នុងផ្ទាំងថ្មី'][i];
for(const [a,n] of nav)a.textContent=n[i];};
try{details.open=localStorage.getItem(key)==='1'}catch(_){}
q('summary').addEventListener('click',e=>{e.preventDefault();details.open=!details.open;try{localStorage.setItem(key,details.open?'1':'0')}catch(_){}});
d.addEventListener('click',e=>{const b=e.target.closest?.('button');if(b?.closest('#vhs-bar')&&/^(全部收起|Collapse all|បិទទាំងអស់)$/.test((b.textContent||'').trim()))details.open=false},true);
new MutationObserver(t).observe(d.documentElement,{attributes:true,attributeFilter:['lang']});
t();
})();
