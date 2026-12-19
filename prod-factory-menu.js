/* PROD · 3D 西港廠區選單 v2 (20261219) — self-drawn 3D campus (Canvas 2D, no WebGL needed),
   menu labels on the buildings, cutaway view, and a factory mini game with unlimited continues.
   Collapsed by default; remembers open/closed (localStorage prod_factory_menu_open). No data access. */
(() => {
'use strict';
const host=document.getElementById('prod-factory-menu');if(!host||host.shadowRoot)return;document.getElementById('vhs-bar')?.after(host);host.dataset.noswipe='1';host.dataset.nobrick='1';
const items=[
 ['overview','總覽＋報告','Overview','ទិដ្ឋភាព','office'],
 ['orders','訂單與交期','Orders','ការបញ្ជាទិញ','office2'],
 ['plan','排單／產能','Planning','ផែនការ','planA'],
 ['output','生產實績','Production','ផលិតកម្ម','sewA'],
 ['style','款式／IE','Styles / IE','ម៉ូដ','sample'],
 ['fabric','布料／副料','Materials','ក្រណាត់','fabric'],
 ['ship','成品與出貨','Shipping','ដឹកជញ្ជូន','dock'],
 ['parts','零件','Parts','គ្រឿងបន្លាស់','parts'],
 ['tools','機台與器具','Equipment','ឧបករណ៍','tools'],
 ['erp','ERP','ERP','ERP','gate']
];
const links=new Map([...document.querySelectorAll('#hub8 a[href]')].map(a=>[new URL(a.href).hash.slice(1)||(/PSJERP/i.test(a.href)?'erp':''),a.href]));
const active=items.filter(x=>links.has(x[0]));
const root=host.attachShadow({mode:'open'});
root.innerHTML=`<style>
:host{display:block;margin:12px 16px;font-family:inherit;color:#14334a}*{box-sizing:border-box}[hidden]{display:none!important}
details{border:1px solid #9bb5c4;border-radius:14px;background:linear-gradient(180deg,#f7fbfc,#e9f2f4);overflow:hidden;box-shadow:0 6px 18px #18415a1f}
summary{list-style:none;cursor:pointer;padding:13px 16px;font-weight:800;font-size:16px;color:#fff;background:linear-gradient(120deg,#1b4d64,#2a6f7f 55%,#3d8a8a);display:flex;justify-content:space-between;align-items:center}
summary::-webkit-details-marker{display:none}summary:after{content:'⌄';font-size:22px}details[open] summary:after{content:'⌃'}
button,a{font:inherit;font-weight:650;touch-action:manipulation}
button{border:1px solid #b8cbd5;border-radius:10px;background:#fff;color:#153e56;padding:8px 10px;cursor:pointer;min-height:42px}
button[aria-pressed=true]{background:#1c6478;color:#fff;border-color:#1c6478}
.bar{display:flex;gap:6px;flex-wrap:wrap;padding:9px}.bar button{flex:1;white-space:nowrap;font-size:13px}
.stage{position:relative;height:min(clamp(340px,62vh,620px),calc(100dvh - 210px));min-height:300px;overflow:hidden;background:#cfe3ea;touch-action:none}
.stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
.labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.labels button{position:absolute;transform:translate(-50%,-100%);font:700 11px system-ui,sans-serif;color:#fff;background:#17465de8;border:1px solid #c5edf0;border-radius:8px;padding:5px 8px;min-height:28px;white-space:nowrap;box-shadow:0 3px 8px #1237;pointer-events:auto;cursor:pointer}
.pad{position:absolute;right:8px;bottom:8px;display:grid;grid-template-columns:repeat(2,40px);gap:5px}.pad button{min-height:38px;padding:0;background:#ffffffd9}
.gamehud{position:absolute;left:10px;right:10px;top:8px;display:flex;justify-content:space-between;gap:8px;color:#fff;font:800 13px system-ui;text-shadow:0 2px 4px #0008;pointer-events:none}
.gamectl{position:absolute;left:0;right:0;bottom:8px;display:flex;justify-content:center;gap:8px}.gamectl button{min-width:74px;background:#ffffffe6}
.msg{position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:10px;background:#0b2233a8;color:#fff;padding:16px}
.msg b{font-size:23px}.msg small{color:#d7ecf5;max-width:420px;justify-self:center;line-height:1.5}.msg button{justify-self:center;min-width:140px;background:#ffcc5c;border:0;color:#173044;font-weight:800}
.nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:6px;padding:10px}
.nav a{display:grid;place-items:center;text-align:center;min-height:40px;border:1px solid #bdcdd8;border-radius:9px;background:#fff;color:#163a50;text-decoration:none;font-size:13px}
.hint{font-size:12px;color:#496675;text-align:center;padding:0 10px 10px}
.stage:fullscreen{height:100%;width:100%}
</style><details><summary>🏭 3D 西港廠區選單</summary>
<div class="bar"><button id="full" aria-pressed="true"></button><button id="cut" aria-pressed="false"></button><button id="markers" aria-pressed="true"></button><button id="game" aria-pressed="false"></button><button id="screen" aria-label="全螢幕">⛶</button></div>
<div class="stage"><canvas tabindex="0" aria-label="VRT factory 3D"></canvas><div class="labels"></div>
<div class="pad"><button data-z="in">＋</button><button data-z="out">−</button><button data-z="home">⌂</button><button data-z="spin" aria-pressed="true">⟳</button></div>
<div class="gamehud" hidden><span id="gScore"></span><span id="gLevel"></span><span id="gLife"></span></div>
<div class="gamectl" hidden><button data-g="left">◀</button><button data-g="pause"></button><button data-g="right">▶</button></div>
<div class="msg" hidden><b></b><small></small><button></button></div></div>
<div class="nav"></div><div class="hint"></div></details>`;
const q=s=>root.querySelector(s),details=q('details'),stage=q('.stage'),canvas=q('canvas'),ctx=canvas.getContext('2d'),labels=q('.labels'),msg=q('.msg');
const lang=()=>{const l=document.documentElement.lang||'';return /^en/i.test(l)?1:/^km|^kh/i.test(l)?2:0};
const T=(z,e,k)=>[z,e,k||e][lang()];
const {sin,cos,min,max,hypot,abs,floor,random}=Math;
/* ---------- 3D campus model (metres; x east, z south, y up) ---------- */
let faces=[],cut=false,markers=true,mode='campus',yaw=-.72,pitch=.58,dist=170,spin=true,lastTouch=0;
const C={grass:'#7fae6a',grass2:'#6c9d5d',road:'#7d858b',line:'#e9e3c6',wallA:'#e8e1d2',wallB:'#d9e4e6',roofA:'#5f7f95',roofB:'#6f93a1',glass:'#8fc3d9',trim:'#2f5a6c',stone:'#a9a191',office:'#f3efe6',red:'#c9564a',tree:'#3f7f4d',tree2:'#5c9b5a',trunk:'#7a5537',water:'#9cc9de'};
const zones={};
function quad(p,col,opt={}){faces.push({p,col,...opt})}
function box(x,y,z,w,h,d,col,opt={}){ // x,z = centre; y = base
 const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,y1=y+h,top=opt.top||col,o={roof:opt.roof,inner:opt.inner};
 quad([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],top,{n:[0,1,0],...o});
 quad([[x0,y,z1],[x1,y,z1],[x1,y1,z1],[x0,y1,z1]],col,{n:[0,0,1],inner:opt.inner});
 quad([[x1,y,z0],[x0,y,z0],[x0,y1,z0],[x1,y1,z0]],col,{n:[0,0,-1],inner:opt.inner});
 quad([[x1,y,z1],[x1,y,z0],[x1,y1,z0],[x1,y1,z1]],col,{n:[1,0,0],inner:opt.inner});
 quad([[x0,y,z0],[x0,y,z1],[x0,y1,z1],[x0,y1,z0]],col,{n:[-1,0,0],inner:opt.inner});
}
function windows(x,z,w,d,y,h,rows,cols,side){ // window strips on a wall
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const yy=y+1.1+r*(h-1.6)/max(1,rows),hh=min(1.3,(h-1.8)/max(1,rows)*.7);
  if(side==='s'||side==='n'){const zz=side==='s'?z+d/2+.06:z-d/2-.06,sx=w/cols,xx=x-w/2+sx*(c+.5);quad([[xx-sx*.32,yy,zz],[xx+sx*.32,yy,zz],[xx+sx*.32,yy+hh,zz],[xx-sx*.32,yy+hh,zz]],C.glass,{n:[0,0,side==='s'?1:-1],win:1})}
  else{const xx=side==='e'?x+w/2+.06:x-w/2-.06,sz=d/cols,zz=z-d/2+sz*(c+.5);quad([[xx,yy,zz-sz*.32],[xx,yy,zz+sz*.32],[xx,yy+hh,zz+sz*.32],[xx,yy+hh,zz-sz*.32]],C.glass,{n:[side==='e'?1:-1,0,0],win:1})}
 }
}
function sawRoof(x,y,z,w,d,teeth,col){ // north-light sawtooth roof along x
 const s=w/teeth,z0=z-d/2,z1=z+d/2;
 for(let i=0;i<teeth;i++){const a=x-w/2+i*s,b=a+s,peak=y+2.4;
  quad([[a,y,z1],[b,peak,z1],[b,peak,z0],[a,y,z0]],col,{n:[-.7,.7,0],roof:1});
  quad([[b,peak,z0],[b,peak,z1],[b,y,z1],[b,y,z0]],C.glass,{n:[1,0,0],roof:1});
  quad([[a,y,z1],[b,y,z1],[b,peak,z1]],col,{n:[0,0,1],roof:1});
  quad([[b,y,z0],[a,y,z0],[b,peak,z0]],col,{n:[0,0,-1],roof:1});
 }
}
function tree(x,z,s=1){box(x,0,z,.6*s,2.2*s,.6*s,C.trunk);box(x,2*s,z,3.2*s,2.6*s,3.2*s,(floor(abs(x*7+z*3))%2)?C.tree:C.tree2,{top:C.tree2});box(x,4.4*s,z,2*s,1.6*s,2*s,C.tree2)}
function interior(x,z,w,d,y,rows){ // sewing lines visible in cutaway
 for(let r=0;r<rows;r++){const zz=z-d/2+d*(r+.5)/rows;box(x,y,zz,w*.86,.9,1.2,'#c8d3d6',{top:'#e6eef0',inner:1});for(let i=0;i<9;i++)box(x-w*.4+i*w*.1,y+.9,zz,.8,.6,.7,'#3f6f86',{inner:1})}
}
function building(x,y,z,w,h,d,wall,roofCol,teeth){ // walls (open when cut) + sawtooth roof
 const x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,y1=y+h;
 quad([[x0,y,z1],[x1,y,z1],[x1,y1,z1],[x0,y1,z1]],wall,{n:[0,0,1]});
 quad([[x1,y,z0],[x0,y,z0],[x0,y1,z0],[x1,y1,z0]],wall,{n:[0,0,-1]});
 quad([[x1,y,z1],[x1,y,z0],[x1,y1,z0],[x1,y1,z1]],wall,{n:[1,0,0]});
 quad([[x0,y,z0],[x0,y,z1],[x0,y1,z1],[x0,y1,z0]],wall,{n:[-1,0,0]});
 if(cut){quad([[x0,y+.03,z0],[x1,y+.03,z0],[x1,y+.03,z1],[x0,y+.03,z1]],'#dfe6e3',{n:[0,1,0],floor:1});interior(x,z,w,d,y,6)}
 else{quad([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],roofCol,{n:[0,1,0]});sawRoof(x,y1,z,w,d,teeth,roofCol)}
}
function build(){
 faces=[];
 // ground, roads, parking
 quad([[-110,0,-80],[110,0,-80],[110,0,85],[-110,0,85]],C.grass,{n:[0,1,0],ground:1});
 quad([[-110,.02,52],[110,.02,52],[110,.02,62],[-110,.02,62]],C.road,{n:[0,1,0],ground:1});
 quad([[-78,.02,-70],[-70,.02,-70],[-70,.02,62],[-78,.02,62]],C.road,{n:[0,1,0],ground:1});
 for(let i=-100;i<100;i+=9)quad([[i,.04,56.6],[i+4,.04,56.6],[i+4,.04,57.4],[i,.04,57.4]],C.line,{n:[0,1,0],ground:1});
 quad([[30,.03,38],[70,.03,38],[70,.03,51],[30,.03,51]],'#8c9399',{n:[0,1,0],ground:1});
 for(let i=0;i<9;i++)quad([[31+i*4.4,.05,38.4],[31.3+i*4.4,.05,38.4],[31.3+i*4.4,.05,46],[31+i*4.4,.05,46]],C.line,{n:[0,1,0],ground:1});
 quad([[-60,-3.98,-52],[50,-3.98,-52],[50,-3.98,-14],[-60,-3.98,-14]],C.grass2,{n:[0,1,0],ground:1});
 // perimeter wall + gate + guard house
 box(0,0,64,220,1.8,.5,C.stone);box(-74,0,64,9,2.8,.8,C.trim);
 box(-86,0,58,5,3.2,4,C.office,{top:C.red});windows(-86,58,5,4,0,3.2,1,2,'s');zones.gate=[-86,6,58];
 // Building A (main, higher ground) with sawtooth roof
 building(-8,0,18,96,8,34,C.wallA,C.roofA,12);
 windows(-8,18,96,34,0,8,1,16,'s');windows(-8,18,96,34,0,8,1,16,'n');windows(-8,18,96,34,0,8,1,5,'e');
 zones.sewA=[-28,11,18];zones.planA=[14,11,22];
 // Stone retaining wall garden between A and B (A about 4 m higher than B)
 box(-8,-4,-4,100,4,4,C.stone,{top:'#8fb37a'});for(let i=0;i<10;i++)tree(-52+i*10,-4,.55);
 // Building B (extension, lower)
 building(-4,-4,-32,88,7,30,C.wallB,C.roofB,11);
 windows(-4,-32,88,30,-4,7,1,14,'s');windows(-4,-32,88,30,-4,7,1,4,'w');
 zones.fabric=[-22,6,-32];zones.sample=[16,6,-34];
 // Office block (front annex, 2 floors)
 box(56,0,22,22,8,16,C.office,{top:'#c9d4d6'});windows(56,22,22,16,0,8,2,6,'s');windows(56,22,22,16,0,8,2,4,'e');
 box(56,8,22,8,2.2,6,C.trim);zones.office=[50,11,22];zones.office2=[63,11,26];
 // Warehouse + loading dock (shipping)
 box(62,0,-14,24,9,20,'#e5e8ea',{top:'#7896a3'});for(let i=0;i<3;i++)box(49.6,0,-20+i*6,.6,4,4,'#6d8a99');
 zones.dock=[62,12,-14];
 // Parts store, tools shed
 box(-62,0,-10,14,5,12,'#efe7d6',{top:'#9a7d5e'});windows(-62,-10,14,12,0,5,1,3,'s');zones.parts=[-62,7.5,-10];
 box(-60,0,30,12,4.5,14,'#e9eef0',{top:'#6b8e9b'});windows(-60,30,12,14,0,4.5,1,3,'e');zones.tools=[-60,7,30];
 // Water tower + flag
 box(84,0,40,1,12,1,C.trim);box(84,12,40,5,4,5,C.water,{top:'#c4e0ea'});
 box(40,0,57,.25,9,.25,'#d0d7da');quad([[40.1,7.2,57],[44,7.2,57],[44,9,57],[40.1,9,57]],C.red,{n:[0,0,1],flag:1});
 // Trees around
 for(const [x,z] of [[-96,-60],[-96,-40],[-96,-20],[-96,0],[-96,20],[-96,40],[90,-60],[92,-40],[92,10],[78,48],[-30,48],[-10,48],[10,48],[90,-20]])tree(x,z);
}
/* ---------- moving life ---------- */
const life={t:0,trucks:[{u:0,col:'#d9a441'},{u:.5,col:'#4f8db0'}],bikes:[{u:.2},{u:.7},{u:.45}],walkers:Array.from({length:10},(_,i)=>({u:i/10,lane:i%3}))};
function tempBox(x,y,z,w,h,d,col){const keep=faces;faces=[];box(x,y,z,w,h,d,col);const f=faces;faces=keep;return f}
function lifeFaces(){
 const out=[],L=life;
 const roadPos=u=>{u=(u%1+1)%1;return u<.6?[-100+u/.6*200,u<.3?55:59]:[-74,59-(u-.6)/.4*120]};
 for(const t of L.trucks){const u=(t.u%1+1)%1,[x,z]=roadPos(u),side=u>=.6;
  if(side)out.push(...tempBox(x,0,z,3,3.2,8,t.col),...tempBox(x,0,z-5,3,2.6,2.2,'#e9eef0'));
  else out.push(...tempBox(x,0,z,8,3.2,3,t.col),...tempBox(x+5,0,z,2.2,2.6,3,'#e9eef0'))}
 for(const b of L.bikes){const [x,z]=roadPos(b.u+.13);out.push(...tempBox(x,0,z+1.6,1.6,1.2,.5,'#2d3d4a'),...tempBox(x,1.1,z+1.6,.5,.9,.5,'#e8b07a'))}
 for(const w of L.walkers){const u=((w.u%1)+1)%1,x=-50+u*100,z=w.lane===0?-1.2:w.lane===1?2.5:46,y=w.lane===2?0:0,bob=abs(sin(L.t*8+w.u*20))*.2;
  out.push(...tempBox(x,y+bob,z,.6,1.1,.5,w.lane===2?'#3b6f9c':'#5b8fb3'),...tempBox(x,y+1.1+bob,z,.45,.5,.45,'#e0b089'))}
 return out;
}
/* ---------- projection + painter's render ---------- */
let W=0,H=0,dpr=1,cx=0,cyc=0,camF=1;
function setCam(){W=canvas.width;H=canvas.height;cx=W/2;cyc=H*.56;camF=min(W,H)*.95}
function camPos(){return [-sin(yaw)*cos(pitch)*dist,sin(pitch)*dist,cos(yaw)*cos(pitch)*dist]}
function proj(p){const x=p[0],y=p[1],z=p[2],c=cos(yaw),s=sin(yaw),x1=x*c+z*s,z1=-x*s+z*c,cp=cos(pitch),sp=sin(pitch),y2=y*cp-z1*sp,z2=y*sp+z1*cp,d=dist-z2,k=camF/max(8,d);return [cx+x1*k,cyc-y2*k,d]}
const sunDir=[-.45,.8,.4];
function shade(col,n){if(!n)return col;const l=max(0,n[0]*sunDir[0]+n[1]*sunDir[1]+n[2]*sunDir[2]);const f=.62+.45*l;const v=parseInt(col.slice(1),16);return 'rgb('+min(255,((v>>16)&255)*f|0)+','+min(255,((v>>8)&255)*f|0)+','+min(255,(v&255)*f|0)+')'}
function render(){
 if(!W)return;const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#9ccbe6');sky.addColorStop(.55,'#d8ecf3');sky.addColorStop(1,'#cfe3ea');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 for(let i=0;i<4;i++){const x=((life.t*8*dpr+i*260*dpr)%(W+300*dpr))-150*dpr,y=H*(.07+i*.045);ctx.fillStyle='#ffffffb8';ctx.beginPath();ctx.ellipse(x,y,60*dpr,14*dpr,0,0,7);ctx.ellipse(x+40*dpr,y-8*dpr,40*dpr,13*dpr,0,0,7);ctx.fill()}
 const all=faces.concat(lifeFaces()),cp=camPos(),list=[];
 for(const f of all){
  if(f.n&&!f.ground&&!f.floor){const c0=f.p[0];if((cp[0]-c0[0])*f.n[0]+(cp[1]-c0[1])*f.n[1]+(cp[2]-c0[2])*f.n[2]<=0)continue}
  const pts=f.p.map(proj);let z=0;for(const p of pts)z+=p[2];list.push({f,pts,z:z/pts.length+(f.ground?1e5:0)+(f.floor?50:0)})}
 list.sort((a,b)=>b.z-a.z);
 for(const {f,pts} of list){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();
  let col=f.win?f.col:shade(f.col,f.n);if(f.flag){col=sin(life.t*6)>0?'#c9564a':'#b84a40'}ctx.fillStyle=col;ctx.fill();
  if(!f.ground&&!f.win){ctx.strokeStyle='rgba(30,60,75,.22)';ctx.lineWidth=dpr*.7;ctx.stroke()}}
 placeLabels();
}
function placeLabels(){
 const bs=labels.children;if(!markers||mode!=='campus'){for(const b of bs)b.hidden=true;return}
 const occupied=[];
 for(const b of bs){const z=zones[b.dataset.zone];if(!z){b.hidden=true;continue}const p=proj(z);const x=p[0]/dpr,y=p[1]/dpr;if(p[2]<10||x<10||y<16||x>W/dpr-10||y>H/dpr){b.hidden=true;continue}
  let yy=y;while(occupied.some(o=>abs(o[0]-x)<72&&abs(o[1]-yy)<26))yy-=26;occupied.push([x,yy]);b.hidden=false;b.style.left=x+'px';b.style.top=yy+'px'}
}
for(const a of active){const b=document.createElement('button');b.type='button';b.dataset.zone=a[4];b.dataset.key=a[0];b.onclick=e=>{e.stopPropagation();location.href=links.get(a[0])};b.onpointerdown=e=>e.stopPropagation();labels.append(b)}
/* ---------- factory mini game: 出貨接接樂 (catch cartons with the forklift) ---------- */
const G={run:false,over:false,score:0,best:0,level:1,caught:0,life:3,lane:2,x:2,items:[],fx:[],t:0,spawn:0,truck:-1,flash:-9};
try{G.best=+localStorage.getItem('prod_game_best')||0}catch(_){}
const LANES=5,KINDS=[{k:'box',p:10,c:'#c8955a',w:6},{k:'roll',p:20,c:'#6aa2c9',w:3},{k:'gold',p:50,c:'#f2c84b',w:1},{k:'oil',p:0,c:'#2b2f33',w:2,bad:1}];
function gameReset(keep){if(!keep){G.score=0;G.level=1;G.caught=0}G.life=3;G.items=[];G.fx=[];G.over=false;G.spawn=.6}
function pickKind(){const tot=KINDS.reduce((a,k)=>a+k.w,0);let r=random()*tot;for(const k of KINDS){if((r-=k.w)<0)return k}return KINDS[0]}
function laneX(l,depth){const top=W*.36,bot=W*.06,wTop=W*.28,wBot=W*.88;return top+(bot-top)*depth+(wTop+(wBot-wTop)*depth)*(l+.5)/LANES}
function laneY(depth){return H*.17+H*.69*depth}
function pop(l,text,bad,big){G.fx.push({text,l,t:0,bad,big})}
let audio=null;function tone(f,len){try{audio??=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const o=audio.createOscillator(),g=audio.createGain(),n=audio.currentTime;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.05,n);g.gain.exponentialRampToValueAtTime(.001,n+len);o.connect(g).connect(audio.destination);o.start(n);o.stop(n+len)}catch(_){}}
function gameStep(dt){
 G.t+=dt;if(G.truck>=0)G.truck+=dt;if(G.truck>3.2)G.truck=-1;
 G.x+=(G.lane-G.x)*min(1,dt*14);
 for(const f of G.fx){f.t+=dt;if(f.vx!=null){f.x+=f.vx*dt;f.y+=f.vy*dt;f.vy+=600*dpr*dt}}G.fx=G.fx.filter(f=>f.t<1);
 if(!G.run||G.over)return;
 G.spawn-=dt;const speed=.26+G.level*.045;
 if(G.spawn<=0){G.spawn=max(.32,1.2-G.level*.07)*(.7+random()*.6);G.items.push({l:floor(random()*LANES),d:0,k:pickKind()})}
 for(const it of G.items)it.d+=dt*speed;
 for(const it of [...G.items]){if(it.d<.94)continue;const hit=abs(it.l-G.x)<.5;G.items.splice(G.items.indexOf(it),1);
  if(hit){if(it.k.bad){G.life--;G.flash=G.t;pop(it.l,'💥',1);tone(140,.25)}
   else{G.caught++;const pts=it.k.p*G.level;G.score+=pts;pop(it.l,'+'+pts);tone(it.k.k==='gold'?880:520+G.caught%5*60,.12);
    if(it.k.k==='gold')for(let i=0;i<16;i++)G.fx.push({x:laneX(it.l,.95),y:laneY(.95),vx:(random()-.5)*300*dpr,vy:-random()*300*dpr,t:0,c:'#ffe27a'});
    if(G.caught%15===0){G.level++;G.truck=0;pop(2,T('升級！第 '+G.level+' 關','LEVEL '+G.level+'!','កម្រិត '+G.level),0,1);[523,659,784].forEach((f,i)=>setTimeout(()=>tone(f,.12),i*110))}}}
  else if(!it.k.bad){G.life--;G.flash=G.t;pop(it.l,T('漏接','Miss','ខកខាន'),1);tone(180,.2)}
  if(G.score>G.best){G.best=G.score;try{localStorage.setItem('prod_game_best',String(G.best))}catch(_){}}
  if(G.life<=0){G.over=true;G.run=false;gameMsg();text()}}
 hud();
}
function gameRender(){
 const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#33495c');g.addColorStop(1,'#19242e');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#3e5a6d';ctx.fillRect(0,0,W,H*.17);for(let i=0;i<8;i++){ctx.fillStyle=i%2?'#c8955a':'#a77b48';ctx.fillRect(W*(.05+i*.12),H*.045,W*.09,H*.1)}
 if(G.truck>=0){const x=-W*.3+G.truck/3.2*W*1.6;ctx.fillStyle='#d9a441';ctx.fillRect(x,H*.06,W*.22,H*.08);ctx.fillStyle='#e9eef0';ctx.fillRect(x+W*.22,H*.08,W*.06,H*.06);ctx.fillStyle='#111';for(const o of [.04,.18,.25]){ctx.beginPath();ctx.arc(x+W*o,H*.145,H*.015,0,7);ctx.fill()}}
 ctx.beginPath();ctx.moveTo(W*.36,H*.17);ctx.lineTo(W*.64,H*.17);ctx.lineTo(W*.94,H*.86);ctx.lineTo(W*.06,H*.86);ctx.closePath();const fl=ctx.createLinearGradient(0,H*.17,0,H*.86);fl.addColorStop(0,'#4b5c67');fl.addColorStop(1,'#6b7d88');ctx.fillStyle=fl;ctx.fill();
 for(let i=0;i<=LANES;i++){ctx.strokeStyle='rgba(233,215,138,.45)';ctx.lineWidth=dpr;ctx.beginPath();ctx.moveTo(W*.36+W*.28*i/LANES,H*.17);ctx.lineTo(W*.06+W*.88*i/LANES,H*.86);ctx.stroke()}
 const roll=(G.t*(.26+G.level*.045))%.1;for(let d=roll;d<1;d+=.1){const y=laneY(d);ctx.strokeStyle='rgba(255,255,255,.1)';ctx.beginPath();ctx.moveTo(laneX(-.5,d),y);ctx.lineTo(laneX(LANES-.5,d),y);ctx.stroke()}
 for(const it of G.items){const x=laneX(it.l,it.d),y=laneY(it.d),s=(10+it.d*26)*dpr;ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(x,y+s*.55,s*.8,s*.2,0,0,7);ctx.fill();
  if(it.k.k==='roll'){ctx.fillStyle=it.k.c;ctx.beginPath();ctx.ellipse(x,y,s*.9,s*.45,0,0,7);ctx.fill();ctx.fillStyle='#e3f1fa';ctx.beginPath();ctx.ellipse(x+s*.75,y,s*.18,s*.42,0,0,7);ctx.fill()}
  else if(it.k.bad){ctx.fillStyle=it.k.c;ctx.fillRect(x-s*.45,y-s*.6,s*.9,s*1.1);ctx.fillStyle='#ffd23f';ctx.font='bold '+(s*.55|0)+'px system-ui';ctx.textAlign='center';ctx.fillText('⚠',x,y+s*.15)}
  else{ctx.fillStyle=it.k.c;ctx.fillRect(x-s*.6,y-s*.5,s*1.2,s*.9);ctx.fillStyle='rgba(0,0,0,.15)';ctx.fillRect(x-s*.6,y-s*.5,s*1.2,s*.2);ctx.strokeStyle='#5a3d1d';ctx.lineWidth=dpr;ctx.strokeRect(x-s*.6,y-s*.5,s*1.2,s*.9);if(it.k.k==='gold'){ctx.fillStyle='#fff';ctx.font='bold '+(s*.5|0)+'px system-ui';ctx.textAlign='center';ctx.fillText('★',x,y+s*.15)}}}
 const fx=laneX(G.x,.95),fy=laneY(.95),s=34*dpr;ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(fx,fy+s*.62,s,s*.22,0,0,7);ctx.fill();
 ctx.fillStyle='#f0b429';ctx.fillRect(fx-s*.7,fy-s*.2,s*1.4,s*.7);ctx.fillStyle='#2b3a46';ctx.fillRect(fx-s*.45,fy-s*.75,s*.9,s*.55);ctx.fillStyle='#9fd3ea';ctx.fillRect(fx-s*.35,fy-s*.68,s*.7,s*.35);
 ctx.fillStyle='#8a99a3';ctx.fillRect(fx-s*.75,fy-s*.55,s*.1,s*.9);ctx.fillRect(fx+s*.65,fy-s*.55,s*.1,s*.9);ctx.fillRect(fx-s*.75,fy-s*.62,s*1.5,s*.08);
 ctx.fillStyle='#111';for(const o of [-.45,.45]){ctx.beginPath();ctx.arc(fx+s*o,fy+s*.52,s*.16,0,7);ctx.fill()}
 for(const f of G.fx){if(f.text){ctx.globalAlpha=max(0,1-f.t);ctx.font='800 '+((f.big?26:18)*dpr|0)+'px system-ui';ctx.textAlign='center';ctx.lineWidth=4*dpr;ctx.strokeStyle='#0d1d29';const x=f.big?W/2:laneX(f.l,.9),y=(f.big?H*.45:laneY(.86))-f.t*60*dpr;ctx.strokeText(f.text,x,y);ctx.fillStyle=f.bad?'#ff8b7b':f.big?'#ffe27a':'#fff6c8';ctx.fillText(f.text,x,y)}else{ctx.globalAlpha=max(0,1-f.t);ctx.fillStyle=f.c;ctx.beginPath();ctx.arc(f.x,f.y,3*dpr,0,7);ctx.fill()}}ctx.globalAlpha=1;
 const fa=G.t-G.flash;if(fa>=0&&fa<.3){ctx.fillStyle='rgba(255,80,60,'+(.25*(1-fa/.3))+')';ctx.fillRect(0,0,W,H)}
}
function hud(){q('#gScore').textContent=T('分數 ','Score ','ពិន្ទុ ')+G.score.toLocaleString()+' · '+T('最高 ','Best ','ល្អបំផុត ')+G.best.toLocaleString();q('#gLevel').textContent=T('第 '+G.level+' 關','Lv '+G.level,'កម្រិត '+G.level);q('#gLife').textContent='❤'.repeat(max(0,G.life))}
function gameMsg(){const show=!G.run;msg.hidden=!show;if(!show)return;const b=msg.querySelector('b'),s=msg.querySelector('small'),btn=msg.querySelector('button');
 if(G.over){b.textContent=T('貨物掉太多了','Too many drops','ធ្លាក់ច្រើនពេក');s.textContent=T('無限接關：保留分數和關卡','Unlimited continues · keep score and level','បន្តគ្មានកំណត់');btn.textContent=T('接關繼續','Continue','បន្ត')}
 else if(G.score||G.caught){b.textContent=T('已暫停','Paused','ផ្អាក');s.textContent='';btn.textContent=T('繼續','Resume','បន្ត')}
 else{b.textContent=T('出貨接接樂','Carton Catch','ចាប់ប្រអប់');s.textContent=T('左右移動堆高機接住紙箱和布卷，避開 ⚠ 油桶；漏接扣愛心，每接 15 個升一關','Move the forklift to catch cartons and fabric rolls and avoid ⚠ oil drums. Every 15 catches is a new level.','ចាប់ប្រអប់ និងក្រណាត់ ជៀសវាងធុងប្រេង');btn.textContent=T('開始','Play','លេង')}}
