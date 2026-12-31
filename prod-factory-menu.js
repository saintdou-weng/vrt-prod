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
function build(w,low=false){
 let a=[],basis=null,origin=null,basisScale=1,seed=worlds.indexOf(w)+41;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const C=h=>typeof h==='string'?colors(h):h;
 function V(p,n,c,m){if(basis){let x=p[0]*basisScale,z=p[2]*basisScale,y=p[1]*basisScale+Math.sqrt(Math.max(.35,R*R-x*x-z*z))-R;p=add(origin,add(add(mul(basis[0],x),mul(basis[1],y)),mul(basis[2],z)));n=add(add(mul(basis[0],n[0]),mul(basis[1],n[1])),mul(basis[2],n[2]))}a.push(...p,...n,...c,m)}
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
  if(low&&n<50){n=Math.min(n,12);k=Math.min(k,8)}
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
 function scene(kind,small=false){let rr=small?.245:.365,land=w[6];if(kind==='port'){harbor();return}pad(rr,land);let c=w[5];if(small){
  arcRoad(.185,.035,.1,PI*1.38);
  switch(kind){
   case 'overview':glassTower(-.065,-.025,.056,.21,c);tower(.065,.022,.088,.16);fountain(-.10,.10,.035);break;
   case 'orders':warehouse(-.045,-.045,.19,.13,'#eadfd5',c);truck(.04,.11,'#cfbcdb');crate(.126,-.025,'#ecb57b');break;
   case 'plan':tower(-.08,-.06,.10,.18);for(let i=0;i<2;i++)for(let j=0;j<2;j++)roundedBox(.015+i*.061,.111,-.04+j*.064,.050,.035,.052,[c,'#bfe1c8'][(i+j)%2],.32,.007,3);solar(-.09,.11);break;
   case 'output':warehouse(-.045,-.045,.20,.15,'#f0f2e2','#639bb7');cyl(.10,.20,-.072,.023,.22,'#cedde1',.35,.017,22);truck(-.07,.12,'#b8dae6');break;
   case 'style':dome(-.065,-.045,.089);roundedBox(.07,.13,-.025,.12,.085,.10,'#edcedd',.4,.02,4);for(let j=0;j<3;j++)roundedBox(-.105+j*.072,.112,.105,.055,.03,.079,['#eec3a7','#b8d6d2','#c3ace0'][j],.38,.009,3);break;
   case 'fabric':warehouse(-.052,-.04,.19,.15,'#e5eadb','#8fba79');for(let j=0;j<3;j++)roll(-.08+j*.075,.12,['#d2bcde','#e7bf8b','#9bd3c6'][j]);break;
   case 'ship':roundedBox(-.08,.103,0,.14,.032,.23,'#cbceb4',.25,.015,4);boat(.09,.02,.61);for(let j=0;j<2;j++)crate(-.08,-.05+j*.06,'#d7ae7c',.044);break;
   case 'parts':gear(-.05,-.015,.075);robot(.06,.02);roundedBox(-.09,.13,.085,.11,.075,.076,'#dfa876',.36,.012,4);break;
   case 'tools':robot(-.07,-.035);gear(.07,.067,.061);solar(-.08,.12);break;
   case 'erp':glassTower(-.06,-.05,.06,.24,'#bdc8e8');tower(.074,.02,.08,.15);dome(-.075,.10,.054);break;
  }
  tree(.14,-.11,.7);shrub(.11,.13,.025);return
 }
 arcRoad(.30,.038,.20,PI*1.82);shrub(-.23,-.18,.028);shrub(.21,.20,.027);
 switch(kind){
  case 'overview':tower(-.10,-.09,.14,.31);glassTower(.09,-.12,.065,.28,'#b7d9e4');tower(.20,.015,.09,.18);road(-.025,.12,.49,.075);fountain(-.17,.21,.046);tree(-.24,.14);tree(.22,.14);solar(.05,.22);break;
  case 'orders':warehouse(-.08,-.09,.29,.18,'#f0e7db','#a77dc1');glassTower(.18,-.13,.045,.18,'#c6b7dd');road(0,.095,.49,.09);truck(-.11,.116,'#d3a9df');truck(.10,.116,'#8ac8dc');for(let j=0;j<3;j++)crate(.19,-.15+j*.07,['#efc391','#9ebfbd','#d99899'][j]);tree(-.24,.23);break;
  case 'plan':glassTower(-.16,-.12,.064,.25,'#b2d9e3');for(let i=0;i<3;i++)for(let j=0;j<3;j++){box(-.02+i*.083,.105,-.10+j*.083,.066,.03+(i+j)%3*.023,.066,['#4e9ed0','#f2d7a2','#79bac2'][(i+j)%3]);}road(-.02,.20,.43,.064);solar(-.19,.19);tree(.18,-.19);break;
  case 'output':factory(-.06,-.03);road(0,.18,.49,.075);truck(-.12,.18,'#b8dae6');for(let j=0;j<2;j++)crate(.19,.10+j*.065,'#d8bc91');tree(-.24,-.15);fence(0,-.25,.36);break;
  case 'style':dome(-.09,-.075,.14);roundedBox(.14,.155,-.095,.17,.13,.18,'#e9cae6',.46,.032,5);barrelRoof(.14,.22,-.095,.176,.182,.045,'#ae7fbd');for(let i=0;i<4;i++){let x=-.15+i*.092;box(x,.111,.14,.075,.033,.115,['#eec3a7','#a9d1d7','#c3ace0','#ee9aae'][i],.45);box(x,.130,.14,.043,.005,.087,'#eeeaf5')}tree(-.24,.18);break;
  case 'fabric':warehouse(-.08,-.10,.29,.20,'#e5eadb','#76a96f');for(let i=0;i<3;i++)for(let j=0;j<2;j++)roll(.02+i*.075,.07+j*.08,['#c9badf','#e3c08e','#8dc9cc'][(i+j)%3]);road(-.18,.11,.075,.24);tree(-.23,-.18);truck(-.09,.22,'#c2d2ab');break;
  case 'parts':warehouse(-.12,-.10,.24,.18,'#e3e8e6','#d78f5a');gear(.13,-.05,.105);gear(.13,.13,.078);robot(-.12,.135);road(0,.24,.35,.045);break;
  case 'tools':warehouse(-.13,-.11,.23,.17,'#e4e9e8','#8baebe');robot(.11,-.03);robot(-.07,.13);gear(.17,.13,.08);solar(-.20,.19);break;
  case 'erp':glassTower(-.13,-.13,.075,.31,'#d8ddf3');glassTower(.06,-.11,.080,.36,'#b9c5e8');tower(.19,.045,.10,.22,'#dce9ee');box(-.06,.11,.15,.24,.04,.14,'#283f7a',.6);for(let i=0;i<4;i++){box(-.15+i*.06,.14,.15,.035,.012,.08,'#9bd5df',.8);rod([-.15+i*.06,.14,.093],[-.15+i*.06,.14,.055],.005,'#e6d1a2')}tree(-.23,.10);break;
 }
 }
 const base=C(w[4]),light=C(w[5]);
 sphere(0,0,0,R,R,R,base,.88,54,32,n=>{let t=.14+.13*Math.sin(n[1]*11+n[0]*3)+.04*Math.sin(n[0]*13+n[2]*5);return mix(base,light,clamp(t,0,.42))});
 // Bright but thin circuit/road ribbons under the raised world islands.
 for(let i=0;i<2;i++){let lat=i===0?-.18:.20,N=64,rad=R+.005;for(let j=0;j<N;j++){let th=j*2*PI/N,th2=(j+1)*2*PI/N,pt=(t,v)=>[Math.cos(t)*Math.cos(v)*rad,Math.sin(v)*rad,Math.sin(t)*Math.cos(v)*rad];quad(pt(th,lat-.013),pt(th2,lat-.013),pt(th2,lat+.013),pt(th,lat+.013),i===0?light:mix(light,base,.52),.7)}}
 // Irregular, curved terrain mats: land masses follow the sphere rather than floating.
 function landPatch(lat,lon,radius,phase){
  lat*=PI/180;lon*=PI/180;
  const N=[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)],X=[Math.cos(lon),0,-Math.sin(lon)],Z=cross(X,N),steps=low?36:64,rings=low?5:7;
  const col=C(w[6]),coast=mix(col,C(w[5]),.37);
  const vertex=(j,k)=>{const t=j*PI*2/steps,r=radius*k/rings*(1+.11*Math.sin(t*3+phase)+.075*Math.cos(t*5+phase)),dir=add(mul(N,Math.cos(r)),mul(add(mul(X,Math.cos(t)),mul(Z,Math.sin(t))),Math.sin(r)));return {p:mul(dir,R+.008),n:dir}};
  for(let j=0;j<steps;j++)for(let k=0;k<rings;k++){const P=vertex(j,k),Q=vertex(j+1,k),U=vertex(j+1,k+1),Vv=vertex(j,k+1),color=k===rings-1?mix(coast,col,.30):mix(col,C('#dbe9c7'),.07+.022*Math.sin(j*.15+k*.55+phase));for(let v of [P,Q,U,P,U,Vv])V(v.p,v.n,color,.15)}
 }
 const locations=[[21,-9,.64],[-20,53,.35],[-39,-73,.34],[42,53,.35],[13,172,.62],[-34,112,.35],[58,-128,.28]];
 locations.forEach(([lat,lon,r],i)=>landPatch(lat,lon,r,w[0].length+i*1.7));
 const main=w[0]==='ship'?'port':w[0];
 site(21,-9,()=>scene(main),1.62);site(-20,53,()=>scene(w[0],true),1.22);site(-39,-73,()=>scene(w[0],true),1.10);site(42,53,()=>scene(w[0],true),1.12);site(13,172,()=>scene(main),1.49);site(-34,112,()=>scene(w[0],true),1.19);site(58,-128,()=>{pad(.19,w[6]);solar(-.06,0);solar(.075,.02);tree(0,-.10,.7)},1.05);
 // Small raised trees and hills scattered over the terrain edge, not all on pads.
 for(let j=0;j<8;j++){let t=j*PI/4;site(21+Math.sin(t)*27,-9+Math.cos(t)*35,()=>tree(0,0,.70),.85)}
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
 return{load(data){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);count=data.length/10},draw(yaw,pitch,zoom){gl.viewport(0,0,cv.width,cv.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix3fv(uR,false,rot(yaw,pitch));const aspect=cv.width/Math.max(1,cv.height);gl.uniform1f(uA,aspect);gl.uniform1f(uS,.68*Math.min(1,aspect/.82)*zoom);gl.drawArrays(gl.TRIANGLES,0,count)},dispose(){gl.deleteBuffer(buf);gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext()}}
}
let rend=null,meshCache=new Map(),fallback=null,thumbDone=false,thumbWork=0,thumbTimer=0,thumbRenderer=null,thumbCanvas=null,lastSoftware=0;
function getMesh(i,low=false){let k=i+'|'+Number(low);if(meshCache.has(k)){let v=meshCache.get(k);meshCache.delete(k);meshCache.set(k,v);return v}let v=build(worlds[i],low);meshCache.set(k,v);if(meshCache.size>4)meshCache.delete(meshCache.keys().next().value);return v}
// Software 3D fallback projects the same world geometry onto a 2D canvas.
function softwareRender(cv,index,yaw,pitch,zoom){
 const g=cv.getContext('2d'),W=cv.width,H=cv.height,mesh=getMesh(index,true),world=worlds[index],M=rot(yaw,pitch),A=W/H;
 if(!g||!W||!H)return;
 g.clearRect(0,0,W,H);
 const scale=.68*Math.min(1,A/.82)*zoom*H/2,cx=W/2,cy=H/2,rad=R*scale*1.008;
 const base=colors(world[4]),lite=colors(world[5]),rgb=(c,k=1)=>'rgb('+c.map(v=>Math.max(0,Math.min(255,Math.round(v*k*255)))).join(',')+')';
 let glow=g.createRadialGradient(cx-rad*.38,cy-rad*.43,rad*.01,cx,cy,rad);
 glow.addColorStop(0,rgb(mix(lite,[1,1,1],.40)));glow.addColorStop(.24,rgb(lite));glow.addColorStop(.65,rgb(base,1.18));glow.addColorStop(.93,rgb(base,.60));glow.addColorStop(1,rgb(mix(base,[.08,.18,.28],.55)));
 g.fillStyle=glow;g.beginPath();g.arc(cx,cy,rad,0,PI*2);g.fill();
 const rim=g.createRadialGradient(cx,cy,rad*.91,cx,cy,rad);rim.addColorStop(0,'#ffffff00');rim.addColorStop(1,'#d2f6ff50');g.fillStyle=rim;g.beginPath();g.arc(cx,cy,rad,0,PI*2);g.fill();
 // Transform each actual 3D triangle. The background sphere is a smooth gradient
 // to save CPU; all structures use the same mesh and camera as WebGL.
 const tri=[],tr=(x,y,z)=>[M[0]*x+M[3]*y+M[6]*z,M[1]*x+M[4]*y+M[7]*z,M[2]*x+M[5]*y+M[8]*z];
 const proj=p=>[cx+p[0]*scale/(1-p[2]*.105),cy-p[1]*scale/(1-p[2]*.105)];
 const L=unit([-.55,.82,.65]),F=unit([.65,-.25,.55]);
 for(let o=54*32*6*10;o<mesh.length;o+=30){
  const mx=(mesh[o]+mesh[o+10]+mesh[o+20])/3,my=(mesh[o+1]+mesh[o+11]+mesh[o+21])/3,mz=(mesh[o+2]+mesh[o+12]+mesh[o+22])/3;
  const v=tr(mx,my,mz),side=v[0]*v[0]+v[1]*v[1];
  if(v[2]<-.12&&side<R*R)continue;
  if(side<R*R&&v[2]<Math.sqrt(R*R-side)-.055)continue;
  const N=tr(...unit([(mesh[o+3]+mesh[o+13]+mesh[o+23])/3,(mesh[o+4]+mesh[o+14]+mesh[o+24])/3,(mesh[o+5]+mesh[o+15]+mesh[o+25])/3]));if(N[2]<-.17)continue;
  const a=proj(tr(mesh[o],mesh[o+1],mesh[o+2])),b=proj(tr(mesh[o+10],mesh[o+11],mesh[o+12])),c=proj(tr(mesh[o+20],mesh[o+21],mesh[o+22]));
  const area=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));if(area<.10)continue;
  const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2],sun=Math.max(0,dot(N,L)),fill=Math.max(0,dot(N,F)),shade=.54+.72*sun+.16*fill;
  const color=rgb([mesh[o+6],mesh[o+7],mesh[o+8]],shade);
  tri.push({z:v[2],a,b,c,color});
 }
 tri.sort((a,b)=>a.z-b.z);
 for(const t of tri){g.fillStyle=t.color;g.strokeStyle=t.color;g.lineWidth=.16;g.beginPath();g.moveTo(...t.a);g.lineTo(...t.b);g.lineTo(...t.c);g.closePath();g.fill();g.stroke()}
}
function fallbackRender(){if(!fallback){fallback=d.createElement('canvas');fallback.setAttribute('aria-hidden','true');fallback.style.pointerEvents='none';canvas.after(fallback)}const scale=Math.min(1,1.3/Math.min(devicePixelRatio||1,1.7)),W=Math.round(canvas.width*scale),H=Math.round(canvas.height*scale);if(fallback.width!==W||fallback.height!==H){fallback.width=W;fallback.height=H}softwareRender(fallback,chosen,yaw,pitch,zoom)}
function init(){if(rend||fallback)return;try{rend=renderer(canvas);if(rend)rend.load(getMesh(chosen))}catch(e){console.warn('PROD planet renderer',e);rend=null}}
function resize(){if(!details.open)return;const r=canvas.getBoundingClientRect(),dpi=Math.min(devicePixelRatio||1,1.7);if(!r.width||!r.height)return;const W=Math.round(r.width*dpi),H=Math.round(r.height*dpi);if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;dirty=true}wake()}
function draw(){if(!canvas.width||!canvas.height)return;init();if(rend)rend.draw(yaw,pitch,zoom);else fallbackRender()}
function wake(){if(!frame&&details.open&&visible&&!d.hidden&&!dead)frame=requestAnimationFrame(tick)}
function tick(now){frame=0;if(!details.open||!visible||d.hidden||dead){last=0;return}let dt=last?Math.min(.05,(now-last)/1000):0;last=now;let spinning=auto&&!pointers.size&&now>holdUntil&&now-lastInput<300000&&!matchMedia('(prefers-reduced-motion: reduce)').matches;if(spinning){yaw+=dt*.18;dirty=true}if(dirty&&(!fallback||now-lastSoftware>45)){draw();dirty=false;if(fallback)lastSoftware=now}if(dirty||spinning||auto&&now-lastInput<300000)wake()}
function interacted(){lastInput=performance.now();holdUntil=lastInput+1200;dirty=true;wake()}
function paint(){q('.title').textContent=T('3D 星球生產選單','3D planet navigation','ម៉ឺនុយភព 3D');q('.state').textContent=details.open?T('收起 ▴','Collapse ▴','បិទ ▴'):T('展開 ▾','Expand ▾','បើក ▾');const w=worlds[chosen];q('.index').textContent=(chosen+1)+' / '+worlds.length;q('.caption b').textContent=name(w);q('.caption small').textContent=lang()===0?w[7]:w[8];q('.enter').href=links.get(w[0]);q('.enter').textContent=T('進入分頁 ↗','Open page ↗','បើកទំព័រ ↗');q('[data-a=spin]').textContent=auto?T('自旋：開','Spin: on','បង្វិល៖ បើក'):T('自旋：關','Spin: off','បង្វិល៖ បិទ');q('[data-a=spin]').setAttribute('aria-pressed',String(auto));q('[data-a=reset]').textContent=T('回正','Reset','កំណត់ឡើងវិញ');q('output').textContent=Math.round(zoom*100)+'%';q('.hint').textContent=T('拖曳星球旋轉 · 雙指或滾輪縮放 · 選其他星球 · 按「進入分頁」開啟','Drag to rotate · Pinch or wheel to zoom · Choose a planet · Open page to navigate','អូសដើម្បីបង្វិល · ពង្រីក · ជ្រើសភព · បើកទំព័រ');buttons.forEach((b,i)=>{b.querySelector('label').textContent=name(worlds[i]);b.setAttribute('aria-pressed',String(i===chosen));b.setAttribute('aria-label',name(worlds[i]))})}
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
 try{if(thumbRenderer.software)softwareRender(thumbCanvas,i,-.25,.13,1);else{thumbRenderer.load(getMesh(i));thumbRenderer.draw(-.25,.13,1)}let copy=d.createElement('canvas');copy.width=copy.height=128;copy.getContext('2d').drawImage(thumbCanvas,0,0);let im=d.createElement('img');im.alt='';im.src=copy.toDataURL('image/png');let mini=buttons[i].querySelector('.mini');mini.append(im);mini.classList.add('rendered')}catch(e){console.warn('Planet thumbnail',e)}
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

