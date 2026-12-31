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
const links=new Map([...d.querySelectorAll('#hub8 a[href]')].map(a=>[new URL(a.href).hash.slice(1)||(/PSJERP/i.test(a.href)?'erp':''),a.href]));
const worlds=items.filter(x=>links.has(x[0]));if(!worlds.length)return;
const lang=()=>/^en/i.test(d.documentElement.lang)?1:/^(km|kh)/i.test(d.documentElement.lang)?2:0, T=(a,b,c)=>[a,b,c][lang()],name=w=>w[1+lang()];
const key='prod_factory_menu_open',pickKey='prod_planet_selection_v2',spinKey='prod_planet_spin_v2';
const read=(k,v)=>{try{return localStorage.getItem(k)??v}catch{return v}},write=(k,v)=>{try{localStorage.setItem(k,String(v))}catch{}};
let chosen=Math.max(0,worlds.findIndex(w=>w[0]===read(pickKey,'output'))),yaw=-.25,pitch=.13,zoom=1,auto=read(spinKey,'1')==='1',last=0,lastInput=performance.now(),holdUntil=0,frame=0,visible=true,dirty=true,dead=false;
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
.space canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}.space canvas:active{cursor:grabbing}.topline{position:absolute;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center;gap:8px;pointer-events:none;color:#deedff;text-shadow:0 2px 7px #000}.topline strong{font-size:12px;color:#a4dfff;letter-spacing:.13em}.topline span{font-variant-numeric:tabular-nums;font-size:12px}
.arrow{position:absolute;top:50%;transform:translateY(-50%);border:1px solid #bfdfff45;border-radius:50%;height:42px;width:42px;padding:0;background:#122943ad;color:#e9fbff;font-size:28px;box-shadow:0 3px 10px #0006;display:grid;place-content:center;z-index:2}
.arrow.prev{left:10px}.arrow.next{right:10px}.arrow:active{background:#457b9d}
.caption{position:absolute;bottom:8px;left:52px;right:52px;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;text-shadow:0 2px 7px #000,0 0 16px #000}.caption b{color:#fff;font-size:clamp(18px,3vw,26px);line-height:1.2;letter-spacing:.02em}.caption small{color:#c6e4f4;font-weight:600;font-size:12px}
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
function build(w){
 let a=[],basis=null,origin=null,seed=worlds.indexOf(w)+41;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const C=h=>typeof h==='string'?colors(h):h;
 function V(p,n,c,m){if(basis){p=add(origin,add(add(mul(basis[0],p[0]),mul(basis[1],p[1])),mul(basis[2],p[2])));n=add(add(mul(basis[0],n[0]),mul(basis[1],n[1])),mul(basis[2],n[2]))}a.push(...p,...n,...c,m)}
 function tri(p,q,r,c,m=.35,n){let N=n||unit(cross(q.map((x,i)=>x-p[i]),r.map((x,i)=>x-p[i])));for(let v of [p,q,r])V(v,N,C(c),m)}
 function quad(p,q,r,s,c,m,n){tri(p,q,r,c,m,n);tri(p,r,s,c,m,n)}
 function box(x,y,z,sx,sy,sz,c,m=.30,ry=0){let p=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(([u,v,w])=>{let X=u*sx/2,Z=w*sz/2;return[x+X*Math.cos(ry)+Z*Math.sin(ry),y+v*sy/2,z-X*Math.sin(ry)+Z*Math.cos(ry)]});for(let f of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]])quad(...f.map(i=>p[i]),c,m)}
 function sphere(x,y,z,rx,ry,rz,c,m=.45,n=16,k=10,tint=null){
  const point=(i,j)=>{let u=i*2*PI/n,v=j*PI/k,N=[Math.sin(v)*Math.cos(u),Math.cos(v),Math.sin(v)*Math.sin(u)];return{p:[x+N[0]*rx,y+N[1]*ry,z+N[2]*rz],n:unit([N[0]/rx,N[1]/ry,N[2]/rz])}};
  for(let j=0;j<k;j++)for(let i=0;i<n;i++){let A=point(i,j),B=point(i+1,j),D=point(i,j+1),E=point(i+1,j+1);for(let v of [A,D,B,B,D,E])V(v.p,v.n,tint?tint(v.n):C(c),m)}
 }
 function cyl(x,y,z,r,h,c,m=.3,top=r,n=18){let bottom=y-h/2,up=y+h/2;
  for(let i=0;i<n;i++){let t=i*2*PI/n,s=(i+1)*2*PI/n,A=[x+Math.cos(t)*r,bottom,z+Math.sin(t)*r],B=[x+Math.cos(s)*r,bottom,z+Math.sin(s)*r],C1=[x+Math.cos(t)*top,up,z+Math.sin(t)*top],D=[x+Math.cos(s)*top,up,z+Math.sin(s)*top];let N=unit([Math.cos((t+s)/2),(r-top)/h,Math.sin((t+s)/2)]);quad(A,C1,D,B,c,m,N);tri([x,up,z],D,C1,c,m,[0,1,0]);tri([x,bottom,z],A,B,c,m,[0,-1,0])}
 }
 function rod(p,q,r,c,m=.25){let v=q.map((x,i)=>x-p[i]),L=Math.hypot(...v);if(L<.0001)return;let N=unit(v),A=unit(cross(N,Math.abs(N[1])>.95?[1,0,0]:[0,1,0])),B=cross(N,A),pts=(p,i)=>add(p,add(mul(A,r*Math.cos(i*PI/4)),mul(B,r*Math.sin(i*PI/4))));for(let i=0;i<8;i++)quad(pts(p,i),pts(p,i+1),pts(q,i+1),pts(q,i),c,m)}
 function roof(x,y,z,sx,sz,h,c){let l=x-sx/2,r=x+sx/2,f=z-sz/2,b=z+sz/2;tri([l,y,f],[r,y,f],[x,y+h,f],c,.35);tri([l,y,b],[x,y+h,b],[r,y,b],c,.35);quad([l,y,f],[x,y+h,f],[x,y+h,b],[l,y,b],c,.35);quad([x,y+h,f],[r,y,f],[r,y,b],[x,y+h,b],c,.35)}
 function site(lat,lon,fn){lat*=PI/180;lon*=PI/180;let N=[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)],X=[Math.cos(lon),0,-Math.sin(lon)],Z=cross(X,N);basis=[X,N,Z];origin=mul(N,R-.038);fn();basis=null;origin=null}
 function pad(r,c,h=.075){cyl(0,.035,0,r,h,'#43677d',.22,r,36);cyl(0,.075,0,r-.012,.025,c,.27,r-.012,36)}
 function tree(x,z,sc=1){cyl(x,.12,z,.018*sc,.13*sc,'#85664e',.1);sphere(x,.19*sc+.065,z,.055*sc,.08*sc,.052*sc,'#4b9367',.14,10,7);sphere(x+.033*sc,.19*sc+.08,z,.036*sc,.045*sc,.039*sc,'#90c873',.1,9,6)}
 function fence(x,z,width){for(let i=0;i<=5;i++){let xx=x-width/2+i*width/5;box(xx,.12,z,.008,.085,.008,'#e3ecf0')}rod([x-width/2,.14,z],[x+width/2,.14,z],.006,'#e7eef2')}
 function road(x,z,sx,sz){box(x,.092,z,sx,.012,sz,ROAD,.15);for(let j=0;j<4;j++)box(x+(j-1.5)*sx/4,.101,z,sx*.1,.003,.008,'#f1ecc9')}
 function tower(x,z,sz,h,col=WHITE){box(x,.09+h/2,z,sz,h,sz,col,.34);box(x,.09+h,z,sz*1.08,.016,sz*1.08,'#e0ecf0');for(let j=.13;j<h-.025;j+=.060){box(x,.09+j,z+sz*.505,sz*.80,.028,.005,GLASS,.8);box(x+sz*.505,.09+j,z,.005,.028,sz*.8,'#92c9df',.8)}box(x,.09+h+.026,z,sz*.32,.04,sz*.32,DARK)}
 function solar(x,z){box(x,.135,z,.125,.014,.088,'#102d65',.82,.18);for(let i=-1;i<=1;i++)box(x+i*.034,.144,z,.003,.003,.082,'#b3d5e6');rod([x,.097,z],[x,.129,z],.008,METAL)}
 function crate(x,z,c=GOLD,h=.042){box(x,.095+h/2,z,.072,h,.056,c,.3);box(x,.095+h/2,z+.029,.055,.009,.004,'#a89775')}
 function warehouse(x,z,sx=.25,sz=.19,col=WHITE,roofc='#679bb9'){box(x,.16,z,sx,.14,sz,col);roof(x,.23,z,sx*1.06,sz*1.04,.055,roofc);box(x,.13,z+sz/2+.002,sx*.38,.075,.005,'#3a5970');for(let j of [-.32,.32])box(x+sx*j,.20,z+sz/2+.003,sx*.17,.024,.006,GLASS,.8);box(x,.09,z+sz*.69,sx*.8,.012,.06,'#9eabb1')}
 function factory(x,z){warehouse(x-.025,z,.30,.21,'#f0f0df','#3d7ea7');for(let j=0;j<3;j++){let xx=x-.12+j*.10;box(xx,.24,z-.07,.077,.041,.12,'#527c96',.48);box(xx,.263,z-.07,.056,.007,.09,'#2f5b93',.8)}cyl(x+.13,.255,z-.16,.023,.33,'#d8dbdf',.3,.018,12);cyl(x+.13,.40,z-.16,.028,.036,'#92a4ae',.52);box(x+.18,.145,z+.055,.08,.11,.105,'#dcebea');box(x+.18,.21,z+.055,.082,.014,.11,'#5a8aa4')}
 function truck(x,z,col='#e7c997'){box(x,.129,z,.096,.066,.055,col,.42);box(x+.063,.121,z,.043,.05,.053,'#edf0ec');box(x+.077,.132,z+.027,.022,.018,.004,GLASS);for(let i of [-.027,.058])for(let j of [-.031,.031])sphere(x+i,.101,z+j,.018,.018,.008,DARK,.22,9,6)}
 function roll(x,z,c){cyl(x,.125,z,.037,.075,c,.55,.037,16);cyl(x,.168,z,.017,.012,'#c6ad89',.4);cyl(x,.175,z,.008,.006,'#6f675f',.15)}
 function dome(x,z,s=.13){cyl(x,.106,z,s,.028,'#dfe9e9',.42);sphere(x,.122,z,s,s*.70,s,'#9dcfdb',.88,18,10);for(let i=0;i<8;i++){let th=i*PI/4;rod([x,.122+s*.70,z],[x+Math.cos(th)*s,.123,z+Math.sin(th)*s],.004,'#daedf0',.5)}}
 function gear(x,z,s=.09){cyl(x,.118,z,s,.050,'#9bb4c2',.76,s,20);for(let i=0;i<10;i++){let th=i*PI/5;box(x+Math.cos(th)*s,.118,z+Math.sin(th)*s,.033,.055,.030,'#c1d5dc',.78,-th)}cyl(x,.149,z,s*.34,.013,DARK,.5)}
 function crane(x,z){box(x,.12,z,.08,.06,.075,'#c4ac76');rod([x,.14,z],[x,.45,z],.012,'#e7c55c',.4);rod([x-.17,.445,z],[x+.16,.445,z],.012,'#f2cc69');rod([x,.32,z],[x+.13,.445,z],.008,'#dfb856');rod([x+.15,.45,z],[x+.15,.22,z],.004,'#334a5e');box(x+.15,.216,z,.025,.025,.025,'#d9ba68')}
 function harbor(){pad(.36,'#479dbc');box(-.12,.094,0,.27,.014,.45,'#c4c2a5');road(-.13,.05,.18,.08);for(let i=0;i<3;i++)crate(-.19,-.14+i*.075,['#e8a27b','#70a6b1','#d4c56b'][i],.065);crane(-.01,-.02);box(.16,.109,.10,.16,.028,.28,'#e8edf1');box(.16,.137,.075,.125,.026,.20,'#7a9da5');for(let j=0;j<3;j++)crate(.16,-.02+j*.07,['#e1ac74','#8aa6be','#e09b8f'][j]);box(.16,.19,.22,.082,.075,.055,'#f1e8db');box(.16,.227,.22,.069,.007,.049,'#4b85a6');fence(-.13,-.205,.22)}
 function robot(x,z){cyl(x,.115,z,.05,.05,METAL,.75);let p=[x,.16,z],q=[x-.025,.28,z],r=[x+.075,.33,z],s=[x+.12,.25,z];for(let pair of [[p,q],[q,r],[r,s]])rod(...pair,.025,'#f0b957',.52);for(let pt of [p,q,r,s])sphere(...pt,.027,.027,.027,DARK,.7,10,7);rod(s,[s[0]+.04,s[1]-.01,s[2]+.018],.009,METAL);rod(s,[s[0]+.04,s[1]-.01,s[2]-.018],.009,METAL)}
 function scene(kind,small=false){let rr=small?.245:.365,land=w[6];if(kind==='port'){harbor();return}pad(rr,land);let c=w[5];if(small){warehouse(-.03,-.026,.20,.145,'#e4e9e4',c);road(.01,.105,.29,.055);tree(.13,-.10,.8);crate(-.12,.07,GOLD);return}
 switch(kind){
  case 'overview':tower(-.10,-.09,.14,.31);tower(.09,-.12,.13,.24,'#cfdee8');tower(.20,.015,.09,.18);road(-.025,.12,.49,.075);box(-.17,.10,.21,.10,.018,.07,'#3c99bc');tree(-.24,.14);tree(.22,.14);solar(.05,.22);break;
  case 'orders':warehouse(-.08,-.09,.29,.18,'#f0e7db','#a77dc1');road(0,.095,.49,.09);truck(-.11,.116,'#d3a9df');truck(.10,.116,'#8ac8dc');for(let j=0;j<3;j++)crate(.19,-.15+j*.07,['#efc391','#9ebfbd','#d99899'][j]);tree(-.24,.23);break;
  case 'plan':tower(-.16,-.12,.11,.23);for(let i=0;i<3;i++)for(let j=0;j<3;j++){box(-.02+i*.083,.105,-.10+j*.083,.066,.03+(i+j)%3*.023,.066,['#4e9ed0','#f2d7a2','#79bac2'][(i+j)%3]);}road(-.02,.20,.43,.064);solar(-.19,.19);tree(.18,-.19);break;
  case 'output':factory(-.06,-.03);road(0,.18,.49,.075);truck(-.12,.18,'#b8dae6');for(let j=0;j<2;j++)crate(.19,.10+j*.065,'#d8bc91');tree(-.24,-.15);fence(0,-.25,.36);break;
  case 'style':dome(-.09,-.075,.14);warehouse(.14,-.095,.17,.18,'#f2e6ed','#ab7fb5');for(let i=0;i<4;i++){let x=-.15+i*.092;box(x,.111,.14,.075,.033,.115,['#eec3a7','#a9d1d7','#c3ace0','#ee9aae'][i],.45);box(x,.130,.14,.043,.005,.087,'#eeeaf5')}tree(-.24,.18);break;
  case 'fabric':warehouse(-.08,-.10,.29,.20,'#e5eadb','#76a96f');for(let i=0;i<3;i++)for(let j=0;j<2;j++)roll(.02+i*.075,.07+j*.08,['#c9badf','#e3c08e','#8dc9cc'][(i+j)%3]);road(-.18,.11,.075,.24);tree(-.23,-.18);truck(-.09,.22,'#c2d2ab');break;
  case 'parts':warehouse(-.12,-.10,.24,.18,'#e3e8e6','#d78f5a');gear(.13,-.05,.105);gear(.13,.13,.078);robot(-.12,.135);road(0,.24,.35,.045);break;
  case 'tools':warehouse(-.13,-.11,.23,.17,'#e4e9e8','#8baebe');robot(.11,-.03);robot(-.07,.13);gear(.17,.13,.08);solar(-.20,.19);break;
  case 'erp':tower(-.13,-.13,.14,.31,'#d8ddf3');tower(.06,-.11,.15,.36,'#b9c5e8');tower(.19,.045,.10,.22,'#dce9ee');box(-.06,.11,.15,.24,.04,.14,'#283f7a',.6);for(let i=0;i<4;i++){box(-.15+i*.06,.14,.15,.035,.012,.08,'#9bd5df',.8);rod([-.15+i*.06,.14,.093],[-.15+i*.06,.14,.055],.005,'#e6d1a2')}tree(-.23,.10);break;
 }
 }
 const base=C(w[4]),light=C(w[5]);
 sphere(0,0,0,R,R,R,base,.88,54,32,n=>{let t=.14+.13*Math.sin(n[1]*11+n[0]*3)+.04*Math.sin(n[0]*13+n[2]*5);return mix(base,light,clamp(t,0,.42))});
 // Bright but thin circuit/road ribbons under the raised world islands.
 for(let i=0;i<2;i++){let lat=i===0?-.18:.20,N=64,rad=R+.005;for(let j=0;j<N;j++){let th=j*2*PI/N,th2=(j+1)*2*PI/N,pt=(t,v)=>[Math.cos(t)*Math.cos(v)*rad,Math.sin(v)*rad,Math.sin(t)*Math.cos(v)*rad];quad(pt(th,lat-.013),pt(th2,lat-.013),pt(th2,lat+.013),pt(th,lat+.013),i===0?light:mix(light,base,.52),.7)}}
 const main=w[0]==='ship'?'port':w[0];
 site(37,0,()=>scene(main));site(-22,-54,()=>scene(w[0],true));site(-21,57,()=>scene(w[0],true));site(24,135,()=>scene(main));site(-28,-136,()=>scene(w[0],true));site(65,90,()=>{pad(.19,w[6]);solar(-.06,0);solar(.075,.02);tree(0,-.10,.7)});
 // Small surface lights give visible detail while turning.
 for(let i=0;i<29;i++){let lat=-58+rnd()*116,lon=-180+rnd()*360;site(lat,lon,()=>{sphere(0,.048,0,.015,.018,.015,i%3===0?'#e8e1ae':w[5],.70,7,5)})}
 return new Float32Array(a)
}
const rot=(yaw,pitch)=>{const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.cos(pitch),q=Math.sin(pitch);return new Float32Array([c,q*s,-p*s,0,p,q,s,-q*c,p*c])};
function renderer(cv,keep=false){
 let gl;try{gl=cv.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:keep,premultipliedAlpha:false})}catch{}if(!gl)return null;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 const vs=shader(gl.VERTEX_SHADER,`attribute vec3 P,N,C;attribute float M;uniform mat3 R;uniform float S,A;varying vec3 n,c,v;varying float m;void main(){v=R*P;n=R*N;c=C;m=M;gl_Position=vec4(v.x*S/A,v.y*S,-v.z*.26,1.-v.z*.105);}`);
 const fs=shader(gl.FRAGMENT_SHADER,`precision mediump float;varying vec3 n,c,v;varying float m;void main(){vec3 N=normalize(n),L=normalize(vec3(-.55,.82,.65)),V=normalize(vec3(0.,0.,5.)-v),H=normalize(L+V);float d=max(dot(N,L),0.),fill=max(dot(N,normalize(vec3(.65,-.25,.55))),0.),spec=pow(max(dot(N,H),0.),mix(18.,70.,m)),rim=pow(1.-max(dot(N,V),0.),2.6);vec3 col=c*(.55+.73*d+.15*fill)+vec3(.98,.98,1.)*spec*(.20+.46*m)+vec3(.15,.34,.53)*rim*.52;gl_FragColor=vec4(clamp(col,0.,1.),1.);}`);
 const prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);let buf=gl.createBuffer(),count=0;
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);for(let [n,k,o] of [['P',3,0],['N',3,12],['C',3,24],['M',1,36]]){let l=gl.getAttribLocation(prog,n);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,k,gl.FLOAT,false,40,o)}
 const uR=gl.getUniformLocation(prog,'R'),uS=gl.getUniformLocation(prog,'S'),uA=gl.getUniformLocation(prog,'A');
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
 return{load(data){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);count=data.length/10},draw(yaw,pitch,zoom){gl.viewport(0,0,cv.width,cv.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix3fv(uR,false,rot(yaw,pitch));const aspect=cv.width/Math.max(1,cv.height);gl.uniform1f(uA,aspect);gl.uniform1f(uS,.605*Math.min(1,aspect/.82)*zoom);gl.drawArrays(gl.TRIANGLES,0,count)},dispose(){gl.deleteBuffer(buf);gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext()}}
}
let rend=null,meshCache=new Map(),fallback=null,thumbDone=false,thumbWork=0,thumbTimer=0,thumbRenderer=null,thumbCanvas=null;
function getMesh(i){if(!meshCache.has(i)){meshCache.set(i,build(worlds[i]));if(meshCache.size>3)meshCache.delete(meshCache.keys().next().value)}return meshCache.get(i)}
function fallbackRender(){if(!fallback){fallback=d.createElement('canvas');fallback.setAttribute('aria-hidden','true');fallback.style.pointerEvents='none';canvas.after(fallback)}const g=fallback.getContext('2d'),W=canvas.width,H=canvas.height;fallback.width=W;fallback.height=H;const w=worlds[chosen],x=W/2,y=H/2,r=Math.min(W,H)*.31*zoom;let grad=g.createRadialGradient(x-r*.39,y-r*.44,r*.08,x,y,r);grad.addColorStop(0,w[5]);grad.addColorStop(.53,w[4]);grad.addColorStop(1,'#11253d');g.fillStyle=grad;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.strokeStyle=w[5];g.lineWidth=2;g.beginPath();g.ellipse(x,y,r*.99,r*.2,Math.sin(yaw)*.5,0,7);g.stroke();for(let i=0;i<12;i++){let a=yaw+i*PI/6;if(Math.cos(a)<0)continue;let xx=x+Math.sin(a)*r*.9,yy=y+Math.sin(pitch+i*.9)*r*.5;g.fillStyle=w[6];g.beginPath();g.ellipse(xx,yy,r*.1,r*.055,0,0,7);g.fill();g.fillStyle='#e4eef2';g.fillRect(xx-r*.04,yy-r*.10,r*.08,r*.10)}}
function init(){if(rend||fallback)return;try{rend=renderer(canvas);if(rend)rend.load(getMesh(chosen))}catch(e){console.warn('PROD planet renderer',e);rend=null}}
function resize(){if(!details.open)return;const r=canvas.getBoundingClientRect(),dpi=Math.min(devicePixelRatio||1,1.7);if(!r.width||!r.height)return;const W=Math.round(r.width*dpi),H=Math.round(r.height*dpi);if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;dirty=true}wake()}
function draw(){if(!canvas.width||!canvas.height)return;init();if(rend)rend.draw(yaw,pitch,zoom);else fallbackRender()}
function wake(){if(!frame&&details.open&&visible&&!d.hidden&&!dead)frame=requestAnimationFrame(tick)}
function tick(now){frame=0;if(!details.open||!visible||d.hidden||dead){last=0;return}let dt=last?Math.min(.05,(now-last)/1000):0;last=now;let spinning=auto&&!pointers.size&&now>holdUntil&&now-lastInput<300000&&!matchMedia('(prefers-reduced-motion: reduce)').matches;if(spinning){yaw+=dt*.18;dirty=true}if(dirty){draw();dirty=false}if(spinning||auto&&now-lastInput<300000)wake()}
function interacted(){lastInput=performance.now();holdUntil=lastInput+1200;dirty=true;wake()}
function paint(){q('.title').textContent=T('3D 星球生產選單','3D planet navigation','ម៉ឺនុយភព 3D');q('.state').textContent=details.open?T('收起 ▴','Collapse ▴','បិទ ▴'):T('展開 ▾','Expand ▾','បើក ▾');const w=worlds[chosen];q('.index').textContent=(chosen+1)+' / '+worlds.length;q('.caption b').textContent=name(w);q('.caption small').textContent=lang()===0?w[7]:w[8];q('.enter').href=links.get(w[0]);q('.enter').textContent=T('進入分頁 ↗','Open page ↗','បើកទំព័រ ↗');q('[data-a=spin]').textContent=auto?T('自旋：開','Spin: on','បង្វិល៖ បើក'):T('自旋：關','Spin: off','បង្វិល៖ បិទ');q('[data-a=spin]').setAttribute('aria-pressed',String(auto));q('[data-a=reset]').textContent=T('回正','Reset','កំណត់ឡើងវិញ');q('output').textContent=Math.round(zoom*100)+'%';q('.hint').textContent=T('拖曳星球旋轉 · 雙指或滾輪縮放 · 選其他星球 · 按「進入分頁」開啟','Drag to rotate · Pinch or wheel to zoom · Choose a planet · Open page to navigate','អូសដើម្បីបង្វិល · ពង្រីក · ជ្រើសភព · បើកទំព័រ');buttons.forEach((b,i)=>{b.querySelector('label').textContent=name(worlds[i]);b.setAttribute('aria-pressed',String(i===chosen));b.setAttribute('aria-label',name(worlds[i]))})}
function select(i){chosen=(i+worlds.length)%worlds.length;write(pickKey,worlds[chosen][0]);yaw=-.25;pitch=.13;zoom=1;if(rend)rend.load(getMesh(chosen));paint();interacted()}
function openPage(){const link=links.get(worlds[chosen][0]);if(link)location.href=link}
function setZoom(v){zoom=clamp(v,.63,1.65);paint();interacted()}
q('.prev').onclick=()=>select(chosen-1);q('.next').onclick=()=>select(chosen+1);
q('[data-a=spin]').onclick=()=>{auto=!auto;write(spinKey,auto?'1':'0');paint();interacted()};
q('[data-a=minus]').onclick=()=>setZoom(zoom/1.16);q('[data-a=plus]').onclick=()=>setZoom(zoom*1.16);
q('[data-a=reset]').onclick=()=>{yaw=-.25;pitch=.13;zoom=1;paint();interacted()};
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
 if(!thumbRenderer){thumbCanvas=d.createElement('canvas');thumbCanvas.width=thumbCanvas.height=128;try{thumbRenderer=renderer(thumbCanvas,true)}catch{}if(!thumbRenderer){thumbDone=true;return}}
 // Generate just one small preview per slice; let interaction and the main globe render between previews.
 const i=thumbWork;
 try{thumbRenderer.load(getMesh(i));thumbRenderer.draw(-.25,.13,1);let copy=d.createElement('canvas');copy.width=copy.height=128;copy.getContext('2d').drawImage(thumbCanvas,0,0);let im=d.createElement('img');im.alt='';im.src=copy.toDataURL('image/png');let mini=buttons[i].querySelector('.mini');mini.append(im);mini.classList.add('rendered')}catch(e){console.warn('Planet thumbnail',e)}
 thumbWork++;
 if(thumbWork>=worlds.length){thumbRenderer.dispose();thumbRenderer=null;thumbCanvas=null;thumbDone=true}else thumbTimer=setTimeout(thumbs,70)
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