msg.querySelector('button').onclick=()=>{if(G.over)gameReset(true);else if(!G.score&&!G.caught)gameReset(false);G.run=true;gameMsg();text();kick();canvas.focus({preventScroll:true})};
function move(d){G.lane=max(0,min(LANES-1,G.lane+d));kick()}
root.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{const g=b.dataset.g;if(g==='left')move(-1);else if(g==='right')move(1);else if(G.run){G.run=false;gameMsg();text()}else msg.querySelector('button').click()});
canvas.addEventListener('keydown',e=>{if(mode!=='game')return;if(e.key==='ArrowLeft'||e.key==='a'){e.preventDefault();move(-1)}if(e.key==='ArrowRight'||e.key==='d'){e.preventDefault();move(1)}if(e.key===' '){e.preventDefault();q('[data-g=pause]').click()}});
/* ---------- interaction: orbit / pinch / tap-to-move ---------- */
const ptr=new Map();let drag=null,pinch=0;
function laneAt(e){const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*dpr;let best=0,bd=1e9;for(let l=0;l<LANES;l++){const d=abs(laneX(l,.95)-x);if(d<bd){bd=d;best=l}}return best}
canvas.addEventListener('pointerdown',e=>{canvas.focus({preventScroll:true});ptr.set(e.pointerId,[e.clientX,e.clientY]);try{canvas.setPointerCapture(e.pointerId)}catch(_){}lastTouch=performance.now();
 if(mode==='game'){G.lane=laneAt(e);drag={game:1};kick();return}
 if(ptr.size===2){const [a,b]=[...ptr.values()];pinch=hypot(a[0]-b[0],a[1]-b[1]);drag=null}else drag={x:e.clientX,y:e.clientY,yaw,pitch}});
