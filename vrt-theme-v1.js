/* VRT 淡色／深色 v1.0（2026-11-12）Paul 11/12：背景色像 PSJERP 一樣可選淡色或深色。
   每一頁載入這支：讀 localStorage 'vrt_theme'（'light'／'dark'；沒設定＝照頁面原本的樣子）。
   舊頁面有的原本是深色、有的是淡色 → 量頁面底色，跟選的不一樣就整頁反相（圖片再反回來），不用改每一頁的 CSS。
   在入口或 8 個入口頁按 ☀️／🌙 切換，其他開著的頁面（包含入口頁裡的分頁）會跟著換。資料不動。 */
(function(){
  if(window.VRTTheme)return;
  var KEY='vrt_theme';
  function get(){try{return localStorage.getItem(KEY)||''}catch(e){return ''}}
  function set(v){try{localStorage.setItem(KEY,v)}catch(e){}apply()}
  var css='html.vrt-inv{filter:invert(1) hue-rotate(180deg);background:#fff!important}'+
          'html.vrt-inv img,html.vrt-inv video,html.vrt-inv picture,html.vrt-inv .vrt-noinv,html.vrt-inv [style*="background-image: url"],html.vrt-inv [style*="background-image:url"],html.vrt-inv [style*="url(\\"data:image"],html.vrt-inv [style*="url(data:image"],html.vrt-inv [style*="url(\\"blob:"],html.vrt-inv [data-mph],html.vrt-inv [data-ph],html.vrt-inv .emp-photo,html.vrt-inv .sh-photo{filter:invert(1) hue-rotate(180deg)}';
  function lum(c){var m=String(c||'').match(/\d+(\.\d+)?/g);if(!m||m.length<3)return null;if(m.length>3&&+m[3]===0)return null;
    return (0.2126*m[0]+0.7152*m[1]+0.0722*m[2])/255}
  function nativeDark(){var h=document.documentElement;if(h.hasAttribute('data-vrt-native'))return h.getAttribute('data-vrt-native')==='dark';
    var was=h.classList.contains('vrt-inv');if(was)h.classList.remove('vrt-inv');
    var L=null;try{L=lum(getComputedStyle(document.body).backgroundColor);if(L==null)L=lum(getComputedStyle(h).backgroundColor)}catch(e){}
    if(was)h.classList.add('vrt-inv');if(L==null)L=1;if(document.readyState==='complete')h.setAttribute('data-vrt-native',L<0.45?'dark':'light');return L<0.45}
  function apply(){
    var h=document.documentElement;if(!document.body)return;
    if(h.hasAttribute('data-vrt-themed'))return; /* 自己有淡／深兩套樣式的頁（入口頁）不反相 */
    if(!document.getElementById('vrt-theme-css')){var s=document.createElement('style');s.id='vrt-theme-css';s.textContent=css;(document.head||h).appendChild(s)}
    var t=get(),dark=nativeDark();
    h.classList.toggle('vrt-inv',(t==='light'&&dark)||(t==='dark'&&!dark));
  }
  window.VRTTheme={get:get,set:set,apply:apply,toggle:function(){var t=get();if(!t){var d=nativeDark();t=d?'dark':'light'}set(t==='dark'?'light':'dark');return get()}};
  window.addEventListener('storage',function(e){if(e.key===KEY)apply()});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){apply();setTimeout(apply,400)});else{apply();setTimeout(apply,400)}
})();
/* v4.34（Paul 11/14）每一頁都載入「點了就連」：表格裡的款號／PO／線別／日期／客戶／料號／機台可點，開相關資訊卡 */
/* v4.52 異常提醒：每頁都載（款號／PO／機台旁出現 ⚠️） */(function(){try{if(window.VRTAnomaly||document.querySelector('script[src*="vrt-anomaly-v1.js"]'))return;var s=document.createElement('script');s.src='vrt-anomaly-v1.js?v=1.0.0';(document.head||document.documentElement).appendChild(s)}catch(e){}})();
(function(){try{if(window.VRTLink||document.querySelector('script[src*="vrt-link-v1.js"]'))return;var s=document.createElement('script');s.src='vrt-link-v1.js?v=4.34.0';(document.head||document.documentElement).appendChild(s)}catch(e){}})();
/* v4.47（Paul 11/22）每一頁上方都有 🎵 放鬆音樂的 ON/OFF 小開關（預設關）；程式共用 PSJERP 的 music.js，各平台同一份 */
(function(){try{if(window.__VRT_MUSIC||document.querySelector('script[src*="/PSJERP/music.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/PSJERP/music.js?v=20261222.ink2&h='+Math.floor(Date.now()/36e5);s.defer=true;(document.head||document.documentElement).appendChild(s)}catch(e){}})();

/* legible：字與底色對比不足自動加深、卡片微浮（Paul 11/27）。一支檔案在 ac-admin/shared/legible.js */(function(){try{if(window.VRTLegible||document.querySelector('script[src*="legible.js"]'))return;var s=document.createElement("script");s.src="https://saintdou-weng.github.io/ac-admin/shared/legible.js?v=1.2.0";s.async=true;(document.head||document.documentElement).appendChild(s)}catch(e){}})();

/* 2026-11-30 Paul：卡片傾斜、吸頂導航、平滑滾動（共用 ac-admin/shared/motion-fx.js） */
(function(){try{if(window.VRTMotionFx||document.querySelector('script[src*="motion-fx.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/motion-fx.js?v=1';s.defer=true;(document.head||document.documentElement).appendChild(s)}catch(_){}})();

/* 2026-11-30：localStorage 空間守門（備份搬進 IndexedDB、滿了自動騰空間，不刪資料） */
(function(){try{if(window.VRTLsVault||document.querySelector('script[src*="ls-guard.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/ls-guard.js?v=1';(document.head||document.documentElement).appendChild(s)}catch(_){}})();

/* VRT shared UI standard 20261205.12 */
(function(){if(window.VRTUIStandard12||document.querySelector('script[src*="vrt-ui-standard-v12.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/vrt-ui-standard-v12.js?v=20261205.12';s.defer=true;(document.head||document.documentElement).appendChild(s)})();

/* V20261206.18: PROD local unified palette, independent from shared rollout */

/* V20261205.14 - opt-in appearance, no business data or network writes. */
(function(){'use strict';const w=window,d=document,H=d.documentElement,site=location.pathname.split('/')[1]?.toLowerCase();if(site!=='vrt-prod'||w.VRTSurface14)return;try{if(w.parent!==w&&/\/(?:PSJERP|psjhr)\//i.test(w.parent.location.pathname))return}catch(_){}w.VRTSurface14=true;
const K='vrt_surface14_'+site,defaults={depth:'keep',material:'keep',scene:'keep',first:'keep',second:'keep',blend:'50',card:'keep',card2:'keep',cardblend:'50'},prefs={...defaults};try{Object.assign(prefs,JSON.parse(localStorage.getItem(K)||'{}'))}catch(_){}
const lang=()=>{let l=H.lang||'zh';try{let k=({'ac-hra-pay':'hrpay_lang','ac-hra-portal':'ac_hra_lang','ac-gascheck':'gc_lang','ac-gas-sec':'sec_lang','ac-ga-exp':'ac_ga_exp_lang','ac-audit':'ac_audit_lang','vrt-prod':'vrt_lang'})[site],v=k&&localStorage.getItem(k);if(v&&/^(zh|en|km|kh)/.test(v))l=v}catch(_){}return /^en/i.test(l)?1:/^(km|kh)/i.test(l)?2:0};const T=(a,b,c)=>[a,b,c][lang()];
const colors={keep:[null,'原設定','Original','ដូចដើម'],mist:['#cbd5df','霧藍','Mist blue','ខៀវស្រអាប់'],sage:['#a6bba8','鼠尾草綠','Sage','បៃតងប្រផេះ'],lavender:['#c1b6d4','薰衣草灰','Lavender','ស្វាយប្រផេះ'],slate:['#8196b0','石板藍','Slate blue','ខៀវថ្ម'],teal:['#80aaa8','青灰','Teal grey','ខៀវបៃតង'],sand:['#dac5a7','暖砂','Warm sand','ខ្សាច់ក្តៅ'],rose:['#cba7ae','玫瑰灰','Rose grey','ផ្កាឈូកប្រផេះ'],clay:['#bf947e','陶土','Clay','ដីឥដ្ឋ'],honey:['#c6ad74','蜜金','Honey','មាសទឹកឃ្មុំ'],taupe:['#afa49b','暖灰','Taupe','ប្រផេះក្តៅ']};
Object.assign(colors,{"white":["#ffffff","白色","White","White"],"ivory":["#f4efd9","象牙","Ivory","Ivory"],"beige":["#e5dac5","米色","Beige","Beige"],"yellow":["#f2e7b4","淡黃","Pale yellow","Pale yellow"],"orange":["#f8d6a9","淡橘","Pale orange","Pale orange"],"pink":["#ebd1da","粉紅","Pink","Pink"],"purple":["#d9d1e9","淡紫","Lilac","Lilac"],"blue":["#cbddeb","淡藍","Pale blue","Pale blue"],"green":["#d0e6d5","淡綠","Pale green","Pale green"],"grey":["#dce2e6","淺灰","Light grey","Light grey"],"black":["#1b2028","黑色","Black","Black"],"navy":["#152944","深藍","Navy","Navy"],"deep-purple":["#2d204c","深紫","Dark purple","Dark purple"],"forest":["#14382d","墨綠","Forest","Forest"],"wine":["#451e29","酒紅","Wine","Wine"],"brown":["#38291e","深咖啡","Brown","Brown"],"slate-dark":["#283442","石板灰","Slate grey","Slate grey"],"teal-dark":["#133c42","深青","Deep teal","Deep teal"],"olive":["#30351c","橄欖","Olive","Olive"],"midnight":["#141c36","午夜藍","Midnight","Midnight"]});

/* 20261222: reference video 中淺漸層，僅按鈕／卡片，原色值保留。 */
const cardGradients=[["aurora","冰藍粉霞","Ice pink","ខៀវផ្កាឈូក","#65E7F8","#FFC2EE"],["orchid","蘭紫晨霧","Orchid mist","ផ្កាអ័រគីដេ","#F89FFD","#B29BF4"],["lime","青蘋果綠","Green apple","បៃតងផ្លែប៉ោម","#83CE8A","#D7FA85"],["sea","海藍晴空","Sea blue","ខៀវសមុទ្រ","#4EEEFF","#9CB5FF"],["lavender","薰衣草藍","Lavender blue","ស្វាយខៀវ","#DABAFF","#9BAAF5"]],cardHidden=new Set(['midnight','slate-dark','teal-dark','olive','deep-purple','dpurple']);
const gradA=g=>'cardfilm-'+g[0]+'-a',gradB=g=>'cardfilm-'+g[0]+'-b';
for(const g of cardGradients){colors[gradA(g)]=[g[4],g[1]+' A',g[2]+' A',g[3]+' A'];colors[gradB(g)]=[g[5],g[1]+' B',g[2]+' B',g[3]+' B']}
const currentCardGradient=()=>cardGradients.find(g=>prefs.card===gradA(g)&&prefs.card2===gradB(g));
const scenes={keep:['原背景','Original','ដូចដើម'],ink:['水墨','Ink wash','គំនូរទឹកខ្មៅ'],oil:['油畫','Oil paint','គំនូរប្រេង'],desert:['沙漠風暴','Desert storm','ព្យុះខ្សាច់'],green:['晴天碧綠','Sunny green','ថ្ងៃភ្លឺបៃតង'],autumn:['秋天楓葉','Autumn maple','ស្លឹកឈើរដូវស្លឹកឈើជ្រុះ'],winter:['聖誕冬季','Christmas winter','រដូវរងាបុណ្យណូអែល']};
const depth={keep:['原設定','Original','ដូចដើម'],heavy:['重3D','Strong 3D','3D ខ្លាំង'],medium:['中3D','Medium 3D','3D មធ្យម'],soft:['微3D','Soft 3D','3D ស្រាល'],none:['無3D','Flat','រាប']};
const materials={keep:['原設定','Original','ដូចដើម'],opaque:['不透明','Opaque','ស្រអាប់'],semi:['半透明','Translucent','ថ្លាពាក់កណ្តាល'],clear:['透明','Transparent','ថ្លា'],glass:['玻璃','Glass','កញ្ចក់'],metal:['金屬','Metal','លោហៈ'],matte:['柔霧','Matte','ទន់ស្រអាប់']};
const backgrounds={ink:'radial-gradient(ellipse at 20% 78%,#48596688,transparent 35%),radial-gradient(ellipse at 58% 55%,#52616b55,transparent 27%),radial-gradient(ellipse at 88% 80%,#243a4288,transparent 38%),linear-gradient(155deg,#f5f0df,#c3cbc4)',oil:'repeating-linear-gradient(118deg,#ffffff18 0 3px,#182e4311 4px 7px,transparent 8px 15px),radial-gradient(ellipse at 12% 20%,#dfb58b,transparent 60%),radial-gradient(ellipse at 87% 35%,#7fa6b9,transparent 60%),linear-gradient(130deg,#c4c4a5,#8b9c83)',desert:'repeating-linear-gradient(154deg,transparent 0 19px,#d7ab7040 20px 22px,transparent 24px 37px),radial-gradient(ellipse at 90% 15%,#fff4c6,transparent 33%),linear-gradient(155deg,#c68d50,#e7c795 55%,#94704f)',green:'radial-gradient(circle at 75% 12%,#fff9bf,transparent 19%),radial-gradient(ellipse at 16% 95%,#558f52,transparent 45%),linear-gradient(180deg,#acd9ed 0%,#e9f6cf 54%,#8ac58d)',autumn:'radial-gradient(ellipse at 0% 10%,#a2452d,transparent 37%),radial-gradient(ellipse at 100% 0%,#c27b39,transparent 42%),radial-gradient(ellipse at 15% 95%,#b16c47,transparent 30%),linear-gradient(130deg,#f1dcb0,#c89465)',winter:'radial-gradient(circle at 20% 18%,#fff 0 2px,transparent 3px),radial-gradient(circle at 65% 45%,#fff 0 2px,transparent 4px),radial-gradient(ellipse at 12% 98%,#497c69,transparent 28%),linear-gradient(145deg,#e8f1fa,#8eabc8 68%,#eaf2f5)'};
const selCards='.hd-box,.hd-tile,.card,.panel,.kpi,.stat-card,.kpi-card,.sum-card,.recordCard,.gc-card,.mb,.mod-btn,.exp-card,.tile,.module-card,.kpis>div';const selButtons='button:not([disabled]),a.btn,a.ga-btn';const excluded='dialog,#vmBox,#vmPanel,#vpPanel,#vrtScrollEnds,#vrtReturnDock,#osGraphHome,.vfh,.vfh-dialog,[data-vrt-surface-ignore],table,.lock,.modal,.drawer,.psj-curl-layer,.vv-heat,.vx-waffle,[data-vx-status]';
function mix(a,b,n){if(!a)return b;if(!b)return a;return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-n)+parseInt(b.slice(i,i+2),16)*n).toString(16).padStart(2,'0')).join('')}
function apply(){H.dataset.vrtDepth=depth[prefs.depth]?prefs.depth:'keep';H.dataset.vrtMat=materials[prefs.material]?prefs.material:'keep';const a=colors[prefs.first]?.[0],b=colors[prefs.second]?.[0],c=colors[prefs.card]?.[0],e=colors[prefs.card2]?.[0];const bg=mix(a,b,Math.max(0,Math.min(1,+prefs.blend/100||0))),card=mix(c,e,Math.max(0,Math.min(1,+prefs.cardblend/100||0)));H.dataset.vrtBg=bg?'1':'0';H.dataset.vrtCard=card?'1':'0';H.dataset.vrtScene=backgrounds[prefs.scene]?'1':'0';H.style.setProperty('--v14-bg',bg||'#e4eaf0');H.style.setProperty('--v14-card',card||'#cbd5df');H.style.setProperty('--v14-scene',backgrounds[prefs.scene]||'none');}
function mark(){for(const e of d.querySelectorAll(selCards+','+selButtons)){if(e.closest(excluded)||e.matches('input,select,textarea,[role=tab],.icon-btn')||e.closest('form')||e.dataset.vrtSurface)continue;let s=getComputedStyle(e);if(s.display==='none'||s.position==='fixed'||s.position==='absolute'||s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.backgroundImage==='none')continue;const isButton=e.matches(selButtons);e.dataset.vrtSurface=isButton?'button':'card';e.style.setProperty('--v14-original-bg',s.backgroundColor==='rgba(0, 0, 0, 0)'?'#e4eaf0':s.backgroundColor);e.style.setProperty('--v14-original-ink',s.color)}}
const css=`
html[data-vrt-bg="1"] body{background-color:var(--v14-bg)!important}html[data-vrt-bg="1"][data-vrt-scene="0"] body{background-image:none!important}
html[data-vrt-scene="1"] body{background-image:var(--v14-scene)!important;background-attachment:fixed!important;background-size:cover!important}
html[data-vrt-depth="heavy"] [data-vrt-surface]{box-shadow:inset 0 2px 2px #ffffffa8,inset 0 -3px 4px #0003,0 5px 0 #263c4b66,0 9px 13px #10283c42!important;border-width:1.5px!important;border-style:solid!important;border-color:#8796a3!important}
html[data-vrt-depth="medium"] [data-vrt-surface]{box-shadow:inset 0 1px 2px #ffffff9c,0 3px 0 #34495e55,0 5px 9px #14283c35!important}
html[data-vrt-depth="soft"] [data-vrt-surface]{box-shadow:inset 0 1px 1px #ffffff66,0 2px 5px #1d314c26!important}
html[data-vrt-depth="none"] [data-vrt-surface]{box-shadow:none!important;translate:none!important}
html[data-vrt-depth]:not([data-vrt-depth="keep"]):not([data-vrt-depth="none"]) [data-vrt-surface="button"]:active{translate:0 2px!important;box-shadow:inset 0 2px 3px #0003!important}
html[data-vrt-card="1"] [data-vrt-surface]:not(.active):not(.on):not([aria-selected="true"]):not([aria-pressed="true"]){background-color:var(--v14-card)!important;background-image:none!important;color:#122335!important}
html[data-vrt-mat="opaque"] [data-vrt-surface]{background-image:none!important;background-color:var(--v14-original-bg)!important}
html[data-vrt-mat="semi"] [data-vrt-surface],html[data-vrt-mat="glass"] [data-vrt-surface],html[data-vrt-mat="clear"] [data-vrt-surface]{background-color:color-mix(in srgb,var(--v14-original-bg) 77%,transparent)!important;backdrop-filter:blur(5px)}
html[data-vrt-mat="clear"] [data-vrt-surface]{background-color:color-mix(in srgb,var(--v14-original-bg) 42%,transparent)!important;backdrop-filter:blur(3px)}
html[data-vrt-mat="glass"] [data-vrt-surface]{background-image:linear-gradient(150deg,#ffffff55,transparent 38%,#ffffff12 70%,#ffffff33)!important;backdrop-filter:blur(9px)}
html[data-vrt-mat="metal"] [data-vrt-surface]{background-image:linear-gradient(155deg,#ffffff80,transparent 24%,#15283c33 50%,#ffffff44 75%,#15283c22)!important}
html[data-vrt-mat="matte"] [data-vrt-surface]{background-image:linear-gradient(150deg,#ffffff20,#00000015)!important}
html[data-vrt-card="1"][data-vrt-mat="opaque"] [data-vrt-surface],html[data-vrt-card="1"][data-vrt-mat="metal"] [data-vrt-surface],html[data-vrt-card="1"][data-vrt-mat="matte"] [data-vrt-surface]{background-color:var(--v14-card)!important}
html[data-vrt-card="1"][data-vrt-mat="semi"] [data-vrt-surface],html[data-vrt-card="1"][data-vrt-mat="glass"] [data-vrt-surface]{background-color:color-mix(in srgb,var(--v14-card) 77%,transparent)!important}
html[data-vrt-card="1"][data-vrt-mat="clear"] [data-vrt-surface]{background-color:color-mix(in srgb,var(--v14-card) 42%,transparent)!important}
#vrtSurfaceBtn{position:fixed!important;left:135px!important;bottom:calc(10px + env(safe-area-inset-bottom))!important;z-index:1601!important;border:1px solid #8ea6b9!important;background:#f3f7fb!important;color:#17324c!important;border-radius:10px!important;font:700 12px system-ui!important;padding:7px 10px!important}
#vrtSurfaceDialog{width:min(440px,94vw);max-height:82dvh;overflow:auto;border:1px solid #91a9bd;border-radius:14px;padding:16px;background:#f2f6fb!important;color:#162a3e!important;font:14px system-ui}
#vrtSurfaceDialog::backdrop{background:#12233888}#vrtSurfaceDialog label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:9px 0}#vrtSurfaceDialog select{max-width:58%;min-height:32px;color:#182b3e!important;background:#fff!important;border:1px solid #9db0c5;border-radius:6px}#vrtSurfaceDialog footer{display:flex;gap:8px;position:sticky;bottom:0;background:#f2f6fb;padding:9px 0}#vrtSurfaceDialog button{flex:1;padding:8px;color:#18354c;background:#fff;border:1px solid #8ca4b9;border-radius:8px}
html[data-vrt-menu-full="1"] #vrtSurfaceBtn{display:none!important}
@media print{#vrtSurfaceBtn,#vrtSurfaceDialog{display:none!important}}
`;
function boot(){
const st=d.createElement('style');st.textContent=css+
'#vrtSurfaceBtn,#vrtSurfaceDialog,#tintPop,#tintScrim{display:none!important}'+
'#vpPanel,#vmPanel{width:min(430px,calc(100vw - 16px))!important;left:max(8px,calc((100vw - 430px)/2))!important;top:8px!important;right:auto!important;max-height:calc(100dvh - 24px)!important;overflow:auto!important;overscroll-behavior:contain;background:#f7f9fc!important;color:#182735!important;box-sizing:border-box!important}'+
'#vpPanel .psj-look{padding:8px 0;color:#182735;font:13px system-ui}#vpPanel .psj-look h4{margin:8px 0;color:#182735}#vpPanel .psj-look label{display:block;margin:8px 0}#vpPanel .psj-look select{display:block;width:100%;background:#fff;color:#182735;border:1px solid #8190a1;border-radius:6px;padding:7px}'+
'#vpPanel .psj-swatches{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin:6px 0}#vpPanel .psj-swatch{min-width:0;border:1px solid #a0afbd;background:#fff;color:#182735;border-radius:8px;padding:4px 1px;font-size:10px;box-shadow:none}#vpPanel .psj-swatch i{display:block;width:26px;height:26px;margin:0 auto 3px;border:1px solid #8c9bab;border-radius:50%}#vpPanel .psj-swatch[aria-pressed=true]{outline:2px solid #198476;outline-offset:-2px}'+
'#vpPanel .psj-preview{height:48px;border:1px solid #718094;border-radius:8px;margin:8px 0}#vpPanel .psj-look .tint-row{display:flex;flex-wrap:wrap;gap:8px}#vpPanel .psj-look .tint-sw{width:32px;height:32px;border:1px solid #8594a0;border-radius:50%;cursor:pointer;display:grid;place-items:center}#vpPanel .psj-look .tint-lbl{font-size:10px;text-align:center}'+
'#vpPanel .psj-foot,#vmPanel .psj-foot{position:sticky;bottom:0;background:#f7f9fc;padding:8px 0;display:flex;gap:7px;z-index:4;border-top:1px solid #a0adba}#vpPanel .psj-foot button,#vmPanel .psj-foot button{flex:1;background:#e6edf5;color:#172b3d;border:1px solid #71879b;border-radius:7px;padding:9px;font-weight:700}'+
'html[data-vrt-relief=raised] :is(.hd-box,.hd-tile,[data-vrt-surface]){border:1.5px solid #526377!important;box-shadow:inset 0 2px 1px #fff9,inset 0 -3px 4px #25334755,0 4px 0 #34465e88,0 8px 12px #19293c55!important}'+
'html[data-vrt-relief=inset] :is(.hd-box,.hd-tile,[data-vrt-surface]){border:1.5px solid #657080!important;box-shadow:inset 3px 4px 9px #23334788,inset -2px -2px 5px #fff9!important}'+
'html[data-vrt-relief=flat] :is(.hd-box,.hd-tile,[data-vrt-surface]){box-shadow:none!important}'+
'html[data-vrt-relief=raised] :is(.hd-tile,[data-vrt-surface=button]):active{translate:0 3px!important;box-shadow:inset 2px 3px 7px #17293b88!important}'+
'html[data-vrt-relief=inset] :is(.hd-tile,[data-vrt-surface=button]):active{translate:0 -2px!important;box-shadow:0 3px 0 #33445a88,0 7px 10px #17293b55!important}'+
'html[data-vrt-relief=raised] :is(.hd-tile,[data-vrt-surface=button]),html[data-vrt-relief=inset] :is(.hd-tile,[data-vrt-surface=button]){transition:translate .14s ease,box-shadow .14s ease}'+
'html[data-vrt-mat=glass] [data-vrt-surface]{background-color:color-mix(in srgb,var(--v14-card,var(--v14-original-bg)) var(--psj-glass-opacity,55%),transparent)!important;backdrop-filter:blur(3px);background-image:linear-gradient(145deg,#ffffff50,transparent 35%,#ffffff10 72%,#ffffff25)!important}'+
'html[data-vrt-scene="1"] #vpTint{opacity:0!important}html[data-vrt-scene="1"] #vrtMWP{visibility:hidden!important}'+
'@media(prefers-reduced-motion:reduce){html :is(.hd-tile,[data-vrt-surface]){transition:none!important}}';d.head.append(st);

function unifySurface(){
const a=colors[prefs.card]?.[0],b=colors[prefs.card2]?.[0],ratio=Math.max(0,Math.min(1,(+prefs.cardblend||0)/100)),c=mix(a,b,ratio),preset=currentCardGradient();
const legacy=H.classList.contains('vp-acc')&&/^#[0-9a-f]{6}$/i.test(H.style.getPropertyValue('--vp-acc').trim())?H.style.getPropertyValue('--vp-acc').trim():null;
const rawShade=c||(legacy?mix('#ffffff',legacy,.25):null),rawStops=rawShade?(preset?[mix(a,b,Math.max(0,ratio*2-1)),mix(a,b,Math.min(1,ratio*2))]:[rawShade]):[],readable=window.PSJReadableInk?.tone(rawStops),cs=rawStops.length?(readable?.stops||rawStops):[],shade=cs.length?cs.reduce((a,b,i)=>i?mix(a,b,1/(i+1)):b,null):null;
const css=':is(button:not([disabled]),a.btn,label.btn,[role=button],.btn,.hbtn,.header-btn,.tool-btn,.tab,.tab-btn,.fab,.hd-tile,.hd-box,.card,.panel,.box,.kpi,.stat,.stat-card,.kpi-card,.sum-card,.recordCard,.tile,.module-card,.chart-card,.chart-box,.kpis>div,[data-vrt-surface]):not(#vpPanel *):not(#vmPanel *):not(#vmBox *):not(dialog *):not(.drawer *):not(.modal *):not(.vv-heat *):not(.vx-waffle *):not([data-vx-status]):not([data-vrt-surface-ignore]):not([data-vrt-surface-ignore] *):not(.danger):not(.dng):not(.btn-danger):not(.err):not(.br):not([role=switch]):not(#vmToggle):not(#vpBtn)';
function paint(doc){if(!doc?.head)return;const h=doc.documentElement;let style=doc.getElementById('psj-shared-surface-v18');if(!style){style=doc.createElement('style');style.id='psj-shared-surface-v18';doc.head.append(style)}
if(!shade){if(style.textContent)style.textContent='';if(h.dataset.psjLinkedSurface==='1')delete h.dataset.psjLinkedSurface;window.PSJReadableInk?.sync(doc,css,[],'');return}
if(h.dataset.psjLinkedSurface!=='1')h.dataset.psjLinkedSurface='1';
const n=parseInt(shade.slice(1),16),light=((n>>16)*.2126+((n>>8)&255)*.7152+(n&255)*.0722)>135,ink=readable?.ink||(light?'#172332':'#f4f7fb'),glass=prefs.material==='glass',alpha=Math.max(25,Math.min(85,+prefs.glassOpacity||55)),flat=prefs.depth==='none'||prefs.relief==='flat';const bg=colors[prefs.first]?.[0]||window.PSJReadableInk?.rgb(doc.body?doc.defaultView.getComputedStyle(doc.body).backgroundColor:'')||'#e4eaf0';let op=glass?alpha/100:1;while(glass&&op<1&&window.PSJReadableInk&&Math.min(...cs.map(x=>PSJReadableInk.contrast(ink,mix(bg,x,op))))<4.5)op=Math.min(1,op+.05);const fill=glass?'color-mix(in srgb,'+shade+' '+(op*100)+'%,transparent)':shade;
const texture=flat?'none':ink==='#ffffff'?'linear-gradient(145deg,#00000012,transparent 42%,#00000016 82%,#ffffff08)':prefs.material==='matte'?'linear-gradient(150deg,#ffffff18,#0000000b)':'linear-gradient(145deg,#ffffff30,transparent 42%,#14283c08 82%,#ffffff12)';
const gA=preset?cs[0]:null,gB=preset?cs[1]:null;
const tint=x=>glass?'color-mix(in srgb,'+x+' '+(op*100)+'%,transparent)':x;
const surfaceTexture=preset?(texture==='none'?'':texture+',')+'linear-gradient(135deg,'+tint(gA)+','+tint(gB)+')':texture;
const shadow=flat?'none':prefs.relief==='inset'?'inset 3px 4px 8px #23334755,inset -2px -2px 4px #fff8':'inset 0 2px 2px #fff8,inset 0 -2px 4px #23334730,0 3px 0 #53647844,0 5px 8px #20354925';
const rule='html:root[data-psj-linked-surface="1"] body:is(body,#psj-shared-surface-priority) '+css;
const next=rule+'{background-color:'+fill+'!important;background-image:'+surfaceTexture+'!important;color:'+(ink)+'!important;box-shadow:'+shadow+'!important;'+(preset?'border-color:#8194a8!important;':'')+(glass?'backdrop-filter:blur(2px)!important;':'')+'}'+rule+':is(.on,.active,[aria-selected=true],[aria-pressed=true]){outline:2px solid '+(light?'#52778a':'#d1e1eb')+'!important;outline-offset:-2px;font-weight:750}';
if(style.textContent!==next)style.textContent=next;window.PSJReadableInk?.sync(doc,css,glass?cs.map(x=>mix(bg,x,op)):cs,ink);
}
paint(d);for(const fr of d.querySelectorAll('iframe.pframe')){try{if(!fr.dataset.prodSurfaceHook){fr.dataset.prodSurfaceHook='1';fr.addEventListener('load',()=>unifySurface())}paint(fr.contentDocument)}catch(e){}}
}
window.psjUnifySurface=unifySurface;
function sync(){if(['clear','semi'].includes(prefs.material))prefs.material='glass';apply();H.style.setProperty('--psj-glass-opacity',(prefs.glassOpacity||'55')+'%');H.dataset.vrtRelief=prefs.relief||'keep';try{localStorage.setItem(K,JSON.stringify(prefs))}catch(_){}mark();unifySurface()}
function preview(p){const el=p.querySelector('.psj-preview');if(el)el.style.background=backgrounds[prefs.scene]||mix(colors[prefs.first]?.[0],colors[prefs.second]?.[0],(+prefs.blend||0)/100)||getComputedStyle(H).getPropertyValue('--bg').trim()||'#f6f8fb'}
function select(p,k,txt,opts){const l=d.createElement('label'),el=d.createElement('select');l.textContent=txt;for(const [v,t] of opts){const o=d.createElement('option');o.value=v;o.textContent=t;el.append(o)}el.value=prefs[k]||'keep';el.addEventListener('input',e=>e.stopPropagation());el.addEventListener('change',e=>{e.stopPropagation();prefs[k]=el.value;sync();preview(p)});l.append(el);p.append(l)}
function unifiedColors(isCard=false){if(typeof TINTS!=='undefined'){for(const [k,h,z,e,m] of TINTS){if(!colors[k])colors[k]=[h,z,e,m]}}return Object.entries(colors).filter(([id])=>!id.startsWith('cardfilm-')&&(!isCard||!cardHidden.has(id)||prefs.card===id||prefs.card2===id))}
function combined(p,k,k2,ratio,txt){const box=d.createElement('div');box.className='psj-combined';const label=d.createElement('h4');label.textContent=txt;box.append(label);let pick=k;const mode=d.createElement('button');mode.type='button';mode.textContent=T('選第二色 / 混色','Choose second colour / mix','ជ្រើសពណ៌ទី២');mode.onclick=e=>{e.stopPropagation();pick=pick===k?k2:k;mode.textContent=pick===k2?T('正在選第二色','Choosing second colour','ពណ៌ទី២'):T('選第二色 / 混色','Choose second colour / mix','ជ្រើសពណ៌ទី២')};box.append(mode);const g=d.createElement('div');g.className='psj-swatches';function paint(){for(const x of g.children){const gr=x.dataset.grad&&cardGradients.find(q=>q[0]===x.dataset.grad);x.setAttribute('aria-pressed',String(gr?prefs[k]===gradA(gr)&&prefs[k2]===gradB(gr):x.dataset.key===prefs[k]||x.dataset.key===prefs[k2]&&prefs[k2]!=='keep'))}const v=box.querySelector('.psj-combined-preview');const a=colors[prefs[k]]?.[0],b=colors[prefs[k2]]?.[0];v.style.background=a&&b?'linear-gradient(135deg,'+a+','+b+')':a||b||'linear-gradient(135deg,#fff,#b3bdc9)';preview(p)}
for(const [id,v] of unifiedColors(k==='card')){const x=d.createElement('button'),dot=d.createElement('i');x.type='button';x.dataset.key=id;x.className='psj-swatch';dot.style.background=v[0]||'linear-gradient(135deg,#fff,#b3bdc9)';x.append(dot,d.createTextNode(v[lang()+1]));x.onclick=e=>{e.stopPropagation();prefs[pick]=id;if(pick===k)prefs[k2]='keep';if(k==='first')prefs.scene='keep';sync();paint()};g.append(x)}if(k==='card'){for(const gr of cardGradients){const x=d.createElement('button'),dot=d.createElement('i');x.type='button';x.dataset.grad=gr[0];x.className='psj-swatch';x.title=gr[lang()+1];x.setAttribute('aria-label',gr[lang()+1]);dot.style.background='linear-gradient(135deg,'+gr[4]+','+gr[5]+')';x.append(dot,d.createTextNode(gr[lang()+1]));x.onclick=e=>{e.stopPropagation();prefs[k]=gradA(gr);prefs[k2]=gradB(gr);prefs[ratio]='50';const r=box.querySelector('select');if(r)r.value='50';sync();paint()};g.append(x)}}box.append(g);const pv=d.createElement('div');pv.className='psj-combined-preview';pv.style.cssText='height:38px;border:1px solid #68798b;border-radius:7px;margin:6px 0';box.append(pv);select(box,ratio,T('混色比例','Mix ratio','សមាមាត្រ'),['0','25','50','75','100'].map(k=>[k,k+'%']));box.addEventListener('change',paint);p.append(box);paint()}
function swatches(p,k,txt){const l=d.createElement('label'),g=d.createElement('div');l.textContent=txt;g.className='psj-swatches';for(const [id,v] of Object.entries(colors)){const x=d.createElement('button'),dot=d.createElement('i');x.type='button';x.className='psj-swatch';dot.style.background=v[0]||'linear-gradient(135deg,#fff 50%,#aebaca 50%)';x.append(dot,d.createTextNode(v[lang()+1]));x.setAttribute('aria-pressed',String(prefs[k]===id));x.onclick=e=>{e.stopPropagation();prefs[k]=id;sync();for(const q of g.children)q.setAttribute('aria-pressed',String(q===x));preview(p)};g.append(x)}l.append(g);p.append(l)}
function finish(){for(const id of ['vpPanel','vmPanel']){const p=d.getElementById(id);if(p)p.hidden=true}}
function foot(p){if(p.querySelector('.psj-foot'))return;const f=d.createElement('div');f.className='psj-foot';const x=d.createElement('button'),y=d.createElement('button');x.type=y.type='button';x.textContent=T('外觀恢復原設定','Reset appearance','កំណត់ដូចដើម');y.textContent=T('完成','Done','រួចរាល់');x.onclick=e=>{e.stopPropagation();Object.assign(prefs,defaults,{relief:'keep'});sync();p.querySelector('.psj-look')?.remove();f.remove();enhance()};y.onclick=e=>{e.stopPropagation();finish()};f.append(x,y);p.append(f)}
function enhance(){const p=d.getElementById('vpPanel'),m=d.getElementById('vmPanel');
if(p&&!p.hidden&&!p.querySelector('.psj-look')){
const tab=p.querySelector('.ptb [data-pt].on'),kind=tab?.dataset.pt||'bg',x=d.createElement('section');x.className='psj-look';x.dataset.vrtSurfaceIgnore='1';const h=d.createElement('h4');h.textContent=kind==='bg'?T('背景與色彩','Background & colour','ផ្ទៃ និងពណ៌'):T('外觀與3D材質','Appearance & 3D','រូបរាង 3D');x.append(h);
if(kind==='bg'){if(tab)tab.textContent=T('🎨 背景','🎨 Background','🎨 ផ្ទៃ');combined(x,'first','second','blend',T('背景色：淺、中、深及混色','Background: light, mid, dark & mix','ពណ៌ផ្ទៃ'));select(x,'scene',T('背景主題','Scene','រចនាផ្ទៃ'),Object.entries(scenes).map(([k,v])=>[k,v[lang()]]));if(typeof bgCtlHTML==='function'){const native=d.createElement('div');native.innerHTML=bgCtlHTML();native.addEventListener('click',e=>e.stopPropagation());native.addEventListener('input',e=>e.stopPropagation());x.append(native)}const pv=d.createElement('div');pv.className='psj-preview';x.append(pv);preview(x);
}else{select(x,'depth',T('立體強度','3D depth','កម្រិត 3D'),Object.entries(depth).map(([k,v])=>[k,v[lang()]]));select(x,'relief',T('卡片立體形式','Card relief','រាងកាត'),[['keep',T('原設定','Original','ដូចដើម')],['raised',T('浮起・按下沉','Raised · press in','លេច')],['inset',T('內凹・按浮起','Recessed · lift','ផត')],['flat',T('平面','Flat','រាប')]]);select(x,'material',T('材質','Material','សម្ភារៈ'),Object.entries(materials).filter(([k])=>!['semi','clear'].includes(k)).map(([k,v])=>[k,k==='glass'?T('透明玻璃','Transparent glass','កញ្ចក់ថ្លា'):v[lang()]]));combined(x,'card','card2','cardblend',T('按鈕與卡片共用色：淺、中、深及混色','Shared button & card colour','ពណ៌ប៊ូតុង និងកាត'));select(x,'glassOpacity',T('玻璃透色程度','Glass opacity','ភាពថ្លា'),['25','40','55','70','85'].map(k=>[k,k+'%']));}
if(kind==='bg'&&p.querySelector('.ptb')){for(const q of p.querySelectorAll(':scope > .sw,:scope > .mx')){if(q.matches('.sw')||q.querySelector('[data-a="mix"],[data-a="unmix"]'))q.hidden=true}p.querySelector('.ptb').after(x);}else{for(const e of p.querySelectorAll('.ty')){if(e.querySelector('[data-sy="b3"],[data-sy="c3"],[data-sy="tx"],[data-sy="tc"],[data-sy="pr"]'))e.hidden=true}p.append(x)}foot(p)}
if(m&&!m.hidden)foot(m)}
const legacy=d.getElementById('tintBtn');if(legacy){legacy.onclick=e=>{e.stopPropagation();if(w.vrtPalette)w.vrtPalette.open(legacy);else d.getElementById('vpBtn')?.click()}}
const oldRefresh=w.bgRefreshUI;if(typeof oldRefresh==='function')w.bgRefreshUI=function(){oldRefresh.apply(this,arguments);d.querySelector('#vpPanel .psj-look')?.remove();enhance()};
let queued=false;function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;enhance()})}
const seen=new WeakSet();function bind(){const palette=d.getElementById('vpBtn');if(palette&&legacy){legacy.style.setProperty('display','none','important');palette.textContent='🎨';palette.title=T('背景、外觀與音樂','Background, appearance & music','ផ្ទៃ រូបរាង និងតន្ត្រី')}for(const id of ['vpPanel','vmPanel']){const p=d.getElementById(id);if(p&&!seen.has(p)){seen.add(p);new MutationObserver(schedule).observe(p,{childList:true,attributes:true,attributeFilter:['hidden']});if(id==='vpPanel')p.addEventListener('click',e=>{if(e.target.closest('[data-w],[data-mw]')){prefs.scene='keep';sync()}},true)}}schedule()}
new MutationObserver(bind).observe(d.body,{childList:true});bind();sync();
let lastLegacy='';new MutationObserver(()=>{const sig=H.classList.contains('vp-acc')?H.style.getPropertyValue('--vp-acc'):'';if(sig===lastLegacy)return;lastLegacy=sig;unifySurface()}).observe(H,{attributes:true,attributeFilter:['class','style']});
w.addEventListener('storage',e=>{if(e.key===K){try{Object.assign(prefs,defaults,JSON.parse(e.newValue||'{}'));apply();unifySurface()}catch(_){}}});

let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;mark()})}).observe(d.getElementById('page')||d.body,{childList:true,subtree:true});
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();


(function(){if(window.VRTProdDock18)return;window.VRTProdDock18=true;const d=document;const style=d.createElement('style');style.textContent='#vrtSurfaceBtn,.vrt-return-footer,#vpPanel .vrt-ui-done:has(~ .psj-foot),#vmPanel .vrt-ui-done:has(~ .psj-foot){display:none!important}#vpPanel .psj-foot,#vmPanel .psj-foot{z-index:8}';(d.head||d.documentElement).append(style);
function fix(){if(!d.body)return;const dock=d.getElementById('vrtReturnDock');if(dock){for(const a of d.querySelectorAll('a[href]')){if(dock.contains(a)||a.closest('#vpPanel,#vmPanel,nav.vfh,.vfh'))continue;const txt=a.textContent.trim();if(/^(?:⌂\s*)?平台首頁$|^PSJERP\s*[↗→]?$/.test(txt)&&Array.from(dock.querySelectorAll('a')).some(x=>{try{return new URL(x.href).pathname.toLowerCase()===new URL(a.href).pathname.toLowerCase()}catch(e){return false}})){a.style.setProperty('display','none','important')}}}
for(const p of d.querySelectorAll('#vpPanel,#vmPanel'))if(p.querySelector('.psj-foot'))for(const x of p.querySelectorAll('.vrt-ui-done')){if(!x.querySelector('[data-vrt-fx]'))x.style.setProperty('display','none','important')}
}let queued=false;function ask(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;fix()})}function boot(){new MutationObserver(ask).observe(d.body,{childList:true,subtree:true});ask()}if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

/* Shared page chart controls and touch interaction; no homepage layout changes. */
(()=>{if(document.querySelector('script[src*="vrt-liquid-nav.js"]')||window.VRTLiq20261206)return;const x=document.createElement('script');x.src='https://saintdou-weng.github.io/ac-admin/shared/vrt-liquid-nav.js?v=20261210.24';x.defer=true;(document.head||document.documentElement).append(x)})();

/* Mobile table identifiers and flexible card bounds, 2026-12-12. */
(function(){
if(window.VRTMobileBounds20261212)return;window.VRTMobileBounds20261212=true;
const d=document,css=d.createElement('style');
css.textContent=`@media(max-width:760px){
:is(.tw,.tbl-wrap,.tblwrap,.table-wrap,.table-scroll,.wrscroll){max-width:100%;min-width:0;overflow-x:auto}
:is(.card,.kpi,.kpi-card,.style-row,.bc-card,.bc-list,.bc-row,.sty-card){box-sizing:border-box;min-width:0;max-width:100%;overflow-wrap:anywhere}
:is(.card,.kpi,.style-row,.bc-card) :is(h2,h3,h4,.ct,.kpi-l,.kpi-n,.kpi-v,.kpi-label,.kpi-value){max-width:100%;white-space:normal;overflow-wrap:anywhere}
:is(.style-row,.bc-row,.bc-card) :is(div,span,b,small){min-width:0;overflow-wrap:anywhere}
.bc-wrap{grid-template-columns:minmax(0,1fr)!important;max-width:100%}.bc-wrap>*{min-width:0;max-width:100%}
:is(.frow,.filter-bar,.filterbar,.filters) .vrt-mf{min-width:0;max-width:100%}
.vrt-mobile-ident{position:sticky!important;left:0!important;z-index:3!important;background:var(--surface,var(--sur,var(--panel,#fff)))!important;color:var(--ink,var(--tx,#182735));box-shadow:2px 0 3px #0002;max-width:155px;white-space:normal;overflow-wrap:anywhere}
thead .vrt-mobile-ident{z-index:5!important;background:var(--surface-2,var(--hdr,var(--sur,#e2e8f0)))!important}
}`;
(d.head||d.documentElement).append(css);
const wrap=' .tw,.tbl-wrap,.tblwrap,.table-wrap,.table-scroll,.wrscroll';
function mark(table){if(!table.closest(wrap.trim())||table.closest('dialog,#vpPanel,#vmPanel'))return;const heads=table.tHead?.rows;if(!heads?.length)return;const head=Array.from(heads[heads.length-1].cells);if(!head.length||head.some(c=>c.colSpan!==1))return;
let n=head.findIndex(c=>/款號|款式|工號|姓名|料號|製單|訂單|線別|組別|客戶|日期|期間|style|employee|item\s*(?:no|code)|material\s*(?:no|code)|order|\bpo\b|line|team|customer|date|period/i.test(c.textContent||''));
if(n<0)n=head.findIndex(c=>!c.querySelector('input[type=checkbox],input[type=radio]')&&c.textContent.trim()&&c.textContent.trim()!=='#');
if(n<0)return;for(const row of table.rows){if(row.cells.length!==head.length)continue;const cell=row.cells[n];if(cell&&cell.colSpan===1)cell.classList.add('vrt-mobile-ident')}
}
let pending=new Set(),scheduled=false;function queue(root){if(root.nodeType!==1)return;if(root.closest('table'))pending.add(root.closest('table'));root.querySelectorAll('table').forEach(t=>pending.add(t));if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;for(const t of pending)if(t.isConnected)mark(t);pending.clear()})}}
function boot(){queue(d.body);new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)queue(n)}).observe(d.body,{childList:true,subtree:true})}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

