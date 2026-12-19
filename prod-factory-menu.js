(() => {
'use strict';
const host=document.getElementById('prod-factory-menu');if(!host||host.shadowRoot)return;document.getElementById("vhs-bar")?.after(host);host.dataset.noswipe="1";host.dataset.nobrick="1";
const SOURCE='https://saintdou-weng.github.io/ac-admin/apps/world/island1.html';
const items=[
 ['overview','總覽＋報告','Overview','ទិដ្ឋភាព','front-annex',6],
 ['orders','訂單與交期','Orders','ការបញ្ជាទិញ','main-rooms',8],
 ['plan','排單／產能','Planning','ផែនការ','extension-north',7],
 ['output','生產實績','Production','ផលិតកម្ម','main-work-upper',6],
 ['style','款式／IE','Styles / IE','ម៉ូដ','extension-rooms',7],
 ['fabric','布料／副料','Materials','ក្រណាត់','main-north',7],
 ['ship','成品與出貨','Shipping','ដឹកជញ្ជូន','front-service',7],
 ['parts','零件','Parts','គ្រឿងបន្លាស់','mid-small',6],
 ['tools','機台與器具','Equipment','ឧបករណ៍','extension-long',5],
 ['erp','ERP','ERP','ERP','west-annex',7]
];
const links=new Map([...document.querySelectorAll('#hub8 a[href]')].map(a=>[new URL(a.href).hash.slice(1)||(/PSJERP/i.test(a.href)?'erp':''),a.href]));
const active=items.filter(x=>links.has(x[0]));
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>
:host{display:block;margin:12px 16px;font-family:inherit;color:#14334a}*{box-sizing:border-box}details{border:1px solid #9bb5c4;border-radius:16px;overflow:hidden;background:#eff6f9}summary{background:linear-gradient(110deg,#14384d,#235d75);color:white;padding:15px 16px;font-size:16px;font-weight:750;cursor:pointer;list-style:none;display:flex;justify-content:space-between;align-items:center}summary::-webkit-details-marker{display:none}summary:after{content:'⌄';font-size:22px}details[open] summary:after{content:'⌃'}button,a{font:inherit;font-weight:650;touch-action:manipulation}button{border:1px solid #b8cbd5;border-radius:10px;background:#fff;color:#153e56;padding:9px 10px;cursor:pointer;min-height:44px}button[aria-pressed=true]{background:#1c6478;color:white;border-color:#1c6478}.bar{display:flex;gap:6px;flex-wrap:wrap;padding:9px}.bar button{flex:1;white-space:nowrap;font-size:13px}.stage{position:relative;background:#dbe8e9;height:clamp(370px,65vh,660px);overflow:hidden}.stage iframe{border:0;height:100%;width:100%;display:block}.status{position:absolute;inset:0;display:grid;place-content:center;text-align:center;padding:22px;background:#dbe8e9;color:#153e56;z-index:2;gap:10px}.status[hidden]{display:none}.nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:6px;padding:10px}.nav a{display:grid;place-items:center;text-align:center;min-height:42px;border:1px solid #bdcdd8;border-radius:9px;background:#fff;color:#163a50;text-decoration:none;font-size:13px}.hint{font-size:12px;color:#496675;text-align:center;padding:0 10px 10px}.stage:fullscreen{height:100%;width:100%}
</style><details><summary>🏭 3D 西港廠區選單</summary><div class="bar"><button id="full" aria-pressed="true">完整廠房</button><button id="cut" aria-pressed="false">剖面內部</button><button id="markers" aria-pressed="true">選單標籤</button><button id="screen" aria-label="全螢幕">⛶</button></div><div class="stage"><div class="status">展開後載入原始世界鐵道廠區</div></div><div class="nav"></div><div class="hint">拖曳旋轉・雙指縮放・點選廠區標籤或下方選單</div></details>`;
const q=s=>root.querySelector(s),details=q('details'),stage=q('.stage'),status=q('.status');
let frame=null,loading=false,ready=false,cut=false,markers=true,token=crypto.randomUUID?crypto.randomUUID():String(Math.random());
const lang=()=>{const l=document.documentElement.lang||'';return /^en/i.test(l)?'en':/^km|^kh/i.test(l)?'km':'zh'};
const words={zh:['3D 西港廠區選單','完整廠房','剖面內部','選單標籤','模擬工作場景（非即時資料）・拖曳旋轉・雙指縮放','載入世界鐵道西港原始模型…','模型暫時無法載入，仍可使用下方選單','重試'],en:['3D Sihanoukville factory','Exterior','Cutaway','Menu labels','Simulated work scene (not live data) · Drag and pinch','Loading original World Railway factory…','Factory is unavailable. Menu links remain usable.','Retry'],km:['រោងចក្រ 3D ក្រុងព្រះសីហនុ','ខាងក្រៅ','ខាងក្នុង','ស្លាកម៉ឺនុយ','អូសដើម្បីបង្វិល · ប៉ះស្លាកម៉ឺនុយ','កំពុងផ្ទុករោងចក្រ…','មិនអាចផ្ទុករោងចក្រ។ ប្រើម៉ឺនុយខាងក្រោម','ម្ដងទៀត']};
function refresh(){let l=lang(),w=words[l];q('summary').textContent='🏭 '+w[0];q('#full').textContent=w[1];q('#cut').textContent=w[2];q('#markers').textContent=w[3];q('.hint').textContent=w[4];for(const a of q('.nav').children)a.textContent=active.find(x=>x[0]===a.dataset.key)[l==='en'?2:l==='km'?3:1];send('language',l)}
for(const a of active){const el=document.createElement('a');el.href=links.get(a[0]);el.dataset.key=a[0];q('.nav').append(el)}
function send(type,value){frame?.contentWindow?.postMessage({token,type,value},'*')}
function childBridge(token,items){
 let pane,buttons=[],lang='zh',visible=true,started=false;
 function send(type,value){parent.postMessage({token,type,value},'*')}
 function setView(cut){const iso=document.querySelector('[data-view="iso"]');if(iso)iso.click();const roof=document.getElementById('roofCheck'),walls=document.getElementById('wallCheck');if(roof){roof.checked=!cut;roof.dispatchEvent(new Event('change'))}if(walls){walls.checked=!cut;walls.dispatchEvent(new Event('change'))}}
 addEventListener('message',e=>{if(e.source!==parent||e.data?.token!==token)return;const {type,value}=e.data;if(type==='view')setView(value);if(type==='markers'){visible=value;if(pane)pane.style.display=visible?'':'none'}if(type==='language'){lang=value;try{setLanguage(lang)}catch{}for(let i=0;i<buttons.length;i++)buttons[i].textContent=items[i][lang==='en'?2:lang==='km'?3:1]}});
 window.__prodSpatial=(camera,zones,X,Z)=>{
  if(!started){
   const vp=document.getElementById('viewport');if(!vp)return;
   const style=document.createElement('style');style.textContent='html,body,main,#viewport{width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;overflow:hidden!important}body>header,body>nav,main>aside,main>section:not(#viewport),#viewport .viewer-toolbar,#viewport .viewer-footer,#viewport .life-dock,#viewport .view-controls{display:none!important}main{display:block!important}#viewport{position:relative!important;inset:0!important;border:0!important;border-radius:0!important}#canvasHost{position:absolute!important;inset:0!important}.prod-spatial{position:absolute;inset:0;pointer-events:none;z-index:90;overflow:hidden}.prod-spatial button{position:absolute;transform:translate(-50%,-50%);font:600 10px system-ui,sans-serif;color:#fff;background:#17465de8;border:1px solid #c5edf0;border-radius:7px;padding:5px 6px;min-height:28px;white-space:nowrap;box-shadow:0 2px 5px #1237;pointer-events:auto;cursor:pointer}';document.head.append(style);
   pane=document.createElement('div');pane.className='prod-spatial';vp.append(pane);
   for(const it of items){const b=document.createElement('button');b.type='button';b.textContent=it[1];b.onclick=e=>{e.stopPropagation();send('navigate',it[0])};b.onpointerdown=e=>e.stopPropagation();pane.append(b);buttons.push(b)}
   started=true;try{window.FactoryLife?.setTime('2026-12-18',570)}catch{}send('ready',true);
  }
  if(!visible)return;
  const w=pane.clientWidth,h=pane.clientHeight,occupied=[];
  for(let i=0;i<items.length;i++){
   const it=items[i],z=zones.find(z=>z.id===it[4]),b=buttons[i];if(!z){b.hidden=true;continue}
   const p=new window.THREE.Vector3(X(z.x),it[5],Z(z.z)).project(camera);
   let x=(p.x+1)*w/2,y=(1-p.y)*h/2;
   if(p.z>1||x<0||x>w||y<0||y>h){b.hidden=true;continue}
   x=Math.min(w-38,Math.max(38,x));y=Math.min(h-18,Math.max(18,y));
   while(occupied.some(v=>Math.abs(v[0]-x)<75&&Math.abs(v[1]-y)<25)&&y<h-35)y+=26;
   occupied.push([x,y]);b.hidden=false;b.style.left=x+'px';b.style.top=y+'px';
  }
 };
}
function error(){loading=false;ready=false;frame?.remove();frame=null;status.hidden=false;status.textContent=words[lang()][6];const b=document.createElement('button');b.textContent=words[lang()][7];b.onclick=load;status.append(b)}
async function load(){if(frame||loading)return;loading=true;status.hidden=false;status.textContent=words[lang()][5];try{
 const resp=await fetch(SOURCE,{credentials:'omit'});if(!resp.ok)throw Error('Source unavailable');
 const raw=await resp.text();const m=raw.match(/<script\s+id="vrtFactoryOffline"[^>]*>([\s\S]*?)<\/script>/);if(!m)throw Error('Original model not found');
 const bytes=Uint8Array.from(atob(m[1].trim()),c=>c.charCodeAt(0));
 let html=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
 const hook='arrangeLabels();renderer.render(scene,camera);';if(!html.includes(hook))throw Error('Model format changed');
 html=html.replace(hook,hook+'window.__prodSpatial?.(camera,zones,X,Z);');
 html=html.replace('function frame(time){if(!isReady)return;','function frame(time){if(!isReady)return;if(window.__prodLastFrame&&time-window.__prodLastFrame<50){requestAnimationFrame(frame);return;}window.__prodLastFrame=time;');
 html=html.replace(`let hq=true;try{hq=localStorage.getItem('vrt-visual-hq')!=='off';}catch(_){}`,'let hq=false;').replace('Math.min(window.devicePixelRatio||1,1.7)','1').replace('renderer.shadowMap.enabled=true','renderer.shadowMap.enabled=false').replace("orbit.theta=mode==='top'?0:.43;orbit.phi=mode==='top'?.001:.71","orbit.theta=mode==='top'?0:.18;orbit.phi=mode==='top'?.001:.50").replace('Math.abs(p.x)>.88||Math.abs(p.y)>.72','Math.abs(p.x)>.94||Math.abs(p.y)>.90');
 const csp=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; worker-src blob:; connect-src 'none'">`;
 const bridge='<script>('+childBridge.toString()+')('+JSON.stringify(token)+','+JSON.stringify(active)+');<\/script>';
 html=html.replace('<head>','<head>'+csp+bridge);
 frame=document.createElement('iframe');frame.title='VRT factory 3D';frame.setAttribute('sandbox','allow-scripts');frame.srcdoc=html;stage.prepend(frame);
 setTimeout(()=>{if(frame&&!ready)error()},45000);
 }catch(e){console.warn('PROD factory:',e.message);error()}finally{loading=false}}
 addEventListener('message',e=>{if(e.source!==frame?.contentWindow||e.data?.token!==token)return;const {type,value}=e.data;if(type==='ready'){ready=true;status.hidden=true;send('view',cut);send('markers',markers);refresh();frame.contentWindow.postMessage({type:'vrt-space-visibility',active:details.open&&!document.hidden},'*')}if(type==='navigate'&&links.has(value))location.href=links.get(value)});
 function view(v){cut=v;q('#full').setAttribute('aria-pressed',String(!v));q('#cut').setAttribute('aria-pressed',String(v));send('view',v)}q('#full').onclick=()=>view(false);q('#cut').onclick=()=>view(true);q('#markers').onclick=()=>{markers=!markers;q('#markers').setAttribute('aria-pressed',String(markers));send('markers',markers)};q('#screen').onclick=()=>document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen?.().catch(()=>{});
 function visibility(){frame?.contentWindow?.postMessage({type:'vrt-space-visibility',active:details.open&&!document.hidden},'*')}details.addEventListener('toggle',()=>{try{localStorage.setItem('prod_factory_menu_open',details.open?'1':'0')}catch(_){}if(details.open)load();visibility()});try{if(localStorage.getItem('prod_factory_menu_open')==='1')details.open=true}catch(_){}document.addEventListener('visibilitychange',visibility);
 new MutationObserver(refresh).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});refresh();
})();