canvas.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,[e.clientX,e.clientY]);
 if(mode==='game'){if(drag?.game)G.lane=laneAt(e);return}
 if(ptr.size===2){const [a,b]=[...ptr.values()],d=hypot(a[0]-b[0],a[1]-b[1]);if(pinch&&d)dist=max(70,min(280,dist*pinch/d));pinch=d;kick();return}
 if(drag){yaw=drag.yaw+(e.clientX-drag.x)*.008;pitch=max(.18,min(1.35,drag.pitch+(e.clientY-drag.y)*.006));lastTouch=performance.now();kick()}});
for(const t of ['pointerup','pointercancel'])canvas.addEventListener(t,e=>{ptr.delete(e.pointerId);if(ptr.size<2)pinch=0;if(!ptr.size)drag=null});
canvas.addEventListener('wheel',e=>{if(mode!=='campus')return;e.preventDefault();dist=max(70,min(280,dist*(1+e.deltaY*.001)));kick()},{passive:false});
root.querySelectorAll('[data-z]').forEach(b=>b.onclick=()=>{const z=b.dataset.z;if(z==='in')dist=max(70,dist*.82);if(z==='out')dist=min(280,dist*1.2);if(z==='home'){yaw=-.72;pitch=.58;dist=170}if(z==='spin'){spin=!spin;b.setAttribute('aria-pressed',String(spin))}lastTouch=0;kick()});
/* ---------- loop ---------- */
let raf=0,last=0,visible=true;
function size(){const r=stage.getBoundingClientRect();dpr=min(2,devicePixelRatio||1);const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);if(w&&h&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h}setCam()}
function frame(t){raf=0;if(!details.open||document.hidden||!visible)return;if(last&&t-last<30){raf=requestAnimationFrame(frame);return}const dt=last?min(.05,(t-last)/1000):0;last=t;size();
 if(mode==='campus'){life.t+=dt;for(const k of life.trucks)k.u+=dt*.018;for(const k of life.bikes)k.u+=dt*.03;for(const w of life.walkers)w.u+=dt*.01;if(spin&&performance.now()-lastTouch>4000)yaw+=dt*.06;render()}
 else{gameStep(dt);gameRender()}
 raf=requestAnimationFrame(frame)}