/* 2026-12-14 I60：VRT 生產平台的表格也接上共用的「📅 月／年明細」（月→每天→每一筆→回原本那筆），和 AC 各平台同一套 period-drill。
   已有自己下鑽的頁（Hub、車縫、出貨、生產、排單、BOM、週報、Portal）不加，避免重複入口。只讀畫面表格，不改資料。關閉：網址加 ?pd=off */
(function(){try{
  if(window.VRTPeriodDrill||document.querySelector('script[src*="period-drill.js"]'))return;
  var p=(location.pathname.split('/').pop()||'').toLowerCase();
  if(/^(vrt_hub_v1|sewing_v5|shipping_v2|production_v4|production_plan_capacity_v1|vrt_bom_management_v2_ai|vrt_production_weekly_report_generator_v3|portal_v2|vrt_report_reference)\.html$/.test(p))return;
  var s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/period-drill.js?v=1.3';s.defer=true;(document.head||document.documentElement).appendChild(s);
  /* 2026-12-15 I60：數字卡片點了打開同一區塊的月／年明細 */var s2=document.createElement('script');s2.src='/vrt-prod/vrt-card-drill-v1.js?v=1.0';s2.defer=true;(document.head||document.documentElement).appendChild(s2);
}catch(e){}})();

/* 2026-12-14 I61：網路慢時第二次打開不再整頁重抓（vrt-sw.js，只快取本站頁面和程式；?nosw=1 可略過） */
(function(){try{
  if(!('serviceWorker' in navigator)||location.hostname!=='saintdou-weng.github.io'||!/^\/vrt-prod\//.test(location.pathname)||/[?&]nosw=/.test(location.search))return;
  var go=function(){navigator.serviceWorker.register('/vrt-prod/vrt-sw.js',{scope:'/vrt-prod/'}).catch(function(){})};
  if(document.readyState==='complete')setTimeout(go,1500);else window.addEventListener('load',function(){setTimeout(go,1500)},{once:true});
}catch(e){}})();

/* 2026-12-14 I64：高棉文比中文小一號才看得清楚；高棉文模式下小於 12px 的高棉字一律放到 12px（切回中文／英文會還原）。 */
(function(){try{
  if(/[?&]nofix=/.test(location.search))return;
  var d=document,KM=/[ក-៿]/,on=false,t=0;
  function fix(){var w=d.createTreeWalker(d.body,NodeFilter.SHOW_TEXT),n,c=0;while((n=w.nextNode())&&c<6000){var e=n.parentElement;if(!e||e.__kmfs||!KM.test(n.nodeValue))continue;c++;e.__kmfs=1;var fs=parseFloat(getComputedStyle(e).fontSize);if(fs&&fs<12){e.setAttribute('data-kmfs',e.style.fontSize||'');e.style.fontSize='12px';on=true}}}
  function undo(){if(!on)return;d.querySelectorAll('[data-kmfs]').forEach(function(e){e.style.fontSize=e.getAttribute('data-kmfs')||'';e.removeAttribute('data-kmfs');e.__kmfs=0});d.querySelectorAll('*').forEach(function(e){if(e.__kmfs)e.__kmfs=0});on=false}
  function run(){clearTimeout(t);t=setTimeout(function(){if(d.documentElement.lang==='km')fix();else undo()},500)}
  function boot(){run();var mo=new MutationObserver(function(){if(d.documentElement.lang==='km'||on)run()});mo.observe(d.body,{childList:true,subtree:true,characterData:true});new MutationObserver(run).observe(d.documentElement,{attributes:true,attributeFilter:['lang']})}
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
}catch(e){}})();

/* 2026-12-14 I64：右上角固定的小標（VRT ERP、PROD 版本、智慧匯入）不能蓋住頁首的數字。
   有被蓋到時，頁首右邊留出小標的寬度；只動頁首的右內距，不改任何資料。 */
(function(){try{
  var d=document;
  function chips(){return [].filter.call(d.querySelectorAll('.vrt-badge,#vrtSiBtn'),function(e){var s=getComputedStyle(e);return s.position==='fixed'&&e.offsetWidth>0&&s.visibility!=='hidden'&&s.display!=='none'})}
  if(/[?&]nofix=/.test(location.search))return;
  /* 浮在上面的小東西（語言切換、其他固定鈕）裡面的按鈕不算頁首內容；整條固定的頁首照算 */
  function inFixed(e){for(;e&&e!==d.body;e=e.parentElement){if(getComputedStyle(e).position==='fixed'&&e.getBoundingClientRect().width<innerWidth*0.6)return true}return false}
  function run(){
    var W=innerWidth,M=W<700;var cs=chips();if(!cs.length)return;
    var L=Math.min.apply(null,cs.map(function(e){return e.getBoundingClientRect().left})),T=Math.min.apply(null,cs.map(function(e){return e.getBoundingClientRect().top})),B=Math.max.apply(null,cs.map(function(e){return e.getBoundingClientRect().bottom}));
    /* 頁面自己的固定按鈕（例如成品頁的 🌐 語言鈕）壓到小標時，往下移到小標下面 */
    [].forEach.call(d.querySelectorAll('body > div, body > button, body > nav'),function(e){if(cs.indexOf(e)>=0||e.hasAttribute('data-chipmove'))return;var s=getComputedStyle(e);if(s.position!=='fixed'||!e.offsetWidth)return;var r=e.getBoundingClientRect();if(r.width>W*0.5||r.height>80)return;var over=cs.some(function(c){var q=c.getBoundingClientRect();return r.left<q.right&&r.right>q.left&&r.top<q.bottom&&r.bottom>q.top});if(over&&M&&e.id==='vrtLangSw'){/* 2026-12-16 手機：語言切換塞進左邊智慧匯入鈕與右邊小標之間的空位，不往下蓋到頁首標題 */var lr=4,rl=W-4;cs.forEach(function(c){var q=c.getBoundingClientRect();if(q.right<=W/2)lr=Math.max(lr,q.right);else if(q.left>=W/2)rl=Math.min(rl,q.left)});if(rl-lr>=r.width+6){e.setAttribute('data-chipmove',s.top);e.style.left=Math.round(lr+(rl-lr-r.width)/2)+'px';e.style.transform='none';e.style.top=Math.round(T)+'px';return}}
    if(over){e.setAttribute('data-chipmove',s.top);e.style.top=Math.round(B+4)+'px';if(!d.getElementById('vrtChipMoveCss')){var st=d.createElement('style');st.id='vrtChipMoveCss';st.textContent='[data-chipmove] button,button[data-chipmove]{background:#1e3a5f!important;background-image:none!important;color:#fff!important;-webkit-text-fill-color:#fff!important;border-color:#1e3a5f!important;opacity:1!important}';(d.head||d.documentElement).appendChild(st)}}});
    /* 只看小標底下那一小塊的點，不掃整頁（大頁面才不會卡） */
    var hit=null,xs=[],ys=[T+3,(T+B)/2,B-3];for(var x=L+4;x<W-4;x+=24)xs.push(x);
    for(var i=0;i<ys.length&&!hit;i++)for(var j=0;j<xs.length&&!hit;j++){var st=d.elementsFromPoint(xs[j],ys[i]);for(var k=0;k<st.length;k++){var e=st[k];if(e===d.body||e===d.documentElement)break;if(cs.some(function(c){return c===e||c.contains(e)}))continue;if(!/^(BUTTON|SELECT|INPUT)$/.test(e.tagName)&&(e.children.length||!e.textContent.trim()))continue;if(inFixed(e))continue;hit=e;break}}
    if(!hit)return;
    var h=hit;while(h.parentElement&&h.parentElement!==d.body&&h.getBoundingClientRect().width<W*0.8)h=h.parentElement;
    /* 2026-12-16 手機（<700px）右邊沒有空間可讓：改成頁首往下讓出小標的高度（例：PO 交期中心「＋新增」、報告參考的按鈕原本被小標蓋住） */
    if(M){if(h.hasAttribute('data-chiptop'))return;var sh=Math.ceil(B+4-hit.getBoundingClientRect().top);if(sh>0&&sh<=70){var pt=parseFloat(getComputedStyle(h).paddingTop)||0;h.setAttribute('data-chiptop',String(pt));h.style.paddingTop=(pt+sh)+'px'}return}
    if(h.hasAttribute('data-chipgap'))return;
    var pr=parseFloat(getComputedStyle(h).paddingRight)||0,need=Math.ceil(W-L+8);
    if(need>pr&&need<W*0.45){h.setAttribute('data-chipgap',String(pr));h.style.paddingRight=need+'px'}
  }
  var t=0;function later(){clearTimeout(t);t=setTimeout(run,1200)}
  /* 頁首數字常在資料載入後才出現（例如布料頁的輔料項目），所以 5 秒、12 秒再各看一次 */
  function boot2(){later();setTimeout(run,5000);setTimeout(run,12000)}
  if(d.readyState==='complete')boot2();else addEventListener('load',boot2,{once:true});
  addEventListener('resize',function(){[].forEach.call(d.querySelectorAll('[data-chipgap]'),function(h){h.style.paddingRight='';h.removeAttribute('data-chipgap')});[].forEach.call(d.querySelectorAll('[data-chiptop]'),function(h){h.style.paddingTop='';h.removeAttribute('data-chiptop')});later()});
}catch(e){}})();

/* Scoped compact toolbar on existing PSJ layouts. */
(()=>{const d=document,id='psj-compact-tools-loader-v1';if(window.top!==window.self||d.getElementById(id)||d.querySelector('script[src*="psj-compact-tools-v1.js"]')||new URLSearchParams(location.search).has('qr'))return;const s=d.createElement('script');s.id=id;s.src='/ac-admin/shared/psj-compact-tools-v1.js?v=20261222.fit2';s.defer=true;(d.head||d.documentElement).append(s);})();
