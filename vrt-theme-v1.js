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
(function(){try{if(window.__VRT_MUSIC||document.querySelector('script[src*="/PSJERP/music.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/PSJERP/music.js?v=2.30&h='+Math.floor(Date.now()/36e5);s.defer=true;(document.head||document.documentElement).appendChild(s)}catch(e){}})();

/* legible：字與底色對比不足自動加深、卡片微浮（Paul 11/27）。一支檔案在 ac-admin/shared/legible.js */(function(){try{if(window.VRTLegible||document.querySelector('script[src*="legible.js"]'))return;var s=document.createElement("script");s.src="https://saintdou-weng.github.io/ac-admin/shared/legible.js?v=1.2.0";s.async=true;(document.head||document.documentElement).appendChild(s)}catch(e){}})();

/* 2026-11-30 Paul：卡片傾斜、吸頂導航、平滑滾動（共用 ac-admin/shared/motion-fx.js） */
(function(){try{if(window.VRTMotionFx||document.querySelector('script[src*="motion-fx.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/motion-fx.js?v=1';s.defer=true;(document.head||document.documentElement).appendChild(s)}catch(_){}})();

/* 2026-11-30：localStorage 空間守門（備份搬進 IndexedDB、滿了自動騰空間，不刪資料） */
(function(){try{if(window.VRTLsVault||document.querySelector('script[src*="ls-guard.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/ls-guard.js?v=1';(document.head||document.documentElement).appendChild(s)}catch(_){}})();

/* VRT shared UI standard 20261205.12 */
(function(){if(window.VRTUIStandard12||document.querySelector('script[src*="vrt-ui-standard-v12.js"]'))return;var s=document.createElement('script');s.src='https://saintdou-weng.github.io/ac-admin/shared/vrt-ui-standard-v12.js?v=20261205.12';s.defer=true;(document.head||document.documentElement).appendChild(s)})();

/* VRT appearance v14 (Admin OS excluded) */
(function(){if(!/\/(?:ac-hra-pay|ac-hra-portal|ac-gascheck|ac-gas-sec|ac-ga-exp|ac-audit|vrt-prod|PSJHR)\//i.test(location.pathname)||window.VRTSurface14||document.querySelector('script[src*="vrt-surface-v14.js"]'))return;let x=document.createElement('script');x.src='https://saintdou-weng.github.io/ac-hra-pay/shared/vrt-surface-v14.js?v=20261205.14';x.defer=true;(document.head||document.documentElement).append(x)})();