function kick(){if(!raf&&details.open&&!document.hidden){last=0;raf=requestAnimationFrame(frame)}}
new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)kick()}).observe(stage);
document.addEventListener('visibilitychange',kick);
function text(){
 const l=lang();q('summary').textContent='🏭 '+T('3D 西港廠區選單','3D Sihanoukville factory','រោងចក្រ 3D');
 q('#full').textContent=T('完整廠房','Exterior','ខាងក្រៅ');q('#cut').textContent=T('剖面內部','Cutaway','ខាងក្នុង');q('#markers').textContent=T('選單標籤','Menu labels','ស្លាក');q('#game').textContent=mode==='game'?T('🏭 回廠區','🏭 Campus','🏭 រោងចក្រ'):T('🎮 小遊戲','🎮 Game','🎮 ហ្គេម');
 q('[data-g=pause]').textContent=G.run?T('暫停','Pause','ផ្អាក'):T('開始','Play','លេង');
 q('.hint').textContent=mode==='game'?T('點左右、拖曳或用 ← → 鍵移動堆高機・無限接關','Tap, drag or use ← → to move the forklift · unlimited continues','អូសដើម្បីផ្លាស់ទី'):T('拖曳旋轉・雙指縮放・點廠房上的標籤或下方選單','Drag to rotate · pinch to zoom · tap a label or the menu below','អូសដើម្បីបង្វិល · ប៉ះស្លាក');
 for(const b of labels.children)b.textContent=active.find(x=>x[0]===b.dataset.key)[l+1];
 for(const a of q('.nav').children)a.textContent=active.find(x=>x[0]===a.dataset.key)[l+1];
 hud();if(mode==='game')gameMsg()}
