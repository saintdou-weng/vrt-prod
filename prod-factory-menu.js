/* PROD planet menu — original local miniature worlds. No world railway iframe, external assets or business data writes. */
(()=>{
'use strict';
const d=document,host=d.getElementById('prod-factory-menu');if(!host||host.shadowRoot)return;
Object.assign(host.dataset,{fx:'off',vt:'off',noswipe:'1',nobrick:'1'});
d.getElementById('vhs-bar')?.after(host);
const root=host.attachShadow({mode:'open'}),q=s=>root.querySelector(s);
const items=[
 ['overview','總覽＋報告','Overview & reports','ទិដ្ឋភាព','#557ad8','#66cde9','#9fe1bc','指揮中心','Command world'],
 ['orders','訂單與交期','Orders & delivery','ការបញ្ជាទិញ','#a651b9','#e3a6de','#eab5a0','商務配送','Trade world'],
 ['plan','排單／產能','Planning & capacity','ផែនការ','#238da8','#7fe4e0','#8bd0b4','排程園區','Planning world'],
 ['output','生產實績','Production','ផលិតកម្ម','#227cce','#5abef5','#83bf9c','微縮工廠','Factory world'],
 ['style','款式／IE','Styles & IE','ម៉ូដ / IE','#b36eb0','#ffbdcf','#ded3e3','設計研發','Design world'],
 ['fabric','布料／副料','Fabric & materials','ក្រណាត់','#3d9d68','#b5e587','#71b58f','布料倉儲','Materials world'],
 ['ship','成品與出貨','Finished goods & shipping','ដឹកជញ្ជូន','#126eb4','#42cef0','#d7bc87','海港物流','Harbour world'],
 ['parts','零件','Spare parts','គ្រឿងបន្លាស់','#a45b3d','#ffbd70','#b7b9c0','維修工業','Workshop world'],
 ['tools','機台與器具','Machines & tools','ឧបករណ៍','#477b91','#a5dae6','#b7c2ca','機械科技','Equipment world'],
 ['erp','ERP','ERP','ERP','#6765c4','#bac1ff','#aac7e3','雲端資訊','Data world']
];
const planetDesign={
 overview:{shape:'sphere',zh:'臺北101・南山廣場・陶朱隱園',en:'Taipei 101 · Nanshan Plaza · Twisted tower',models:['tower101','nanshan','twist','sky']},
 orders:{shape:'bean',zh:'圓山大飯店・BELLAVITA・西門紅樓',en:'Grand Hotel · Bellavita · Red House',models:['grandhotel','bellavita','redhouse','sogo']},
 plan:{shape:'diamond',zh:'臺北市政府・國際會議中心',en:'City Hall · Convention Center',models:['cityhall','conference','library','nanshan']},
 output:{shape:'square',zh:'南港展覽館・臺北車站',en:'Nangang Exhibition Center · Taipei Main Station',models:['exhibition','mainstation','nangang','cityhall']},
 style:{shape:'oval',zh:'北藝中心・臺北市立美術館',en:'Performing Arts Center · Fine Arts Museum',models:['performing','artmuseum','theatre','redhouse']},
 fabric:{shape:'bean2',zh:'故宮博物院・國父紀念館',en:'Palace Museum · Sun Yat-sen Memorial',models:['palacemuseum','sunhall','temple','museum']},
 ship:{shape:'rectangle',zh:'南港車站・松山車站・微縮港灣',en:'Nangang Station · Songshan Station · Harbor',models:['nangang','songshan','terminal','mainstation']},
 parts:{shape:'diamond2',zh:'中正紀念堂・臺北府城北門',en:'Chiang Kai-shek Memorial · North Gate',models:['memorial','northgate','redhouse','museum']},
 tools:{shape:'hex',zh:'臺北大巨蛋・科教館・天文館',en:'Taipei Dome · Science Center · Astronomical Museum',models:['taipeidome','science','observatory','stadium']},
 erp:{shape:'capsule',zh:'臺北天空塔・富邦A25・華南銀行總行',en:'Taipei Sky Tower · Fubon A25 · Huanan Bank',models:['sky','fubon','bank','tower101']}
};
const shapeLabels={sphere:['圓形','Sphere'],bean:['豆形','Bean'],bean2:['彎豆形','Curved bean'],diamond:['圓潤菱形','Rounded diamond'],diamond2:['晶石菱形','Crystal diamond'],square:['圓角方形','Rounded square'],rectangle:['圓角長方形','Rounded rectangle'],oval:['橢圓形','Oval'],hex:['圓角六邊形','Rounded hexagon'],capsule:['圓潤膠囊形','Capsule']};
const links=new Map([...d.querySelectorAll('#hub8 a[href]')].map(a=>[new URL(a.href).hash.slice(1)||(/PSJERP/i.test(a.href)?'erp':''),a.href]));
const worlds=items.filter(x=>links.has(x[0]));if(!worlds.length)return;
const lang=()=>/^en/i.test(d.documentElement.lang)?1:/^(km|kh)/i.test(d.documentElement.lang)?2:0, T=(a,b,c)=>[a,b,c][lang()],name=w=>w[1+lang()];
const key='prod_factory_menu_open',pickKey='prod_planet_selection_v2',spinKey='prod_planet_spin_v2';
const read=(k,v)=>{try{return localStorage.getItem(k)??v}catch{return v}},write=(k,v)=>{try{localStorage.setItem(k,String(v))}catch{}};
let chosen=Math.max(0,worlds.findIndex(w=>w[0]===read(pickKey,'output'))),yaw=-.15,pitch=.10,zoom=1,auto=read(spinKey,'1')==='1',last=0,lastInput=performance.now(),holdUntil=0,frame=0,visible=true,dirty=true,dead=false;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),PI=Math.PI;
const esc=v=>String(v).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
root.innerHTML=`<style>
:host{display:block;margin:8px 16px;color:#edf5ff;min-width:0;font:600 14px/1.4 system-ui,-apple-system,sans-serif}
*{box-sizing:border-box}[hidden]{display:none!important}button,a{font:inherit;cursor:pointer;touch-action:manipulation}button:focus-visible,a:focus-visible,canvas:focus-visible{outline:2px solid #c6edff;outline-offset:2px}
details{border:1px solid #4b627c;border-radius:15px;overflow:hidden;background:#101a2d;box-shadow:0 5px 16px #0003}
summary{cursor:pointer;min-height:43px;padding:9px 13px;color:#e9f9ff;background:linear-gradient(115deg,#153449,#203452 65%,#343155);display:flex;align-items:center;justify-content:space-between;gap:8px;list-style:none;font-weight:800}
summary::-webkit-details-marker{display:none}.state{font-size:12px;white-space:nowrap;color:#d4e8f4}
.shell{position:relative;background:#10192b;overflow:hidden}.space{height:clamp(340px,43vw,505px);position:relative;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse at 23% 28%,#236f8d70,transparent 42%),radial-gradient(ellipse at 75% 27%,#92539855,transparent 48%),radial-gradient(ellipse at 50% 78%,#12547c66,transparent 42%),#050b1b;touch-action:none}
.space:before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.9;background-image:radial-gradient(circle,#fff8 0 1px,transparent 1.4px),radial-gradient(circle,#c2eaff90 0 .7px,transparent 1.1px),radial-gradient(circle,#eaceff80 0 1px,transparent 1.3px);background-size:73px 91px,43px 57px,127px 113px;background-position:3px 9px,18px 33px,37px 70px}
:host-context(html.vrt-inv) .space,:host-context(html.vrt-inv) .planet .mini{filter:invert(1) hue-rotate(180deg)}
.space canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}.space canvas:active{cursor:grabbing}.topline{position:absolute;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center;gap:8px;pointer-events:none;color:#deedff;text-shadow:0 2px 7px #000}.topline strong{font-size:12px;color:#a4dfff;letter-spacing:.13em}.topline span{font-variant-numeric:tabular-nums;font-size:12px}
.arrow{position:absolute;top:50%;transform:translateY(-50%);border:1px solid #bfdfff45;border-radius:50%;height:42px;width:42px;padding:0;background:#122943ad;color:#e9fbff;font-size:28px;box-shadow:0 3px 10px #0006;display:grid;place-content:center;z-index:2}
.arrow.prev{left:10px}.arrow.next{right:10px}.arrow:active{background:#457b9d}
.caption{position:absolute;bottom:8px;left:52px;right:52px;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;text-shadow:0 2px 7px #000,0 0 16px #000}.caption b{color:#fff;font-size:clamp(18px,3vw,26px);line-height:1.2;letter-spacing:.02em}.caption small{color:#c6e4f4;font-weight:600;font-size:11px;line-height:1.2;max-width:100%;text-wrap:balance}
.tools{display:flex;align-items:center;justify-content:center;gap:6px;padding:8px;background:#13243a;border-top:1px solid #45637b55;flex-wrap:wrap}
.tools button,.tools a{border:1px solid #466884;background:#1e374f;color:#f4fbff;border-radius:9px;padding:7px 10px;min-height:38px;white-space:nowrap;font-size:13px;text-decoration:none;text-align:center}
.tools button[aria-pressed=true]{background:#235f72;border-color:#7dcbd5}.tools output{font-size:11px;color:#c5dae9;font-variant-numeric:tabular-nums}.tools .enter{min-width:125px;background:linear-gradient(135deg,#25708c,#3e72aa);border-color:#95d6e7;font-weight:800}.tools .enter:active{filter:brightness(1.2)}
.planets{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:4px;padding:10px 8px 12px;border-top:1px solid #40567288;background:linear-gradient(#15273c,#0e192b)}
.planet{display:flex;flex-direction:column;gap:3px;align-items:center;justify-content:start;background:transparent;border:1px solid transparent;border-radius:11px;min-width:0;color:#dcecff;padding:4px 2px 6px;font-size:12px;text-align:center;line-height:1.2}.planet:hover{background:#233b55}.planet[aria-pressed=true]{border-color:#99ddef;background:#2a4f6a;box-shadow:inset 0 0 12px #5bb4cf55}.planet .mini{position:relative;width:clamp(33px,5.8vw,64px);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 29% 24%,#fff9 0%,var(--lite) 15%,var(--body) 43%,#14223d 93%);box-shadow:inset -4px -5px 8px #0005,0 2px 9px #0007;overflow:visible}.planet .mini:after{content:"";position:absolute;height:20%;width:83%;left:8%;top:43%;border:1px solid #cfeaff99;border-radius:50%;transform:rotate(-23deg)}.planet .mini img{position:absolute;inset:-13%;width:126%;height:126%;object-fit:contain}.planet .mini.rendered{background:none;box-shadow:none}.planet .mini.rendered:after{display:none}.planet label{cursor:pointer;overflow-wrap:anywhere;max-width:100%}
.hint{padding:5px 10px 8px;color:#b5c8db;text-align:center;font-size:11px;line-height:1.35;background:#0e192b}
.shell.full{position:fixed;inset:0;z-index:2147483000;overflow:auto;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);background:#0b1727}.shell.full .space{height:clamp(300px,67svh,900px)}.full .tools{position:sticky;bottom:0;z-index:3}
@media(max-width:700px){:host{margin:7px 6px}.space{height:clamp(320px,92vw,445px)}.planets{grid-template-columns:repeat(5,minmax(0,1fr));padding:6px 5px;gap:3px}.planet .mini{width:45px}.planet{font-size:11px;padding:3px 1px}.tools{gap:4px;padding:6px}.tools button,.tools a{padding:6px 8px;min-height:36px;font-size:12px}.arrow{width:35px;height:35px;font-size:24px}.arrow.prev{left:5px}.arrow.next{right:5px}.caption{bottom:7px}.shell.full .space{height:60svh}}
@media(prefers-reduced-motion:reduce){.planet{transition:none}}
</style><details><summary><span class="title"></span><span class="state"></span></summary><div class="shell"><div class="space" data-noswipe="1"><canvas tabindex="0" aria-label="3D planet navigation" data-noswipe="1"></canvas><div class="topline"><strong>PROD · PLANET WORLDS</strong><span class="index"></span></div><button class="arrow prev" type="button" aria-label="Previous planet">‹</button><button class="arrow next" type="button" aria-label="Next planet">›</button><div class="caption"><b></b><small></small></div></div><div class="tools"><button data-a="spin"></button><button data-a="minus" aria-label="Zoom out">−</button><output>100%</output><button data-a="plus" aria-label="Zoom in">＋</button><button data-a="reset"></button><button data-a="full" aria-label="Fullscreen">⛶</button><a class="enter"></a></div><div class="planets"></div><div class="hint"></div></div></details>`;
const details=q('details'),shell=q('.shell'),canvas=q('canvas'),buttons=[];
for(let i=0;i<worlds.length;i++){const w=worlds[i],b=d.createElement('button');b.type='button';b.className='planet';b.style.setProperty('--body',w[4]);b.style.setProperty('--lite',w[5]);b.innerHTML='<span class="mini" aria-hidden="true"></span><label></label>';b.onclick=()=>select(i);q('.planets').append(b);buttons.push(b)}
const colors=h=>{let v=parseInt(h.replace('#',''),16);return[(v>>16&255)/255,(v>>8&255)/255,(v&255)/255]};
const mix=(a,b,t)=>a.map((n,i)=>n*(1-t)+b[i]*t),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(Math.hypot(...a)||1));
const WHITE='#e3ecf0',DARK='#374e62',METAL='#8ba8b7',GLASS='#75b8db',GREEN='#70b879',GOLD='#e9c58b',ROAD='#647686',R=1.15;
function bodySurface(n,kind){
 const [x,y,z]=n;let p=2,k=1,ax=1,ay=1,az=1;
 if(kind==='diamond'||kind==='diamond2'){p=kind==='diamond'?1.36:1.52;k=1.05;ay=1.06;az=.94}
 else if(kind==='square'||kind==='rectangle'){p=kind==='square'?3.9:3.5;k=.91;ax=kind==='rectangle'?1.12:1;ay=kind==='rectangle'?.82:.97;az=.93}
 else if(kind==='oval'){ax=1.14;ay=.87;az=.92}
 else if(kind==='capsule'){p=2.8;k=.93;ax=.86;ay=1.17;az=.90}
 else if(kind==='hex'){p=2.55;k=.94;let th=Math.atan2(y,x);k*=1+.062*Math.cos(6*th)*(1-z*z);ay=.99;az=.92}
 else if(kind==='bean'||kind==='bean2'){
  const sign=kind==='bean'?1:-1,u=x*sign,indent=.29*Math.exp(-y*y/.115)*Math.max(0,u),bend=.24*(y*y-.14);
  return [R*(u*1.00+bend-indent)*sign,R*y*.97,R*z*.88]
 }
 const f=R*k/Math.pow(Math.pow(Math.abs(x),p)+Math.pow(Math.abs(y),p)+Math.pow(Math.abs(z),p),1/p);
 return [x*f*ax,y*f*ay,z*f*az]
}
function bodyNormal(u,kind){
 if(kind==='sphere')return u;
 const t=unit(cross(Math.abs(u[1])>.92?[1,0,0]:[0,1,0],u)),b=unit(cross(u,t)),eps=.002;
 const pt=bodySurface(unit(add(u,mul(t,eps))),kind),mt=bodySurface(unit(add(u,mul(t,-eps))),kind),pb=bodySurface(unit(add(u,mul(b,eps))),kind),mb=bodySurface(unit(add(u,mul(b,-eps))),kind);
 let n=unit(cross(add(pt,mul(mt,-1)),add(pb,mul(mb,-1))));if(n[0]*u[0]+n[1]*u[1]+n[2]*u[2]<0)n=mul(n,-1);return n
}
function warpWorld(p,kind){if(kind==='sphere')return p;let l=Math.hypot(...p);if(l<.001)return p;let u=mul(p,1/l),q=bodySurface(u,kind);return add(q,mul(u,l-R))}
function build(w,low=false){
 let a=[],basis=null,origin=null,basisScale=1,modelState=null,seed=worlds.indexOf(w)+41,design=planetDesign[w[0]],shape=design?.shape||'sphere';
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const C=h=>typeof h==='string'?colors(h):h;
 function V(p,n,c,m){if(modelState){let [ox,oz,S,cs,sn]=modelState,x=p[0]*S,z=p[2]*S;p=[ox+x*cs+z*sn,.09+(p[1]-.09)*S,oz-x*sn+z*cs];n=[n[0]*cs+n[2]*sn,n[1],-n[0]*sn+n[2]*cs]}if(basis){let x=p[0]*basisScale,z=p[2]*basisScale,y=p[1]*basisScale+Math.sqrt(Math.max(.35,R*R-x*x-z*z))-R;p=add(origin,add(add(mul(basis[0],x),mul(basis[1],y)),mul(basis[2],z)));n=add(add(mul(basis[0],n[0]),mul(basis[1],n[1])),mul(basis[2],n[2]))}if(shape!=='sphere'){if(m>=.94)n=bodyNormal(unit(p),shape);p=warpWorld(p,shape)}a.push(...p,...n,...c,m)}
 function placeModel(x,z,S,angle,fn){modelState=[x,z,S,Math.cos(angle),Math.sin(angle)];fn();modelState=null}
 function tri(p,q,r,c,m=.35,n){let N=n||unit(cross(q.map((x,i)=>x-p[i]),r.map((x,i)=>x-p[i])));for(let v of [p,q,r])V(v,N,C(c),m)}
 function quad(p,q,r,s,c,m,n){tri(p,q,r,c,m,n);tri(p,r,s,c,m,n)}
 function box(x,y,z,sx,sy,sz,c,m=.30,ry=0){let p=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(([u,v,w])=>{let X=u*sx/2,Z=w*sz/2;return[x+X*Math.cos(ry)+Z*Math.sin(ry),y+v*sy/2,z-X*Math.sin(ry)+Z*Math.cos(ry)]});for(let f of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]])quad(...f.map(i=>p[i]),c,m)}
 function roundedBox(x,y,z,sx,sy,sz,col,m=.36,r=.018,n=4,ry=0){
  if(Math.min(sx,sy,sz)<.012||(low&&Math.min(sx,sy,sz)<.028))return box(x,y,z,sx,sy,sz,col,m,ry);if(low)n=Math.min(n,2);
  const hx=sx/2,hz=sz/2,hy=sy/2,rad=Math.max(.001,Math.min(r,hx*.82,hz*.82)),be=Math.max(.001,Math.min(rad*.7,hy*.45));
  const rings=[[-hy,be,-.72],[-hy+be,0,-.24],[hy-be,0,.24],[hy,be,.72]],pts=[];
  const cr=Math.cos(ry),sr=Math.sin(ry),P=(u,v,w)=>[x+u*cr+w*sr,y+v,z-u*sr+w*cr],N=(u,v,w)=>unit([u*cr+w*sr,v,-u*sr+w*cr]),color=C(col);
  for(const [dy,inset,ny] of rings){let ring=[];for(let q=0;q<4;q++)for(let j=0;j<=n;j++){let th=(q+j/n)*PI/2,ux=Math.cos(th),uz=Math.sin(th),cx=q===0||q===3?hx-rad:-hx+rad,cz=q===0||q===1?hz-rad:-hz+rad;ring.push({p:P(cx+ux*(rad-inset),dy,cz+uz*(rad-inset)),n:N(ux,ny,uz)})}pts.push(ring)}
  let count=pts[0].length;
  for(let k=0;k<3;k++)for(let j=0;j<count;j++){let a=pts[k][j],b=pts[k][(j+1)%count],c=pts[k+1][(j+1)%count],d0=pts[k+1][j];for(let v of [a,b,c,a,c,d0])V(v.p,v.n,color,m)}
  for(let j=0;j<count;j++){let a=pts[3][j],b=pts[3][(j+1)%count];tri(P(0,hy,0),b.p,a.p,col,m,[0,1,0]);let e=pts[0][j],f=pts[0][(j+1)%count];tri(P(0,-hy,0),e.p,f.p,col,m,[0,-1,0])}
 }
 function barrelRoof(x,y,z,sx,sz,h,c){
  const N=low?10:18,coord=(i,zz)=>{let a=i*PI/N;return [x-Math.cos(a)*sx/2,y+Math.sin(a)*h,zz]},norm=i=>unit([-Math.cos(i*PI/N)/(sx/2),Math.sin(i*PI/N)/h,0]),f=z-sz/2,b=z+sz/2,col=C(c);
  for(let i=0;i<N;i++){let A=coord(i,f),B=coord(i+1,f),C1=coord(i+1,b),D=coord(i,b);for(let v of [[A,norm(i)],[B,norm(i+1)],[C1,norm(i+1)],[A,norm(i)],[C1,norm(i+1)],[D,norm(i)]])V(v[0],v[1],col,.5);tri([x,y,f],B,A,c,.35,[0,0,-1]);tri([x,y,b],D,C1,c,.35,[0,0,1])}
  for(let k of (low?[-.35,.35]:[-.43,0,.43])){let zz=z+k*sz,strip=mix(C(c),C('#e5f2f5'),.38);for(let i=0;i<N;i++){let v=[coord(i,zz-.003),coord(i+1,zz-.003),coord(i+1,zz+.003),coord(i,zz+.003)];for(let p of v)p[1]+=.003;quad(...v,strip,.4,norm(i))}}
 }
 function arcRoad(r,wid,start,end,cy=.093){
  let n=Math.max(12,Math.round((end-start)*13)),pos=(a,k,y=cy)=>[Math.cos(a)*k,y,Math.sin(a)*k];
  for(let i=0;i<n;i++){let a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n;quad(pos(a,r-wid/2),pos(b,r-wid/2),pos(b,r+wid/2),pos(a,r+wid/2),ROAD,.12,[0,1,0]);if(i%3===0){let u=a+(b-a)*.15,v=a+(b-a)*.85;quad(pos(u,r-.003,cy+.003),pos(v,r-.003,cy+.003),pos(v,r+.003,cy+.003),pos(u,r+.003,cy+.003),'#f0e6c6',.1,[0,1,0])}}
 }
 function fountain(x,z,s=.055){cyl(x,.100,z,s,.022,'#c8d7d9',.3,s,30);cyl(x,.114,z,s*.83,.009,'#4bafd0',.82,s*.83,30);cyl(x,.145,z,.007,.065,'#e6f2ed',.4,.004,12);sphere(x,.180,z,.011,.013,.011,'#e0f7ff',.62,10,8)}
 function shrub(x,z,s=.024){sphere(x,.115,z,s,s*.72,s,'#7cbf73',.18,12,8);sphere(x+s*.55,.11,z,s*.62,s*.53,s*.62,'#a6cf7d',.18,10,7)}
 function glassTower(x,z,rx,h,c='#b9dbe5'){cyl(x,.09+h/2,z,rx,h,c,.55,rx*.86,32);for(let j=.14;j<.09+h-.02;j+=.052)cyl(x,j,z,rx*(1-(j-.09)/h*.14)+.002,.009,'#6eadd1',.72,rx*(1-(j-.09)/h*.14)+.002,32);cyl(x,.10+h,z,rx*.89,.018,'#e3f1f2',.6,rx*.86,32);sphere(x,.115+h,z,rx*.53,.025,rx*.53,'#89bedc',.8,18,10)}
 function sphere(x,y,z,rx,ry,rz,c,m=.45,n=16,k=10,tint=null){
  if(low&&n<50){const r=Math.max(rx,ry,rz);n=Math.min(n,r<.025?6:r<.08?9:14);k=Math.min(k,r<.025?4:r<.08?6:9)}
  const point=(i,j)=>{let u=i*2*PI/n,v=j*PI/k,N=[Math.sin(v)*Math.cos(u),Math.cos(v),Math.sin(v)*Math.sin(u)];return{p:[x+N[0]*rx,y+N[1]*ry,z+N[2]*rz],n:unit([N[0]/rx,N[1]/ry,N[2]/rz])}};
  for(let j=0;j<k;j++)for(let i=0;i<n;i++){let A=point(i,j),B=point(i+1,j),D=point(i,j+1),E=point(i+1,j+1);for(let v of [A,D,B,B,D,E])V(v.p,v.n,tint?tint(v.n):C(c),m)}
 }
 function cyl(x,y,z,r,h,c,m=.3,top=r,n=18){if(low)n=Math.min(16,n);let bottom=y-h/2,up=y+h/2;
  for(let i=0;i<n;i++){let t=i*2*PI/n,s=(i+1)*2*PI/n,A=[x+Math.cos(t)*r,bottom,z+Math.sin(t)*r],B=[x+Math.cos(s)*r,bottom,z+Math.sin(s)*r],C1=[x+Math.cos(t)*top,up,z+Math.sin(t)*top],D=[x+Math.cos(s)*top,up,z+Math.sin(s)*top];let N1=unit([Math.cos(t),(r-top)/h,Math.sin(t)]),N2=unit([Math.cos(s),(r-top)/h,Math.sin(s)]);for(let v of [[A,N1],[C1,N1],[D,N2],[A,N1],[D,N2],[B,N2]])V(v[0],v[1],C(c),m);tri([x,up,z],D,C1,c,m,[0,1,0]);tri([x,bottom,z],A,B,c,m,[0,-1,0])}
 }
 function rod(p,q,r,c,m=.25){let v=q.map((x,i)=>x-p[i]),L=Math.hypot(...v);if(L<.0001)return;let N=unit(v),A=unit(cross(N,Math.abs(N[1])>.95?[1,0,0]:[0,1,0])),B=cross(N,A),pts=(p,i)=>add(p,add(mul(A,r*Math.cos(i*PI/4)),mul(B,r*Math.sin(i*PI/4))));for(let i=0;i<8;i++)quad(pts(p,i),pts(p,i+1),pts(q,i+1),pts(q,i),c,m)}
 function roof(x,y,z,sx,sz,h,c){let l=x-sx/2,r=x+sx/2,f=z-sz/2,b=z+sz/2;tri([l,y,f],[r,y,f],[x,y+h,f],c,.35);tri([l,y,b],[x,y+h,b],[r,y,b],c,.35);quad([l,y,f],[x,y+h,f],[x,y+h,b],[l,y,b],c,.35);quad([x,y+h,f],[r,y,f],[r,y,b],[x,y+h,b],c,.35)}
 function site(lat,lon,fn,scale=1){lat*=PI/180;lon*=PI/180;let N=[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)],X=[Math.cos(lon),0,-Math.sin(lon)],Z=cross(X,N);basis=[X,N,Z];basisScale=scale;origin=mul(N,R-.038);fn();basis=null;origin=null;basisScale=1}
 function pad(r,c,h=.075){
  const steps=low?30:56,levels=[[0,.083],[.69,.083],[.90,.073],[1,.041]],col=C(c);
  for(let i=0;i<steps;i++){let a=i*PI*2/steps,b=(i+1)*PI*2/steps;for(let k=0;k<levels.length-1;k++){let [r1,y1]=levels[k],[r2,y2]=levels[k+1],slope=(y1-y2)/Math.max(.00001,(r2-r1)*r),pt=(th,rr,y)=>[rr*r*Math.cos(th),y,rr*r*Math.sin(th)],N=(th,v)=>unit([Math.cos(th)*v,1,Math.sin(th)*v]),v1=k===0?0:slope*.55,v2=k===0?0:slope*.8;for(let v of [[pt(a,r1,y1),N(a,v1)],[pt(b,r1,y1),N(b,v1)],[pt(b,r2,y2),N(b,v2)],[pt(a,r1,y1),N(a,v1)],[pt(b,r2,y2),N(b,v2)],[pt(a,r2,y2),N(a,v2)]])V(v[0],v[1],mix(col,C('#96b58c'),k===2?.14:0),.12)}}
 }
 function tree(x,z,sc=1){cyl(x,.12,z,.018*sc,.13*sc,'#85664e',.1);sphere(x,.19*sc+.065,z,.052*sc,.073*sc,.052*sc,'#4a9b67',.14,16,11);sphere(x+.030*sc,.19*sc+.078,z,.042*sc,.045*sc,.040*sc,'#89c777',.17,15,9);sphere(x-.028*sc,.18*sc+.066,z-.023*sc,.034*sc,.039*sc,.033*sc,'#64af71',.1,12,8)}
 function fence(x,z,width){for(let i=0;i<=5;i++){let xx=x-width/2+i*width/5;box(xx,.12,z,.008,.085,.008,'#e3ecf0')}rod([x-width/2,.14,z],[x+width/2,.14,z],.006,'#e7eef2')}
 function road(x,z,sx,sz){box(x,.092,z,sx,.012,sz,ROAD,.15);for(let j=0;j<4;j++)box(x+(j-1.5)*sx/4,.101,z,sx*.1,.003,.008,'#f1ecc9')}
 function tower(x,z,sz,h,col=WHITE){roundedBox(x,.09+h/2,z,sz,h,sz,col,.42,.025,5);roundedBox(x,.09+h,z,sz*1.08,.018,sz*1.08,'#e0eff4',.4,.022,5);for(let j=.13;j<h-.018;j+=.053){roundedBox(x,.09+j,z+sz*.505,sz*.77,.029,.007,GLASS,.75,.003,3);roundedBox(x+sz*.505,.09+j,z,.007,.029,sz*.77,'#8ec9df',.75,.003,3)}roundedBox(x,.09+h+.026,z,sz*.38,.04,sz*.38,'#809fb5',.52,.012,4)}
 function solar(x,z){box(x,.135,z,.125,.014,.088,'#102d65',.82,.18);for(let i=-1;i<=1;i++)box(x+i*.034,.144,z,.003,.003,.082,'#b3d5e6');rod([x,.097,z],[x,.129,z],.008,METAL)}
 function crate(x,z,c=GOLD,h=.042){box(x,.095+h/2,z,.072,h,.056,c,.3);box(x,.095+h/2,z+.029,.055,.009,.004,'#a89775')}
 function warehouse(x,z,sx=.25,sz=.19,col=WHITE,roofc='#679bb9'){roundedBox(x,.16,z,sx,.14,sz,col,.35,.018,5);barrelRoof(x,.225,z,sx*1.06,sz*1.05,.050,roofc);roundedBox(x,.133,z+sz/2+.004,sx*.37,.074,.012,'#54758d',.52,.005,4);for(let j of [-.35,.35]){roundedBox(x+sx*j,.195,z+sz/2+.004,sx*.19,.031,.010,GLASS,.82,.004,3);box(x+sx*j,.195,z+sz/2+.010,.003,.025,.002,'#e3f2f1')}for(let j of [-.27,0,.27])roundedBox(x-sx*.505,.175,z+sz*j,.008,.032,sz*.21,GLASS,.65,.004,3);roundedBox(x,.093,z+sz*.69,sx*.83,.012,.058,'#a4b7be',.22,.006,4);roundedBox(x,.216,z+sz*.535,sx*.54,.012,.025,'#b4d8e3',.55,.006,4)}
 function factory(x,z){warehouse(x-.04,z-.02,.30,.20,'#f1eddc','#3b86ad');for(let j=0;j<3;j++){let xx=x-.13+j*.088;roundedBox(xx,.282,z-.045,.065,.023,.104,'#538ba4',.45,.007,3);roundedBox(xx,.297,z-.045,.052,.005,.082,'#2a638f',.82,.002,3)}cyl(x+.13,.245,z-.145,.023,.28,'#d6e0e3',.4,.017,24);cyl(x+.13,.385,z-.145,.026,.022,'#82a1ae',.55,.026,24);roundedBox(x+.17,.153,z+.036,.105,.13,.115,'#e0eceb',.46,.018,5);roundedBox(x+.17,.219,z+.036,.119,.016,.126,'#629cb4',.55,.012,4);for(let k=0;k<2;k++){roundedBox(x+.17,.132+k*.044,z+.095,.081,.026,.008,'#7ebbd3',.8,.003,3)}roundedBox(x-.155,.128,z+.082,.082,.077,.082,'#d9e7e3',.4,.012,4);barrelRoof(x-.155,.165,z+.082,.089,.089,.026,'#7da9b9');roundedBox(x+.04,.113,z+.112,.086,.022,.053,'#89b8c8',.4,.008,3);for(let xx of [x+.005,x+.075])rod([xx,.095,z+.111],[xx,.14,z+.111],.004,'#dfebe7');fountain(x+.23,z+.13,.028)}
 function truck(x,z,col='#e7c997'){roundedBox(x,.129,z,.100,.066,.057,col,.45,.012,4);roundedBox(x+.059,.121,z,.05,.051,.055,'#edf1ec',.4,.011,4);roundedBox(x+.074,.143,z+.026,.026,.021,.006,GLASS,.7,.003,3);for(let i of [-.025,.058])for(let j of [-.031,.031])sphere(x+i,.101,z+j,.017,.017,.009,DARK,.22,12,8);roundedBox(x+.083,.108,z,.007,.013,.045,'#99b5bf',.35,.003,3)}
 function roll(x,z,c){cyl(x,.125,z,.037,.075,c,.55,.037,16);cyl(x,.168,z,.017,.012,'#c6ad89',.4);cyl(x,.175,z,.008,.006,'#6f675f',.15)}
 function dome(x,z,s=.13){cyl(x,.106,z,s,.028,'#dfe9e9',.42);sphere(x,.122,z,s,s*.70,s,'#9dcfdb',.88,18,10);for(let i=0;i<8;i++){let th=i*PI/4;rod([x,.122+s*.70,z],[x+Math.cos(th)*s,.123,z+Math.sin(th)*s],.004,'#daedf0',.5)}}
 function gear(x,z,s=.09){cyl(x,.118,z,s,.050,'#9bb4c2',.76,s,20);for(let i=0;i<10;i++){let th=i*PI/5;box(x+Math.cos(th)*s,.118,z+Math.sin(th)*s,.033,.055,.030,'#c1d5dc',.78,-th)}cyl(x,.149,z,s*.34,.013,DARK,.5)}
 function crane(x,z){box(x,.12,z,.08,.06,.075,'#c4ac76');rod([x,.14,z],[x,.45,z],.012,'#e7c55c',.4);rod([x-.17,.445,z],[x+.16,.445,z],.012,'#f2cc69');rod([x,.32,z],[x+.13,.445,z],.008,'#dfb856');rod([x+.15,.45,z],[x+.15,.22,z],.004,'#334a5e');box(x+.15,.216,z,.025,.025,.025,'#d9ba68')}
 function boat(x,z,scale=1){const S=scale;roundedBox(x,.105,z,.125*S,.031*S,.245*S,'#edf3ef',.46,.035*S,5);roundedBox(x,.131,z,.10*S,.023*S,.208*S,'#8db2bd',.35,.028*S,5);for(let j=0;j<3;j++){let zz=z+(-.057+j*.051)*S;roundedBox(x,.161,zz,.084*S,.032*S,.045*S,['#e5a56f','#76adc0','#d9bb5d'][j],.36,.004,3)}roundedBox(x,.188,z+.082*S,.070*S,.066*S,.061*S,'#f5eee2',.42,.008,4);roundedBox(x,.203,z+.112*S,.055*S,.023*S,.007,'#5795b4',.8,.003,3)}
 function harbor(){pad(.36,'#72b9ce');roundedBox(-.14,.091,0,.31,.014,.48,'#d2d3bb',.30,.025,4);arcRoad(.26,.045,1.42,4.84);for(let i=0;i<3;i++)crate(-.18,-.14+i*.075,['#e8a27b','#70a6b1','#d4c56b'][i],.065);crane(-.005,-.02);boat(.18,.04,1);roundedBox(-.20,.13,.16,.080,.065,.10,'#e4f1e7',.3,.012,4);fence(-.14,-.205,.20);for(let j=0;j<3;j++)shrub(-.24,.10+j*.055,.022)}
 function robot(x,z){cyl(x,.115,z,.05,.05,METAL,.75);let p=[x,.16,z],q=[x-.025,.28,z],r=[x+.075,.33,z],s=[x+.12,.25,z];for(let pair of [[p,q],[q,r],[r,s]])rod(...pair,.025,'#f0b957',.52);for(let pt of [p,q,r,s])sphere(...pt,.027,.027,.027,DARK,.7,10,7);rod(s,[s[0]+.04,s[1]-.01,s[2]+.018],.009,METAL);rod(s,[s[0]+.04,s[1]-.01,s[2]-.018],.009,METAL)}
 // Original miniature architecture inspired by recognizable Taipei landmarks.
 function frustum(x,z,y,h,bx,bz,tx,tz,col,m=.42){let a=[[-bx/2,-bz/2],[bx/2,-bz/2],[bx/2,bz/2],[-bx/2,bz/2]],b=[[-tx/2,-tz/2],[tx/2,-tz/2],[tx/2,tz/2],[-tx/2,tz/2]],p=(q,Y)=>[x+q[0],Y,z+q[1]];for(let i=0;i<4;i++){let j=(i+1)%4,normal=unit([a[i][0]+a[j][0],(bx-tx)*.65,a[i][1]+a[j][1]]);quad(p(a[i],y),p(a[j],y),p(b[j],y+h),p(b[i],y+h),col,m,normal)}quad(p(b[0],y+h),p(b[3],y+h),p(b[2],y+h),p(b[1],y+h),col,m,[0,1,0])}
 function facade(x,z,y,sx,sy,sz,glass='#6ca5bc',rows=4,cols=4){
  const nr=low?Math.max(2,Math.ceil(rows*.68)):rows,nc=low?Math.max(2,Math.ceil(cols*.72)):cols;
  for(let r=0;r<nr;r++){let yy=y+sy*(r+.5)/nr;for(let j=0;j<nc;j++){let xx=x+sx*((j+.5)/nc-.5),zz=z+sz*((j+.5)/nc-.5);box(xx,yy,z+sz/2+.002,sx/nc*.68,sy/nr*.61,.004,glass,.73);box(x+sx/2+.002,yy,zz,.004,sy/nr*.61,sz/nc*.68,glass,.73);if(!low){box(xx,yy,z-sz/2-.002,sx/nc*.68,sy/nr*.59,.004,glass,.72);box(x-sx/2-.002,yy,zz,.004,sy/nr*.60,sz/nc*.68,glass,.72)}}}
 }
 function plinth(sx,sz,h=.035,col='#d9d9d0'){roundedBox(0,.09+h/2,0,sx,h,sz,col,.33,.012,4)}
 function stairs(x,z,w0,depth,steps=4,col='#e2e0d4'){for(let j=0;j<steps;j++)box(x,.09+.005*j,z-depth*j/steps,w0,.010*(j+1),depth/steps+.003,col,.27)}
 function roofTraditional(x,y,z,sx,sz,h,col,edge='#e3b24f'){
  const N=low?5:9,levels=[[1,1,0],[.86,.85,h*.23],[.61,.56,h*.58],[.22,.12,h]],C0=C(col);
  function rpoint(k,side,t){let [a,b,yy]=levels[k],xx,zz;if(side===0){xx=t*sx*a/2;zz=sz*b/2}else if(side===1){xx=sx*a/2;zz=-t*sz*b/2}else if(side===2){xx=-t*sx*a/2;zz=-sz*b/2}else{xx=-sx*a/2;zz=t*sz*b/2}return [x+xx,y+yy+Math.pow(Math.abs(t),3.4)*h*.25*(1-k/3),z+zz]}
  for(let k=0;k<3;k++)for(let side=0;side<4;side++)for(let j=0;j<N;j++){let t=-1+2*j/N,u=-1+2*(j+1)/N,sideN=side===0?[0,.9,1]:side===1?[1,.9,0]:side===2?[0,.9,-1]:[-1,.9,0],co=mix(C0,C('#fff0b7'),k===0?.12:.045);quad(rpoint(k,side,t),rpoint(k,side,u),rpoint(k+1,side,u),rpoint(k+1,side,t),co,.52,unit(sideN))}
  for(let side=0;side<4;side++)for(let j=0;j<N;j++){let t=-1+2*j/N,u=-1+2*(j+1)/N,a=rpoint(0,side,t),b=rpoint(0,side,u),aa=[a[0],a[1]-.009,a[2]],bb=[b[0],b[1]-.009,b[2]];quad(a,b,bb,aa,edge,.56)}
  roundedBox(x,y+h+.004,z,sx*.28,.010,.024,edge,.46,.003,2);
 }
 function colonnade(x,z,y,w0,depth,h,roofColor='#b73d38',n=6){
   roundedBox(x,y+h*.45,z,w0*.90,h*.90,depth*.87,'#ad5a42',.29,.011,3);
   for(let j=0;j<n;j++){let xx=x+w0*((j+.5)/n-.5);cyl(xx,y+h/2,z+depth*.48,.009,h,'#a74432',.35,.008,low?8:12);if(!low)cyl(xx,y+h/2,z-depth*.48,.008,h,'#a74432',.35,.007,10)}
   roofTraditional(x,y+h,z,w0*1.20,depth*1.30,h*.63,roofColor,'#e5b960')
 }
 function tier101(){plinth(.21,.18,.025,'#d1dcd7');roundedBox(0,.15,0,.118,.080,.119,'#507a7d',.5,.009,3);facade(0,0,.115,.114,.062,.115,'#a6d2d9',2,4);const count=8;for(let i=0;i<count;i++){let y=.19+i*.037,bb=.073-i*.002,tt=.103-i*.003;frustum(0,0,y,.034,bb,bb,tt,tt,i%2?'#438790':'#589ea3',.62);box(0,y+.034,0,tt*1.06,.006,tt*1.06,'#315c6b',.55);for(let q of [-.27,0,.27]){box(q*bb,y+.017,tt*.45,.004,.026,.004,'#b6d6d3',.65);box(tt*.45,y+.017,q*bb,.004,.026,.004,'#aaccd2',.65)}}roundedBox(0,.499,0,.058,.041,.057,'#3e777f',.63,.006,3);cyl(0,.544,0,.009,.065,'#b4d7d6',.55,.003,10);sphere(0,.581,0,.004,.004,.004,'#f0df8c',.55,8,5)}
 function skyscraper(col='#7495ac',h=.38,b=.108,slant=.026){
  plinth(b*1.62,b*1.55,.023,'#dbe2df');frustum(0,0,.112,h,b,b*.91,b*.74,b*.70,col,.62);
  const rows=low?8:12;for(let j=0;j<rows;j++){let y=.125+(h-.026)*j/rows,b1=b*(1-.26*j/rows);box(0,y,b1*.46,b1*.78,.003,.004,'#c1d6df',.7);box(b1*.50,y,0,.004,.003,b1*.74,'#94c5d4',.62)}
  for(let n of [-.32,.0,.32]){box(n*b,.11+h*.5,b*.41,.003,h*.91,.005,'#c9dbe0',.65);box(b*.43,.11+h*.5,n*b,.005,h*.91,.003,'#a6c7d4',.6)}
  frustum(0,0,.112+h,.018,b*.74,b*.70,b*.65,b*.60,'#d1dfe4',.5);box(-b*.12,.125+h+slant/2,0,b*.28,slant,b*.55,'#607a92',.48);
 }
 function twistTower(){plinth(.20,.20,.021,'#d6dfcd');cyl(0,.19,0,.036,.16,'#899b9d',.5,.036,14);const n=low?11:15;for(let i=0;i<n;i++){let y=.12+i*.024;roundedBox(0,y,0,.151-.023*(i/n),.019,.087,'#dbe5e1',.38,.012,low?2:4,i*.125);box(.007,y+.008,0,.105,.007,.061,'#5192a4',.65,i*.125);if(i%3===0)box(-.033,y+.012,.014,.028,.007,.018,'#72a66d',.25,i*.125)}cyl(0,.12+(n-1)*.024+.015,0,.043,.013,'#dce7e3',.5,.037,20)}
 function grandHotel(){plinth(.34,.29,.026,'#bfb8a8');stairs(0,.151,.19,.071,4);roundedBox(0,.155,0,.275,.090,.178,'#a9493d',.33,.008,3);facade(0,0,.116,.267,.075,.17,'#d6ac72',3,7);colonnade(0,0,.19,.260,.164,.066,'#d59b29',7);roofTraditional(0,.286,0,.255,.173,.080,'#e0ac33','#f4d170');roundedBox(-.157,.137,.018,.079,.055,.120,'#b95742',.28,.006,3);roofTraditional(-.157,.17,.018,.094,.136,.044,'#d8a637');roundedBox(.154,.14,.018,.075,.06,.12,'#b95742',.28,.006,3);roofTraditional(.154,.174,.018,.095,.139,.044,'#d8a637')}
 function classical(col='#ddd9c9',roof='#9b9b89',domed=false){plinth(.31,.24,.026);stairs(0,.137,.20,.06,4);roundedBox(0,.156,0,.249,.096,.175,col,.34,.007,3);facade(0,0,.12,.24,.084,.166,'#7f9eae',3,6);for(let i=0;i<7;i++)cyl(-.105+i*.035,.164,.097,.008,.111,'#f0e9d7',.34,.007,10);roofTraditional(0,.222,0,.282,.204,.052,roof,'#c9c9b5');if(domed){cyl(0,.25,-.006,.046,.031,'#ddd9c9',.36,.046,24);sphere(0,.272,-.006,.043,.045,.043,'#9bbfc0',.65,22,12)}}
 function palaceMuseum(){plinth(.34,.25,.032,'#dad4bc');stairs(0,.158,.23,.065,5);roundedBox(0,.154,0,.282,.081,.172,'#dac9a5',.35,.006,3);facade(0,0,.12,.272,.065,.165,'#71988f',2,7);colonnade(0,0,.186,.225,.124,.058,'#3d8f80',7);roofTraditional(0,.27,0,.229,.143,.056,'#4e9384','#c6ad68');for(let x of [-.133,.133]){roundedBox(x,.141,-.015,.077,.046,.14,'#d9caa9',.32,.007,3);roofTraditional(x,.17,-.015,.095,.164,.035,'#478d7c','#c8b16b')}}
 function sunHall(){plinth(.33,.25,.029,'#d9d4bf');stairs(0,.145,.205,.065,4);colonnade(0,0,.12,.257,.161,.105,'#d9a937',8);roofTraditional(0,.247,0,.265,.174,.067,'#e3af36','#f0d06b')}
 function theatre(){plinth(.32,.245,.029,'#d7bca0');stairs(0,.151,.21,.071,5);colonnade(0,0,.12,.265,.17,.086,'#dfaa2f',8);roofTraditional(0,.235,0,.272,.179,.071,'#e1a92c','#eac260')}
 function memorial(){plinth(.34,.34,.026,'#ecebe2');roundedBox(0,.127,0,.253,.038,.253,'#e8e8df',.28,.008,3);stairs(0,.16,.173,.090,7,'#f2f1e9');roundedBox(0,.183,-.02,.185,.092,.169,'#f1eee3',.34,.010,3);box(0,.187,.068,.065,.083,.009,'#395a77',.49);for(let q of [-.060,.060])box(q,.196,.068,.013,.081,.008,'#c6cbcc',.38);cyl(0,.243,-.02,.111,.028,'#315b96',.55,.096,8);cyl(0,.280,-.02,.096,.047,'#2b4a8f',.58,.030,8);cyl(0,.309,-.02,.030,.016,'#25447f',.6,.008,8);sphere(0,.322,-.02,.008,.009,.008,'#d8bf76',.6,12,7)}
 function northGate(){plinth(.25,.21,.024,'#a9a99b');roundedBox(0,.158,0,.176,.104,.137,'#a3a098',.3,.006,3);sphere(0,.143,.071,.035,.044,.006,'#4a5050',.29,14,8);roundedBox(0,.218,0,.191,.046,.150,'#a84f3c',.38,.007,3);roofTraditional(0,.244,0,.241,.199,.075,'#be6935','#d69849')}
 function redHouse(){plinth(.29,.22,.020,'#c0b5a4');cyl(-.052,.152,0,.080,.087,'#a85443',.36,.080,8);for(let side=0;side<8;side++){let a=side*Math.PI/4;box(-.052+Math.cos(a)*.077,.156,Math.sin(a)*.077,.019,.034,.009,'#9fc1c3',.58,-a)}cyl(-.052,.215,0,.087,.041,'#965149',.46,.010,8);roundedBox(.083,.139,0,.145,.066,.108,'#ad6555',.35,.008,3);roofTraditional(.083,.176,0,.157,.121,.039,'#a75d48','#bf8667');facade(.083,0,.111,.14,.053,.103,'#cfb398',2,4)}
 function cityHall(){plinth(.33,.265,.022,'#d1d3cb');for(let x of [-.102,.102]){roundedBox(x,.17,-.03,.083,.126,.210,'#d6d8d1',.34,.009,3);facade(x,-.03,.113,.079,.112,.203,'#6e9eac',4,4)}roundedBox(0,.163,-.112,.19,.112,.069,'#e0e2dc',.34,.006,3);facade(0,-.112,.113,.183,.098,.065,'#8eb3c3',3,6);roundedBox(0,.15,.048,.12,.086,.112,'#b9c3c1',.35,.009,3);facade(0,.048,.111,.116,.075,.107,'#9bbec9',3,4);fountain(0,.132,.032)}
 function conference(){plinth(.32,.25,.025,'#d8dcd6');for(let j=0;j<5;j++){let sx=.285-j*.023,sz=.213-j*.015,y=.12+j*.031;roundedBox(0,y,0,sx,.033,sz,j%2?'#b6c7c2':'#d4dfd6',.42,.012,4);box(0,y,.5*sz+.002,sx*.82,.012,.005,'#6eacb6',.67)}roundedBox(0,.274,0,.16,.017,.098,'#b6d3ca',.46,.012,4);stairs(0,.141,.185,.060,4)}
 function library(){plinth(.31,.23,.023,'#d9d8cd');roundedBox(-.03,.167,0,.255,.107,.157,'#cdceca',.38,.005,3);for(let i=0;i<6;i++)box(-.139+i*.044,.165,.080,.028,.075,.006,'#92adb9',.66);roundedBox(-.03,.226,0,.267,.015,.166,'#ecece1',.32,.004,3);roundedBox(.114,.136,.069,.069,.053,.085,'#d7cbbf',.29,.006,3)}
 function exhibition(){plinth(.35,.27,.022,'#c6d9da');roundedBox(0,.152,0,.285,.083,.187,'#9ccbd8',.55,.013,4);for(let i=0;i<9;i++)box(-.127+i*.032,.15,.095,.005,.076,.006,'#ddebf1',.47);for(let i=0;i<6;i++)box(.144,.15,-.078+i*.031,.006,.072,.005,'#dbe9ef',.5);barrelRoof(0,.195,0,.304,.204,.031,'#cfdfe7');for(let j=0;j<5;j++)box(-.12+j*.06,.234,0,.038,.005,.149,'#779eac',.64);roundedBox(0,.106,.127,.27,.014,.052,'#b9c4c9',.4,.006,3)}
 function mainStation(){plinth(.35,.27,.025,'#d0cbc0');roundedBox(0,.161,0,.292,.098,.199,'#c4c6bd',.32,.007,3);facade(0,0,.119,.285,.085,.193,'#8f9fa4',3,9);roofTraditional(0,.213,0,.322,.223,.061,'#a95c42','#c6a27a');roundedBox(0,.263,0,.205,.013,.111,'#4d6674',.66,.004,3);for(let j=0;j<4;j++)box(-.077+j*.052,.272,0,.004,.005,.096,'#a2bdc5',.58);stairs(0,.145,.21,.061,4)}
 function station(kind='nangang'){plinth(.33,.24,.023,'#d8e1df');roundedBox(0,.145,0,.276,.063,.141,'#b6c8cc',.42,.012,4);facade(0,0,.115,.265,.055,.135,'#73a4bb',2,8);for(let x of [-.092,.090]){let h=kind==='nangang'?.222:kind==='songshan'?.145:.105;roundedBox(x,.14+h/2,-.008,.079,h,.091,'#91b5c9',.47,.009,4);facade(x,-.008,.144,.073,h-.013,.085,'#5d92ad',6,3);roundedBox(x,.142+h,-.008,.088,.014,.098,'#d6e3e5',.5,.008,3)}roundedBox(0,.188,.046,.098,.028,.104,'#d5d9d3',.36,.009,3);box(0,.185,.107,.079,.02,.008,'#77adbf',.65)}
 function performing(){plinth(.33,.25,.024,'#d4d8d4');roundedBox(0,.201,0,.204,.177,.167,'#9aadb9',.46,.012,4);facade(0,0,.124,.194,.146,.159,'#668b9f',5,4);sphere(.105,.206,.021,.079,.079,.079,'#c1cad1',.76,low?18:30,low?12:20);roundedBox(-.105,.153,.048,.118,.081,.112,'#b8c8cd',.45,.018,4);roundedBox(-.023,.296,0,.155,.014,.155,'#cedcdf',.56,.009,4);stairs(0,.148,.20,.058,4)}
 function artMuseum(){plinth(.32,.25,.024,'#d7dbd0');for(let i=0;i<3;i++){let x=-.089+i*.087,z=i===1?.062:-.033;roundedBox(x,.159+i*.021,z,.087,.090+i*.040,.151,'#e6e8e0',.38,.012,4);facade(x,z,.118,.081,.068+i*.035,.145,'#82a5ae',3,3);roundedBox(x,.207+i*.041,z,.094,.012,.159,'#b6c8c8',.42,.005,3)}}
 function domeArena(){plinth(.33,.28,.018,'#c7d0cf');sphere(0,.118,0,.151,.065,.122,'#9eb4c8',.76,low?24:38,low?14:24);for(let j=0;j<4;j++){let a=(j+1)*.035;let n=low?22:38;for(let i=0;i<n;i++){let q=i*PI*2/n,u=(i+1)*PI*2/n;let y=.12+.065*Math.sqrt(Math.max(0,1-(a/.151)**2));let r=a,zz=a*.81;quad([r*Math.cos(q),y,zz*Math.sin(q)],[r*Math.cos(u),y,zz*Math.sin(u)],[r*Math.cos(u)*1.012,y+.001,zz*Math.sin(u)*1.012],[r*Math.cos(q)*1.012,y+.001,zz*Math.sin(q)*1.012],'#d1dfe7',.7,[0,1,0])}}}
 function scienceCenter(){plinth(.32,.25,.021,'#d4dbd6');cyl(-.031,.167,.02,.100,.107,'#b5cdd3',.45,.10,28);cyl(-.031,.169,.02,.100,.041,'#5f9aae',.7,.10,28);cyl(-.031,.225,.02,.108,.021,'#e5ece8',.48,.094,28);roundedBox(.099,.164,-.036,.113,.102,.145,'#d8e0de',.4,.011,4);facade(.099,-.036,.119,.107,.089,.138,'#91b4c0',3,4)}
 function observatory(){plinth(.31,.25,.021,'#d5d9d3');roundedBox(-.04,.156,0,.205,.086,.160,'#dce5e1',.39,.009,3);facade(-.04,0,.12,.195,.073,.152,'#a1bbc4',3,4);sphere(-.075,.202,-.025,.060,.057,.060,'#d9b86d',.72,24,14);sphere(.051,.201,.035,.058,.024,.048,'#91c2cf',.7,18,12);roundedBox(.105,.139,-.039,.091,.052,.10,'#bfc9c9',.34,.011,3)}
 function stadium(){plinth(.32,.26,.015,'#c4d4c8');sphere(0,.103,0,.15,.015,.111,'#7cad7b',.35,26,9);cyl(0,.127,0,.138,.024,'#a8b8be',.4,.135,32);for(let i=0;i<(low?22:36);i++){let n=low?22:36,a=i*PI*2/n,b=(i+1)*PI*2/n;let a0=[.135*Math.cos(a),.145,.105*Math.sin(a)],b0=[.135*Math.cos(b),.145,.105*Math.sin(b)],a1=[.100*Math.cos(a),.137,.071*Math.sin(a)],b1=[.100*Math.cos(b),.137,.071*Math.sin(b)];quad(a0,b0,b1,a1,i%2?'#d2e0dc':'#b1c0c2',.39,[0,1,0])}roundedBox(0,.153,0,.159,.014,.097,'#78a770',.32,.014,4);box(0,.162,0,.003,.004,.084,'#e5ebd9',.25);for(let r of [-.064,.064])box(r,.162,0,.002,.004,.085,'#e5ebd9',.25)}
 function bellavita(){plinth(.29,.24,.020,'#d0c5b4');roundedBox(0,.179,0,.227,.138,.169,'#cec1a7',.38,.019,4);for(let j=0;j<4;j++){let y=.133+j*.028;box(0,y,.086,.195,.018,.006,'#78959e',.64);box(.116,y,0,.006,.016,.143,'#8e9da1',.55);box(0,y+.011,.089,.204,.003,.006,'#e1d8c7',.36)}for(let i=0;i<6;i++)box(-.100+i*.040,.177,.087,.006,.116,.007,'#e4d6bd',.44);roundedBox(0,.251,0,.238,.015,.188,'#e1d6c3',.43,.015,4);roundedBox(0,.266,0,.166,.025,.098,'#c2b8a5',.35,.010,4)}
 function sogo(){plinth(.28,.23,.02,'#c8d8d7');roundedBox(0,.189,0,.208,.155,.158,'#7eb8b3',.5,.022,5);for(let j=0;j<7;j++)box(0,.126+j*.022,.080,.184,.004,.006,'#cce5db',.5);roundedBox(.025,.274,-.015,.148,.025,.109,'#d1e2d9',.44,.012,4)}
 function terminal(){exhibition();boat(.135,.18,.60)}
 const landmarkModel={
  tower101:tier101,nanshan:()=>skyscraper('#65879c',.395,.112,.035),sky:()=>skyscraper('#77bac3',.42,.106,.060),fubon:()=>skyscraper('#618698',.41,.105,.023),bank:()=>skyscraper('#8baab9',.35,.104,.018),twist:twistTower,
  grandhotel:grandHotel,redhouse:redHouse,bellavita:bellavita,sogo:sogo,cityhall:cityHall,conference:conference,library:library,exhibition:exhibition,mainstation:mainStation,nangang:()=>station('nangang'),songshan:()=>station('songshan'),terminal:terminal,
  performing:performing,artmuseum:artMuseum,theatre:theatre,palacemuseum:palaceMuseum,sunhall:sunHall,temple:()=>{plinth(.30,.23,.025);colonnade(0,0,.125,.226,.15,.078,'#b66a36',6);roofTraditional(0,.230,0,.243,.173,.071,'#bd743b','#d6a151')},museum:()=>classical('#e2dfce','#788e9a',true),memorial:memorial,northgate:northGate,taipeidome:domeArena,science:scienceCenter,observatory:observatory,stadium:stadium
 };
 function scene(kind,small=false,variant=0){const key=kind==='port'?'ship':kind,list=(planetDesign[key]||design).models,col=w[6];pad(small?.245:.365,col);arcRoad(small?.195:.305,small?.027:.038,small?.35:.12,PI*(small?1.62:1.88));const entry=list[variant%list.length];
   if(small){placeModel(-.016,-.015,.82,variant*.2,landmarkModel[entry]);tree(.145,.073,.72);shrub(-.14,.13,.022);return}
   if(variant){placeModel(-.050,-.034,.91,-.16,landmarkModel[entry]);placeModel(.145,.107,.48,.20,landmarkModel[list[(variant+1)%list.length]]);}
   else {const tall=['overview','erp','plan'].includes(key);placeModel(-.056,-.039,tall?.91:.86,-.13,landmarkModel[list[0]]);placeModel(.150,.106,tall?.70:.48,.26,landmarkModel[list[1]]);if(tall)placeModel(-.194,.11,.51,.14,landmarkModel[list[2]]);else placeModel(-.185,.16,.40,.20,landmarkModel[list[2]])}
   tree(.22,-.17,.78);tree(-.235,-.15,.75);shrub(.21,.19,.029);shrub(-.22,.20,.020);if(key==='ship'){boat(.184,-.135,.53)}else if(key==='output'){truck(.20,.015,'#b4d5e5')}else if(key==='orders'){truck(.21,-.09,'#d6b0d9')}else fountain(.211,.10,.027)
 }
 const base=C(w[4]),light=C(w[5]);
 sphere(0,0,0,R,R,R,base,.98,54,32,n=>{let t=.11+.09*Math.sin(n[1]*8+n[0]*3)+.035*Math.sin(n[0]*11+n[2]*5);return mix(base,light,clamp(t,.02,.30))});
 // Bright but thin circuit/road ribbons under the raised world islands.
 for(let i=0;i<1;i++){let lat=-.28,N=64,rad=R+.005;for(let j=0;j<N;j++){let th=j*2*PI/N,th2=(j+1)*2*PI/N,pt=(t,v)=>[Math.cos(t)*Math.cos(v)*rad,Math.sin(v)*rad,Math.sin(t)*Math.cos(v)*rad];quad(pt(th,lat-.013),pt(th2,lat-.013),pt(th2,lat+.013),pt(th,lat+.013),i===0?light:mix(light,base,.52),.7)}}
 // Irregular, curved terrain mats: land masses follow the sphere rather than floating.
 function landPatch(lat,lon,radius,phase){
  lat*=PI/180;lon*=PI/180;
  const N=[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)],X=[Math.cos(lon),0,-Math.sin(lon)],Z=cross(X,N),steps=low?28:64,rings=low?4:7;
  const col=C(w[6]),coast=mix(col,C(w[5]),.37);
  const vertex=(j,k)=>{const t=j*PI*2/steps,r=radius*k/rings*(1+.11*Math.sin(t*3+phase)+.075*Math.cos(t*5+phase)),dir=add(mul(N,Math.cos(r)),mul(add(mul(X,Math.cos(t)),mul(Z,Math.sin(t))),Math.sin(r)));return {p:mul(dir,R+.008),n:dir}};
  for(let j=0;j<steps;j++)for(let k=0;k<rings;k++){const P=vertex(j,k),Q=vertex(j+1,k),U=vertex(j+1,k+1),Vv=vertex(j,k+1),color=k===rings-1?mix(coast,col,.30):mix(col,C('#dbe9c7'),.07+.022*Math.sin(j*.15+k*.55+phase));for(let v of [P,Q,U,P,U,Vv])V(v.p,v.n,color,.15)}
 }
 const locations=[[28,-15,.66],[-20,52,.37],[-40,-70,.34],[48,48,.30],[15,169,.61],[-34,112,.35],[59,-131,.28]];
 locations.forEach(([lat,lon,r],i)=>landPatch(lat,lon,r,w[0].length+i*1.7));
 const main=w[0]==='ship'?'port':w[0];
 site(28,-15,()=>scene(main,false,0),1.48);site(-20,52,()=>scene(w[0],true,2),1.13);site(-40,-70,()=>scene(w[0],true,3),1.02);site(48,48,()=>scene(w[0],true,1),.94);site(15,169,()=>scene(main,false,1),1.34);site(-34,112,()=>scene(w[0],true,0),1.05);site(59,-131,()=>scene(w[0],true,3),.87);
 // Small raised trees and hills scattered over the terrain edge, not all on pads.
 for(let j=0;j<8;j++){let t=j*PI/4;site(28+Math.sin(t)*27,-15+Math.cos(t)*35,()=>tree(0,0,.70),.85)}
 // Small surface lights give visible detail while turning.
 for(let i=0;i<29;i++){let lat=-58+rnd()*116,lon=-180+rnd()*360;site(lat,lon,()=>{sphere(0,.048,0,.015,.018,.015,i%3===0?'#e8e1ae':w[5],.70,7,5)})}
 return new Float32Array(a)
}
const rot=(yaw,pitch)=>{const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.cos(pitch),q=Math.sin(pitch);return new Float32Array([c,q*s,-p*s,0,p,q,s,-q*c,p*c])};
function renderer(cv,keep=false){
 let gl;try{gl=cv.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:keep,premultipliedAlpha:true})}catch{}if(!gl)return null;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 const vs=shader(gl.VERTEX_SHADER,`attribute vec3 P,N,C;attribute float M;uniform mat3 R;uniform float S,A;varying vec3 n,c,v;varying float m;void main(){v=R*P;n=R*N;c=C;m=M;gl_Position=vec4(v.x*S/A,v.y*S,-v.z*.26,1.-v.z*.105);}`);
 const fs=shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 n,c,v;varying float m;void main(){vec3 N=normalize(n),L=normalize(vec3(-.55,.82,.65)),V=normalize(vec3(0.,0.,5.)-v),H=normalize(L+V);float d=max(dot(N,L),0.),fill=max(dot(N,normalize(vec3(.65,-.25,.55))),0.),spec=pow(max(dot(N,H),0.),mix(18.,70.,m)),rim=pow(1.-max(dot(N,V),0.),2.6);vec3 col=c*(.53+.74*d+.15*fill)+vec3(.98,.98,1.)*spec*(.20+.46*m)+vec3(.15,.34,.53)*rim*.52;float alpha=1.;if(m>.94){float f=max(dot(N,V),0.),broad=pow(max(dot(N,H),0.),6.0),sharp=pow(max(dot(N,H),0.),88.);vec3 glass=c*(.54+.69*d+.17*fill)+vec3(.85,.94,1.)*(broad*.17+sharp*.58)+mix(c,vec3(.76,.96,1.),.64)*pow(1.-f,2.2)*.26;col=mix(col,glass,.92);alpha=.96;}gl_FragColor=vec4(clamp(col,0.,1.),alpha);}`);
 const prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);let buf=gl.createBuffer(),count=0;
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);for(let [n,k,o] of [['P',3,0],['N',3,12],['C',3,24],['M',1,36]]){let l=gl.getAttribLocation(prog,n);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,k,gl.FLOAT,false,40,o)}
 const uR=gl.getUniformLocation(prog,'R'),uS=gl.getUniformLocation(prog,'S'),uA=gl.getUniformLocation(prog,'A');
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
 return{load(data){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);count=data.length/10},draw(yaw,pitch,zoom){gl.viewport(0,0,cv.width,cv.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix3fv(uR,false,rot(yaw,pitch));const aspect=cv.width/Math.max(1,cv.height);gl.uniform1f(uA,aspect);gl.uniform1f(uS,.64*Math.min(1,aspect/.82)*zoom);gl.drawArrays(gl.TRIANGLES,0,count)},dispose(){gl.deleteBuffer(buf);gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext()}}
}
let rend=null,meshCache=new Map(),fallback=null,thumbDone=false,thumbWork=0,thumbTimer=0,thumbRenderer=null,thumbCanvas=null,lastSoftware=0;
function getMesh(i,low=false){let k=i+'|'+Number(low);if(meshCache.has(k)){let v=meshCache.get(k);meshCache.delete(k);meshCache.set(k,v);return v}let v=build(worlds[i],low);meshCache.set(k,v);if(meshCache.size>5){for(const key of meshCache.keys()){if(!key.startsWith(chosen+'|')){meshCache.delete(key);break}}}return v}
// Software 3D fallback projects the same world geometry onto a 2D canvas.
function softwareRender(cv,index,yaw,pitch,zoom){
 const g=cv.getContext('2d'),W=cv.width,H=cv.height,mesh=getMesh(index,true),world=worlds[index],M=rot(yaw,pitch),A=W/H;
 if(!g||!W||!H)return;
 g.clearRect(0,0,W,H);
 const scale=.64*Math.min(1,A/.82)*zoom*H/2,cx=W/2,cy=H/2,rad=R*scale;
 const base=colors(world[4]),lite=colors(world[5]),rgb=(c,k=1)=>'rgb('+c.map(v=>Math.max(0,Math.min(255,Math.round(v*k*255)))).join(',')+')';
 const tri=[],tr=(x,y,z)=>[M[0]*x+M[3]*y+M[6]*z,M[1]*x+M[4]*y+M[7]*z,M[2]*x+M[5]*y+M[8]*z];
 const proj=p=>[cx+p[0]*scale/(1-p[2]*.105),cy-p[1]*scale/(1-p[2]*.105)];
 // Actual projected silhouette and a low-resolution depth buffer for shaped worlds.
 const B=180,G=76,edge=new Float32Array(B),depth=new Float32Array(G*G).fill(-1000),k=G/(rad*3.12),bodyEnd=54*32*6*10;
 const grid=(u,z)=>[(u[0]-cx)*k+G/2,(u[1]-cy)*k+G/2,z];
 const step=2*PI/B,dirs=Array.from({length:B},(_,i)=>[Math.cos(i*step-PI),Math.sin(i*step-PI)]);
 function edgeRay(a,b){const ax=a[0]-cx,ay=a[1]-cy,bx=b[0]-cx,by=b[1]-cy,ex=bx-ax,ey=by-ay,A=(Math.atan2(ay,ax)+PI)/step;let D=(Math.atan2(by,bx)+PI)/step-A;D-=Math.round(D/B)*B;const lo=Math.ceil(Math.min(A,A+D)),hi=Math.floor(Math.max(A,A+D)),crossAB=ax*ey-ay*ex;for(let j=lo;j<=hi;j++){const i=(j+B)%B,[dx,dy]=dirs[i],den=dx*ey-dy*ex;if(Math.abs(den)<1e-7)continue;const t=(ax*dy-ay*dx)/den,r=crossAB/den;if(t>=-.0001&&t<=1.0001&&r>edge[i])edge[i]=r}}
 
 for(let o=0;o<bodyEnd;o+=30){
  const screen=[0,10,20].map(j=>{const v=tr(mesh[o+j],mesh[o+j+1],mesh[o+j+2]),p=proj(v);return [p[0],p[1],v[2]]});edgeRay(screen[0],screen[1]);edgeRay(screen[1],screen[2]);edgeRay(screen[2],screen[0]);const pts=screen.map(p=>grid(p,p[2]));
  const [a,b,c]=pts,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-7)continue;
  const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(G-1,Math.ceil(Math.max(a[0],b[0],c[0]))),y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(G-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den,w=1-u-v;if(Math.min(u,v,w)>=-.035){const z=u*a[2]+v*b[2]+w*c[2],i=y*G+x;if(z>depth[i])depth[i]=z}}
 }
 // Interpolate sparse angular samples and gently smooth without rounding away the gemstone shape.
 for(let i=0;i<B;i++)if(!edge[i]){let l=1,r=1;while(l<B&&!edge[(i-l+B)%B])l++;while(r<B&&!edge[(i+r)%B])r++;edge[i]=(edge[(i-l+B)%B]*r+edge[(i+r)%B]*l)/(l+r)}
 const pts=Array.from(edge,(v,i)=>{const t=i*2*PI/B-PI,r=v*.56+edge[(i+B-1)%B]*.22+edge[(i+1)%B]*.22;return [cx+Math.cos(t)*r,cy+Math.sin(t)*r]});
 g.beginPath();g.moveTo((pts[0][0]+pts[B-1][0])/2,(pts[0][1]+pts[B-1][1])/2);for(let i=0;i<B;i++){const a=pts[i],b=pts[(i+1)%B];g.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}g.closePath();
 g.save();g.clip();
 let glow=g.createRadialGradient(cx-rad*.38,cy-rad*.43,rad*.01,cx,cy,rad*1.35);
 glow.addColorStop(0,rgb(mix(lite,[1,1,1],.42)));glow.addColorStop(.24,rgb(lite));glow.addColorStop(.62,rgb(base,1.16));glow.addColorStop(.94,rgb(base,.58));glow.addColorStop(1,rgb(mix(base,[.08,.18,.28],.55)));
 g.globalAlpha=.95;g.fillStyle=glow;g.fillRect(0,0,W,H);g.globalAlpha=1;
 const shine=g.createRadialGradient(cx-rad*.45,cy-rad*.54,0,cx-rad*.45,cy-rad*.54,rad*.52);shine.addColorStop(0,'rgba(255,255,255,.48)');shine.addColorStop(.25,'rgba(231,249,255,.20)');shine.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=shine;g.fillRect(0,0,W,H);const reflect=g.createRadialGradient(cx+rad*.56,cy+rad*.43,rad*.05,cx+rad*.53,cy+rad*.46,rad*.72);reflect.addColorStop(0,'rgba(196,232,255,.13)');reflect.addColorStop(.48,'rgba(196,232,255,.06)');reflect.addColorStop(1,'rgba(196,232,255,0)');g.fillStyle=reflect;g.fillRect(0,0,W,H);g.restore();g.strokeStyle='rgba(202,241,255,.30)';g.lineWidth=Math.max(.8,rad*.012);g.stroke();
 const L=unit([-.55,.82,.65]),F=unit([.65,-.25,.55]);
 for(let o=bodyEnd;o<mesh.length;o+=30){
  const mx=(mesh[o]+mesh[o+10]+mesh[o+20])/3,my=(mesh[o+1]+mesh[o+11]+mesh[o+21])/3,mz=(mesh[o+2]+mesh[o+12]+mesh[o+22])/3;
  const v=tr(mx,my,mz),p=proj(v),px=Math.round((p[0]-cx)*k+G/2),py=Math.round((p[1]-cy)*k+G/2);
  if(px>=0&&py>=0&&px<G&&py<G&&v[2]<depth[py*G+px]-.057)continue;
  const N=tr(...unit([(mesh[o+3]+mesh[o+13]+mesh[o+23])/3,(mesh[o+4]+mesh[o+14]+mesh[o+24])/3,(mesh[o+5]+mesh[o+15]+mesh[o+25])/3]));if(N[2]<-.17)continue;
  const a=proj(tr(mesh[o],mesh[o+1],mesh[o+2])),b=proj(tr(mesh[o+10],mesh[o+11],mesh[o+12])),c=proj(tr(mesh[o+20],mesh[o+21],mesh[o+22]));
  const area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));if(area<.20)continue;
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2],sun=Math.max(0,dot(N,L)),fill=Math.max(0,dot(N,F)),shade=.54+.72*sun+.16*fill;
  const color=rgb([mesh[o+6],mesh[o+7],mesh[o+8]],shade);
  tri.push({z:v[2],a,b,c,color});
 }
 tri.sort((a,b)=>a.z-b.z);
 for(const t of tri){g.fillStyle=t.color;g.strokeStyle=t.color;g.lineWidth=.16;g.beginPath();g.moveTo(...t.a);g.lineTo(...t.b);g.lineTo(...t.c);g.closePath();g.fill();g.stroke()}
}
function fallbackRender(){if(!fallback){fallback=d.createElement('canvas');fallback.setAttribute('aria-hidden','true');fallback.style.pointerEvents='none';canvas.after(fallback)}const scale=Math.min(1,1.0/Math.min(devicePixelRatio||1,1.7)),W=Math.round(canvas.width*scale),H=Math.round(canvas.height*scale);if(fallback.width!==W||fallback.height!==H){fallback.width=W;fallback.height=H}softwareRender(fallback,chosen,yaw,pitch,zoom)}
function init(){if(rend||fallback)return;try{rend=renderer(canvas);if(rend)rend.load(getMesh(chosen))}catch(e){console.warn('PROD planet renderer',e);rend=null}}
function resize(){if(!details.open)return;const r=canvas.getBoundingClientRect(),dpi=Math.min(devicePixelRatio||1,1.7);if(!r.width||!r.height)return;const W=Math.round(r.width*dpi),H=Math.round(r.height*dpi);if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;dirty=true}wake()}
function draw(){if(!canvas.width||!canvas.height)return;init();if(rend)rend.draw(yaw,pitch,zoom);else fallbackRender()}
function wake(){if(!frame&&details.open&&visible&&!d.hidden&&!dead)frame=requestAnimationFrame(tick)}
function tick(now){frame=0;if(!details.open||!visible||d.hidden||dead){last=0;return}let dt=last?Math.min(.05,(now-last)/1000):0;last=now;let spinning=auto&&!pointers.size&&now>holdUntil&&now-lastInput<300000&&!matchMedia('(prefers-reduced-motion: reduce)').matches;if(spinning){yaw+=dt*.18;dirty=true}if(dirty&&(!fallback||now-lastSoftware>45)){draw();dirty=false;if(fallback)lastSoftware=now}if(dirty||spinning||auto&&now-lastInput<300000)wake()}
function interacted(){lastInput=performance.now();holdUntil=lastInput+1200;dirty=true;wake()}
function paint(){q('.title').textContent=T('3D 星球生產選單','3D planet navigation','ម៉ឺនុយភព 3D');q('.state').textContent=details.open?T('收起 ▴','Collapse ▴','បិទ ▴'):T('展開 ▾','Expand ▾','បើក ▾');const w=worlds[chosen];q('.index').textContent=(chosen+1)+' / '+worlds.length;q('.caption b').textContent=name(w);q('.caption small').textContent=lang()===0?planetDesign[w[0]].zh:planetDesign[w[0]].en;q('.enter').href=links.get(w[0]);q('.enter').textContent=T('進入分頁 ↗','Open page ↗','បើកទំព័រ ↗');q('[data-a=spin]').textContent=auto?T('自旋：開','Spin: on','បង្វិល៖ បើក'):T('自旋：關','Spin: off','បង្វិល៖ បិទ');q('[data-a=spin]').setAttribute('aria-pressed',String(auto));q('[data-a=reset]').textContent=T('回正','Reset','កំណត់ឡើងវិញ');q('output').textContent=Math.round(zoom*100)+'%';q('.hint').textContent=T('拖曳星球旋轉 · 雙指或滾輪縮放 · 選其他星球 · 按「進入分頁」開啟','Drag to rotate · Pinch or wheel to zoom · Choose a planet · Open page to navigate','អូសដើម្បីបង្វិល · ពង្រីក · ជ្រើសភព · បើកទំព័រ');buttons.forEach((b,i)=>{b.querySelector('label').textContent=name(worlds[i]);b.setAttribute('aria-pressed',String(i===chosen));b.setAttribute('aria-label',name(worlds[i]))})}
function select(i){chosen=(i+worlds.length)%worlds.length;write(pickKey,worlds[chosen][0]);yaw=-.15;pitch=.10;zoom=1;if(rend)rend.load(getMesh(chosen));paint();interacted()}
function openPage(){const link=links.get(worlds[chosen][0]);if(link)location.href=link}
function setZoom(v){zoom=clamp(v,.63,1.65);paint();interacted()}
q('.prev').onclick=()=>select(chosen-1);q('.next').onclick=()=>select(chosen+1);
q('[data-a=spin]').onclick=()=>{auto=!auto;write(spinKey,auto?'1':'0');paint();interacted()};
q('[data-a=minus]').onclick=()=>setZoom(zoom/1.16);q('[data-a=plus]').onclick=()=>setZoom(zoom*1.16);
q('[data-a=reset]').onclick=()=>{yaw=-.15;pitch=.10;zoom=1;paint();interacted()};
q('[data-a=full]').onclick=()=>{shell.classList.toggle('full');q('[data-a=full]').textContent=shell.classList.contains('full')?'✕':'⛶';requestAnimationFrame(resize)};
const pointers=new Map();let gesture=null;
const pos=e=>({x:e.clientX,y:e.clientY});
function pair(){let [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;e.preventDefault();e.stopPropagation();pointers.set(e.pointerId,pos(e));try{canvas.setPointerCapture(e.pointerId)}catch{}if(pointers.size===1)gesture={start:pos(e),last:pos(e),moved:false,pinch:false};else if(pointers.size===2){gesture={pinch:true,startDist:pair(),zoom,moved:true}}interacted()});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!gesture)return;e.preventDefault();e.stopPropagation();let next=pos(e);pointers.set(e.pointerId,next);if(pointers.size>=2){if(!gesture.pinch)gesture={pinch:true,startDist:pair(),zoom,moved:true};setZoom(gesture.zoom*pair()/Math.max(1,gesture.startDist));return}if(gesture.pinch)return;let dx=next.x-gesture.last.x,dy=next.y-gesture.last.y;gesture.last=next;if(Math.hypot(next.x-gesture.start.x,next.y-gesture.start.y)>6)gesture.moved=true;if(gesture.moved){yaw+=dx*.009; pitch=clamp(pitch+dy*.009,-1.5,1.5);interacted()}});
function end(e){if(!pointers.has(e.pointerId))return;e.preventDefault();e.stopPropagation();let a=gesture;pointers.delete(e.pointerId);if(pointers.size===0){gesture=null;if(e.type==='pointerup'&&a&&!a.moved&&!a.pinch&&Math.hypot(e.clientX-a.start.x,e.clientY-a.start.y)<6){const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2),y=(e.clientY-r.top-r.height/2),radius=Math.min(r.width,r.height)*.34*zoom;if(x*x+y*y<radius*radius)dirty=true}interacted()}}
for(let k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,end);
canvas.addEventListener('click',e=>{e.preventDefault();e.stopPropagation()},true);
canvas.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();setZoom(zoom*Math.exp(-e.deltaY*.0015))},{passive:false});
canvas.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();q('.enter').focus()}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();yaw+=e.key==='ArrowRight'?.22:-.22;interacted()}else if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();pitch=clamp(pitch+(e.key==='ArrowUp'?.16:-.16),-1.5,1.5);interacted()}});
function thumbs(){
 if(thumbDone||!details.open||!visible||d.hidden)return;
 if(!thumbRenderer){thumbCanvas=d.createElement('canvas');thumbCanvas.width=thumbCanvas.height=128;try{thumbRenderer=renderer(thumbCanvas,true)}catch{}if(!thumbRenderer){thumbCanvas=d.createElement('canvas');thumbCanvas.width=thumbCanvas.height=128;thumbRenderer={software:true}}}
 // Generate just one small preview per slice; let interaction and the main globe render between previews.
 const i=thumbWork;
 try{if(thumbRenderer.software)softwareRender(thumbCanvas,i,-.25,.13,1);else{thumbRenderer.load(getMesh(i,true));thumbRenderer.draw(-.25,.13,1)}let copy=d.createElement('canvas');copy.width=copy.height=128;copy.getContext('2d').drawImage(thumbCanvas,0,0);let im=d.createElement('img');im.alt='';im.src=copy.toDataURL('image/png');let mini=buttons[i].querySelector('.mini');mini.append(im);mini.classList.add('rendered')}catch(e){console.warn('Planet thumbnail',e)}
 thumbWork++;
 if(thumbWork>=worlds.length){thumbRenderer.dispose?.();thumbRenderer=null;thumbCanvas=null;thumbDone=true}else thumbTimer=setTimeout(thumbs,70)
}
function setOpen(value,persist=false){details.open=!!value;if(persist)write(key,details.open?'1':'0');paint();if(details.open){lastInput=performance.now();dirty=true;requestAnimationFrame(resize);if(!thumbDone){clearTimeout(thumbTimer);thumbTimer=setTimeout(thumbs,160)}}else{cancelAnimationFrame(frame);frame=0;last=0;clearTimeout(thumbTimer);shell.classList.remove('full');q('[data-a=full]').textContent='⛶'}}
q('summary').addEventListener('click',e=>{e.preventDefault();setOpen(!details.open,true)});
details.addEventListener('toggle',()=>{paint();if(details.open){dirty=true;resize();if(!thumbDone){clearTimeout(thumbTimer);thumbTimer=setTimeout(thumbs,200)}}else{cancelAnimationFrame(frame);frame=0;last=0}});
d.addEventListener('click',e=>{const b=e.target.closest?.('#vhs-bar button');if(b?.dataset.prodFactoryCollapse!==undefined)setOpen(false,true);else if(b&&/全部展開|Expand all|បើកទាំងអស់/.test(b.textContent))setOpen(true,true)},true);
window.addEventListener('pagehide',()=>{dead=true;cancelAnimationFrame(frame);frame=0;clearTimeout(thumbTimer)});
window.addEventListener('pageshow',()=>{dead=false;if(details.open){dirty=true;resize()}});
d.addEventListener('visibilitychange',()=>{if(d.hidden){cancelAnimationFrame(frame);frame=0;last=0}else{dirty=true;wake()}});
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible){dirty=true;wake();if(details.open&&!thumbDone){clearTimeout(thumbTimer);thumbTimer=setTimeout(thumbs,250)}}else{cancelAnimationFrame(frame);frame=0;last=0}}).observe(host);
new MutationObserver(paint).observe(d.documentElement,{attributes:true,attributeFilter:['lang']});
details.open=read(key,'1')==='1';paint();if(details.open)requestAnimationFrame(resize);
})();


