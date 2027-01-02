/* PDF → 文字（保留一行一行的位置）。給有文字層、字型用 ToUnicode 對照的 PDF（供應商發票）用；掃描檔沒有文字，回空字串。
   只讀，不執行 PDF 裡任何內容；物件數、解壓大小都有上限。讀不懂就回空字串，由呼叫端留待核，不猜。 */
import zlib from 'node:zlib';
const MAX_STREAM=8*1048576,MAX_OBJECTS=20000;
const WS='\\x00\\t\\n\\f\\r ';
function inflate(b){try{return zlib.inflateSync(b,{maxOutputLength:MAX_STREAM})}catch{try{return zlib.inflateSync(b,{maxOutputLength:MAX_STREAM,finishFlush:zlib.constants.Z_SYNC_FLUSH})}catch{return null}}}
function readObjects(buf){
 const src=buf.toString('latin1'),objs=new Map();let m;const re=/(\d+)\s+(\d+)\s+obj\b/g;
 while((m=re.exec(src))){
  if(objs.size>MAX_OBJECTS)return null;
  const start=re.lastIndex,end=src.indexOf('endobj',start);if(end<0)break;
  const s=src.slice(start,end).search(/\bstream\r?\n/);let dict,stream=null,next=end+6;
  if(s>=0){
   dict=src.slice(start,start+s);let b=start+s+6;if(src[b]==='\r')b++;if(src[b]==='\n')b++;
   const len=Number((dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)||[])[1]);
   let e=Number.isFinite(len)&&/^\s*endstream/.test(src.slice(b+len,b+len+14))?b+len:src.indexOf('endstream',b);
   if(e<0)break;stream=buf.subarray(b,e);const z=src.indexOf('endobj',e);next=z<0?e:z+6;
  }else dict=src.slice(start,end);
  objs.set(Number(m[1]),{dict,stream});re.lastIndex=next;
 }
 // 壓縮在物件流裡的物件
 for(const o of [...objs.values()])if(o.stream&&/\/Type\s*\/ObjStm\b/.test(o.dict)){
  const d=data(o);if(!d)continue;const t=d.toString('latin1'),n=Number((o.dict.match(/\/N\s+(\d+)/)||[])[1])||0,first=Number((o.dict.match(/\/First\s+(\d+)/)||[])[1])||0;
  const head=t.slice(0,first).trim().split(/\s+/).map(Number);
  for(let i=0;i<n&&i*2+1<head.length;i++){const a=first+head[i*2+1],b=i+1<n?first+head[i*2+3]:t.length;if(!objs.has(head[i*2]))objs.set(head[i*2],{dict:t.slice(a,b),stream:null});}
 }
 return objs;
}
function data(o){if(!o?.stream)return null;if(!/\/Filter/.test(o.dict))return o.stream;return /\/Filter\s*\[?\s*\/FlateDecode\s*\]?/.test(o.dict)?inflate(o.stream):null}
// 取字典裡某個鍵的內容（字典、陣列、參照都可）
function value(d,key){
 const m=new RegExp('/'+key+'(?=[\\s/<\\[(\\d])').exec(d);if(!m)return '';let i=m.index+m[0].length;while(new RegExp('['+WS+']').test(d[i]||''))i++;
 if(d.startsWith('<<',i)){let n=0;for(let j=i;j<d.length;j++){if(d.startsWith('<<',j)){n++;j++}else if(d.startsWith('>>',j)){n--;j++;if(!n)return d.slice(i,j+1)}}return ''}
 if(d[i]==='['){let n=0;for(let j=i;j<d.length;j++){if(d[j]==='[')n++;else if(d[j]===']'&&!--n)return d.slice(i,j+1)}return ''}
 return (/^(\d+\s+\d+\s+R|[^\s/<>\[\]]+|\/[^\s/<>\[\]]+)/.exec(d.slice(i))||[''])[0];
}
const ref=v=>{const m=/^(\d+)\s+\d+\s+R/.exec(v);return m?Number(m[1]):null};
function resolve(objs,v){const r=ref(v);return r==null?v:objs.get(r)?.dict||''}
const uni=h=>{let s='';for(let i=0;i+4<=h.length;i+=4)s+=String.fromCharCode(parseInt(h.slice(i,i+4),16));return s};
function cmap(text){
 const map=new Map();let bytes=1;
 const cs=/begincodespacerange\s*<([0-9A-Fa-f]+)>/.exec(text);if(cs)bytes=cs[1].length/2;
 for(const b of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))for(const m of b[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g))map.set(parseInt(m[1],16),uni(m[2]));
 for(const b of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))for(const m of b[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g)){
  const a=parseInt(m[1],16),z=Math.min(parseInt(m[2],16),a+65535);
  if(m[3]){const base=m[3].slice(0,-4),last=parseInt(m[3].slice(-4),16);for(let c=a;c<=z;c++)map.set(c,uni(base)+String.fromCharCode(last+c-a));}
  else [...m[4].matchAll(/<([0-9A-Fa-f]+)>/g)].forEach((x,i)=>map.set(a+i,uni(x[1])));
 }
 return {map,bytes};
}
function fontWidths(objs,dict){
 const w=new Map();let missing=500;
 const desc=value(dict,'DescendantFonts');
 if(desc){
  const d=resolve(objs,(/\d+\s+\d+\s+R/.exec(resolve(objs,desc))||[''])[0]);missing=Number(value(d,'DW'))||1000;
  const t=resolve(objs,value(d,'W')).replace(/^\[|\]$/g,'');
  for(const m of t.matchAll(/(\d+)\s*\[([^\]]*)\]|(\d+)\s+(\d+)\s+(-?[\d.]+)/g)){if(m[1])m[2].trim().split(/\s+/).forEach((x,i)=>w.set(+m[1]+i,+x));else for(let c=+m[3];c<=+m[4]&&c-m[3]<65536;c++)w.set(c,+m[5]);}
 }else{const first=Number(value(dict,'FirstChar'))||0;resolve(objs,value(dict,'Widths')).replace(/[[\]]/g,' ').trim().split(/\s+/).forEach((x,i)=>{if(x&&Number.isFinite(+x))w.set(first+i,+x)})}
 return c=>w.get(c)??missing;
}
function literal(s){
 const out=[];for(let i=0;i<s.length;i++){if(s[i]!=='\\'){out.push(s.charCodeAt(i));continue}
  const c=s[++i],o=/^[0-7]{1,3}/.exec(s.slice(i,i+3));if(o){out.push(parseInt(o[0],8)&255);i+=o[0].length-1}
  else if(c==='\r'){if(s[i+1]==='\n')i++}else if(c!=='\n')out.push(({n:10,r:13,t:9,b:8,f:12})[c]??c.charCodeAt(0));}
 return out;
}
function* tokens(t){
 let i=0;while(i<t.length){const c=t[i];
  if(/[\x00\t\n\f\r ]/.test(c)){i++;continue}if(c==='%'){while(i<t.length&&!/[\r\n]/.test(t[i]))i++;continue}
  if(c==='('){let n=1,j=i+1;for(;j<t.length&&n;j++){if(t[j]==='\\')j++;else if(t[j]==='(')n++;else if(t[j]===')')n--}yield {s:literal(t.slice(i+1,j-1))};i=j;continue}
  if(t.startsWith('<<',i)||t.startsWith('>>',i)){yield {op:t.slice(i,i+2)};i+=2;continue}
  if(c==='<'){const j=t.indexOf('>',i);if(j<0)return;const h=t.slice(i+1,j).replace(/\s/g,'');yield {s:(h.length%2?h+'0':h).match(/../g)?.map(x=>parseInt(x,16))||[]};i=j+1;continue}
  if(c==='['||c===']'||c==='{'||c==='}'){yield {op:c};i++;continue}
  const m=/^\/?[^\x00\t\n\f\r ()<>[\]{}/%]*/.exec(t.slice(i,i+300)),w=m[0]||c;i+=w.length;
  if(w[0]==='/')yield {name:w.slice(1)};else if(/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w))yield {n:+w};
  else{yield {op:w};if(w==='ID'){const e=t.slice(i).search(/[\s]EI(?=[\s]|$)/);if(e<0)return;i+=e+3}}
 }
}
const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];
function pagePieces(objs,content,resources,fontCache,depth=0,ctm0=[1,0,0,1,0,0]){
 const out=[],fonts=resolve(objs,value(resources,'Font')),xobj=resolve(objs,value(resources,'XObject'));
 let ctm=ctm0,stack=[],tm=[1,0,0,1,0,0],lm=tm,font=null,size=1,lead=0,tc=0,tw=0,tz=1,rise=0,args=[],arr=null;
 const load=name=>{const v=value(fonts,name),key=v||name;if(!fontCache.has(key)){const d=resolve(objs,v),u=ref(value(d,'ToUnicode')),c=u!=null?data(objs.get(u)):null,wide=/\/Subtype\s*\/Type0\b/.test(d),cm=c?cmap(c.toString('latin1')):null;fontCache.set(key,{cm:cm&&cm.map.size?cm:null,bytes:wide?2:1,width:fontWidths(objs,d)})}return fontCache.get(key)};
 const show=s=>{if(!font)return;let text='',adv=0;for(let i=0;i<s.length;i+=font.bytes){const c=font.bytes===2?(s[i]<<8)|(s[i+1]||0):s[i];text+=font.cm?font.cm.map.get(c)??'':font.bytes===1?String.fromCharCode(c):'';adv+=(font.width(c)/1000*size+tc+(font.bytes===1&&c===32?tw:0))*tz;}
  const p=mul([1,0,0,1,0,rise],mul(tm,ctm)),q=mul([1,0,0,1,adv,0],mul(tm,ctm));if(text)out.push({x:p[4],x2:q[4],y:p[5],h:Math.abs(size*Math.hypot(p[2],p[3]))||1,text});tm=mul([1,0,0,1,adv,0],tm);};
 const nl=(x,y)=>{lm=mul([1,0,0,1,x,y],lm);tm=lm};
 for(const k of tokens(content)){
  if(arr){if(k.op===']'){args.push({arr});arr=null}else arr.push(k);continue}if(k.op==='['){arr=[];continue}if(!k.op){args.push(k);continue}
  const a=args.map(x=>x.n);
  switch(k.op){
   case 'q':stack.push([ctm,font,size,lead,tc,tw,tz,rise]);break;case 'Q':if(stack.length)[ctm,font,size,lead,tc,tw,tz,rise]=stack.pop();break;
   case 'cm':if(a.length>=6)ctm=mul(a.slice(-6),ctm);break;case 'BT':tm=lm=[1,0,0,1,0,0];break;
   case 'Tf':font=load(args[0]?.name||'');size=a[1]||1;break;case 'TL':lead=a[0]||0;break;case 'Tc':tc=a[0]||0;break;case 'Tw':tw=a[0]||0;break;case 'Tz':tz=(a[0]||100)/100;break;case 'Ts':rise=a[0]||0;break;
   case 'Tm':if(a.length>=6)tm=lm=a.slice(-6);break;case 'Td':nl(a[0]||0,a[1]||0);break;case 'TD':lead=-(a[1]||0);nl(a[0]||0,a[1]||0);break;case 'T*':nl(0,-lead);break;
   case 'Tj':if(args[0]?.s)show(args[0].s);break;case "'":nl(0,-lead);if(args[0]?.s)show(args[0].s);break;case '"':tw=a[0]||0;tc=a[1]||0;nl(0,-lead);if(args[2]?.s)show(args[2].s);break;
   case 'TJ':for(const e of args[0]?.arr||[]){if(e.s)show(e.s);else if(e.n!=null)tm=mul([1,0,0,1,-e.n/1000*size*tz,0],tm)}break;
   case 'Do':{const o=objs.get(ref(value(xobj,args[0]?.name||'')));if(depth<4&&o&&/\/Subtype\s*\/Form\b/.test(o.dict)){const d=data(o),mx=value(o.dict,'Matrix').replace(/[[\]]/g,' ').trim().split(/\s+/).map(Number);if(d)out.push(...pagePieces(objs,d.toString('latin1'),resolve(objs,value(o.dict,'Resources'))||resources,fontCache,depth+1,mx.length===6&&mx.every(Number.isFinite)?mul(mx,ctm):ctm))}break}
  }args=[];
 }
 return out;
}
// 連著畫的字先接成一段，段與段再依位置排；欄位互相壓到時字才不會交錯
function runs(pieces){
 const out=[];let r=null;
 for(const p of pieces){if(r&&Math.abs(r.y-p.y)<p.h*0.1&&p.x-r.x2>-p.h*0.25&&p.x-r.x2<p.h*0.8){if(p.x-r.x2>p.h*0.15)r.text+=' ';r.text+=p.text;r.x2=p.x2}else out.push(r={...p})}
 return out;
}
function lines(raw){
 const pieces=runs(raw);
 const rows=[];for(const p of pieces.slice().sort((a,b)=>b.y-a.y||a.x-b.x)){const r=rows.find(r=>Math.abs(r.y-p.y)<=Math.min(r.h,p.h)*0.4);if(r)r.items.push(p);else rows.push({y:p.y,h:p.h,items:[p]});}
 return rows.sort((a,b)=>b.y-a.y).map(r=>{let s='',end=null;for(const p of r.items.sort((a,b)=>a.x-b.x)){if(end!=null){const gap=p.x-end;if(gap>p.h*1.2||gap<-p.h*0.25)s+='   ';else if(gap>p.h*0.15)s+=' '}s+=p.text;end=Math.max(end??p.x2,p.x2)}return s.trimEnd()}).filter(s=>s.trim());
}
export function pdfLayoutText(bytes,{maxPages=30}={}){
 const buf=Buffer.from(bytes);if(buf.subarray(0,5).toString('latin1')!=='%PDF-')return '';
 try{
  const objs=readObjects(buf);if(!objs)return '';
  const cat=[...objs.values()].find(o=>/\/Type\s*\/Catalog\b/.test(o.dict)),pages=[],seen=new Set();
  const walk=(id,inherit)=>{if(id==null||seen.has(id)||pages.length>=maxPages)return;seen.add(id);const o=objs.get(id);if(!o)return;const res=value(o.dict,'Resources')||inherit;
   if(/\/Type\s*\/Pages\b/.test(o.dict)){for(const m of resolve(objs,value(o.dict,'Kids')).matchAll(/(\d+)\s+\d+\s+R/g))walk(+m[1],res)}else pages.push({dict:o.dict,res})};
  if(cat)walk(ref(value(cat.dict,'Pages')),'');
  const fontCache=new Map(),out=[];
  for(const p of pages){
   const c=value(p.dict,'Contents'),list=c[0]==='['?c:/^\[/.test(resolve(objs,c).trim())?resolve(objs,c):c;
   const text=[...list.matchAll(/(\d+)\s+\d+\s+R/g)].map(m=>data(objs.get(+m[1]))?.toString('latin1')||'').join('\n');
   out.push(lines(pagePieces(objs,text,resolve(objs,p.res),fontCache)).join('\n'));
  }
  return out.join('\n').trim();
 }catch{return ''}
}