for(const a of active){const el=document.createElement('a');el.href=links.get(a[0]);el.dataset.key=a[0];q('.nav').append(el)}
function setMode(m){mode=m;const g=m==='game';if(g)for(const b of labels.children)b.hidden=true;labels.hidden=g;q('.gamehud').hidden=!g;q('.gamectl').hidden=!g;q('.pad').hidden=g;if(!g){msg.hidden=true;G.run=false}else gameMsg();q('#game').setAttribute('aria-pressed',String(g));text();kick()}
q('#full').onclick=()=>{cut=false;q('#full').setAttribute('aria-pressed','true');q('#cut').setAttribute('aria-pressed','false');if(mode!=='campus')setMode('campus');build();kick()};
q('#cut').onclick=()=>{cut=true;q('#full').setAttribute('aria-pressed','false');q('#cut').setAttribute('aria-pressed','true');if(mode!=='campus')setMode('campus');build();kick()};
q('#markers').onclick=()=>{markers=!markers;q('#markers').setAttribute('aria-pressed',String(markers));kick()};
q('#game').onclick=()=>setMode(mode==='game'?'campus':'game');
q('#screen').onclick=()=>document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen?.().catch(()=>{});
document.addEventListener('fullscreenchange',()=>{size();kick()});
details.addEventListener('toggle',()=>{try{localStorage.setItem('prod_factory_menu_open',details.open?'1':'0')}catch(_){}if(details.open){size();kick();if(innerWidth>=700)setTimeout(()=>{try{host.scrollIntoView({block:'nearest',behavior:'smooth'})}catch(_){}},80)}else G.run=false});
try{if(localStorage.getItem('prod_factory_menu_open')==='1')details.open=true}catch(_){}
// The page's own "全部收起 / Collapse all" also folds this menu (remembered as closed).
document.addEventListener('click',e=>{const b=e.target.closest?.('button');if(b&&/^(全部收起|Collapse all|បិទទាំងអស់)$/.test((b.textContent||'').trim())&&details.open)details.open=false},true);
new MutationObserver(text).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
build();text();new ResizeObserver(()=>{size();kick()}).observe(stage);
})();
