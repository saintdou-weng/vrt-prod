/* VRT visual layer v20261204.1. Read-only report display; preferences only in localStorage. */
(function visualEngine(){
'use strict';
const w=window,d=document,html=d.documentElement;if(w.VRTVisualPlus)return;
const script=d.currentScript,src=script?.src||new URL('vrt-visual-enhance-v2.js?v=20261204.2',location.href).href;
const get=(k,def)=>{try{return localStorage.getItem(k)??def}catch(_){return def}};
const put=(k,v)=>{try{localStorage.setItem(k,String(v))}catch(_){}};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const speed=()=>{const n=Number(get('vrt_viz_speed','0.5'));return [.1,.25,.5,.75,1,1.5,2].includes(n)?n:.5};
const depth=()=>{const n=Number(get('vrt_viz_depth','1'));return [0,1,2].includes(n)?n:1};
const media=w.matchMedia('(prefers-reduced-motion: reduce)');
const enabled=()=>!media.matches&&(w.VRTMotion?w.VRTMotion.enabled:get('vrt_visual_effects','on')!=='off')&&html.dataset.vrtMotion!=='off';
const L=(a,b)=>get('vrt_lang','zh')==='en'?b:a;
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
const pos=v=>Math.max(0,N(v)??0);
const F=v=>N(v)==null?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:1});
const C=['#1684df','#0ca88b','#8759d1','#df851f','#d94d79','#0996ab','#4a62ce','#789a24','#718096'];
const css=`
:root{--vx-time:2;--vx-border:#8192a3;--vx-ink:var(--ink,var(--t1,#172535));--vx-muted:var(--mut,var(--muted,#5b6b7d));--vx-panel:var(--card,var(--s1,#fff));--vx-line:var(--line,var(--bd,#d5dce5))}
html[data-theme=dark]{--vx-border:#607a97;--vx-ink:var(--ink,var(--t1,#e4ecf7));--vx-muted:var(--mut,var(--muted,#b3c4d5));--vx-panel:var(--card,var(--s1,#152339))}
html body :is(.vv-panel,.sh-hero,.sh-box,.tblw,.gscroll,.vx-section){border-width:2px!important;border-color:var(--vx-border)!important;border-style:solid!important}
html body :is(.card,.kpi,.vv-rank,.mp-eff){border-width:1.7px!important;border-color:var(--vx-border)!important;border-style:solid!important}
html body .vv-rank{border-radius:8px!important;margin-bottom:3px}
html body .vv-gridline{stroke:var(--vx-border)!important;stroke-opacity:.5}
html body :is(.pbar,.lnp-b,.pb,.vv-rank-track,.vx-track){border:1.8px solid var(--vx-border)!important;border-radius:6px!important;overflow:hidden!important;background:#95a5b32b!important;box-sizing:border-box;min-height:10px}
html body :is(.pbar,.lnp-b,.pb,.vv-rank-track){height:14px!important}
html body :is(.pbar>i,.lnp-b>i,.pb-c,.pb-s,.vv-rank-bar,.vx-fill,.vx-hbar-fill){background:var(--vx-fill,#1786dd)!important;background-image:linear-gradient(90deg,color-mix(in srgb,var(--vx-fill,#1786dd) 78%,#172d42),var(--vx-fill,#1786dd))!important;border:0!important;border-radius:3px!important;box-shadow:inset 0 1px 2px #ffffff55!important;position:relative;overflow:hidden}
html body .pb-c{position:absolute!important;--vx-fill:#1684df}html body .pb-s{position:absolute!important;--vx-fill:#0ca88b}
html body .pbar>i{--vx-fill:#1786dd}html body .lnp-b>i{--vx-fill:#0ca88b}
html body .vv-rank-bar{--vx-fill:var(--mp-color,#1684df)}
html body .vx-hbar-fill{display:block}
html body #vrtVisualProduction .vv-heat button[data-level],html body .vv-dialog .vv-heat button[data-level]{background-image:none!important;border:1.5px solid #7b8d9b!important;border-radius:4px!important;box-shadow:none!important}
html body :is(#vrtVisualProduction,.vv-dialog) .vv-heat button[data-level="0"]{background:#a6b2bf36!important;background-image:repeating-linear-gradient(135deg,transparent 0 5px,#8192a323 5px 7px)!important}
html body :is(#vrtVisualProduction,.vv-dialog) .vv-heat button[data-level="1"]{background:#9bcdf8!important}
html body :is(#vrtVisualProduction,.vv-dialog) .vv-heat button[data-level="2"]{background:#439cdd!important}
html body :is(#vrtVisualProduction,.vv-dialog) .vv-heat button[data-level="3"]{background:#13a78b!important}
html body :is(#vrtVisualProduction,.vv-dialog) .vv-heat button[data-level="4"]{background:#e7a42f!important}
html body .vv-heat button[aria-pressed=true]{outline:2px solid #b435b2!important;outline-offset:1px}
.vx-heat-key{display:flex;gap:6px 12px;flex-wrap:wrap;font-size:11px;margin:8px 0;color:var(--vx-muted)}
.vx-heat-key span{display:inline-flex;align-items:center;gap:4px}.vx-heat-key i{width:12px;height:12px;border:1px solid var(--vx-border);border-radius:3px}
.vx-section{margin:10px 0 14px;padding:12px;background:var(--vx-panel);border-radius:11px;min-width:0;color:var(--vx-ink);font:13px/1.45 system-ui,sans-serif}
.vx-section h3,.vx-section h4{font-size:14px;margin:0 0 8px;color:var(--vx-ink)}
.vx-section p{margin:6px 0;font-size:11px;color:var(--vx-muted)}
.vx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:10px}
.vx-tile{min-width:0;border:1.5px solid var(--vx-border);border-radius:8px;padding:10px;overflow:hidden}
.vx-tile button,.vx-controls button,.vx-controls select,.vx-sheet-tools button{font:inherit;color:inherit;cursor:pointer}
.vx-row{display:grid!important;grid-template-columns:minmax(70px,1fr) minmax(48px,1.5fr) auto;align-items:center;gap:7px;width:100%;text-align:left;padding:5px 2px!important;margin:0!important;min-height:29px;border:0!important;border-radius:4px;background:transparent!important;box-shadow:none!important;color:var(--vx-ink)!important;font-size:11px!important}
.vx-row[aria-pressed=true]{outline:2px solid #1684df;outline-offset:-1px}.vx-row span:first-child{overflow-wrap:anywhere}.vx-row b{font-variant-numeric:tabular-nums;white-space:nowrap}
.vx-track{display:flex;align-items:stretch;height:12px;min-width:0}
.vx-fill{display:block;height:100%;flex-shrink:0;transform-origin:left}
.vx-stack{display:flex;width:100%;height:25px;border:2px solid var(--vx-border);border-radius:5px;overflow:hidden;margin:8px 0;background:#95a5b32b}
.vx-stack .vx-fill{min-width:0;border-radius:0!important;box-shadow:inset -1px 0 #ffffff65!important}
.vx-labels{display:flex;gap:6px 12px;flex-wrap:wrap;font-size:11px;color:var(--vx-muted);margin:6px 0}
.vx-labels span{display:inline-flex;align-items:center;gap:4px}.vx-labels i{width:10px;height:10px;border-radius:2px}
.vx-tree{display:flex;height:145px;border:2px solid var(--vx-border);border-radius:7px;overflow:hidden;background:#95a5b32b}
.vx-tree>div{min-width:0;display:flex;flex-direction:column}.vx-tree button,.vx-tree span.vx-leaf{flex:1;position:relative;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:center;padding:4px;border:1px solid #ffffff85!important;border-radius:0!important;background:var(--vx-fill)!important;color:#fff!important;text-shadow:0 1px 3px #0007;font:700 11px/1.2 system-ui,sans-serif;text-align:left;box-shadow:inset 0 1px 4px #ffffff35!important}
.vx-tree small{font-size:9px;font-weight:400;white-space:nowrap}
.vx-cols-scroll{overflow-x:auto}.vx-cols{display:flex;align-items:flex-end;min-width:100%;height:130px;gap:6px;padding:5px;border-bottom:2px solid var(--vx-border)}
.vx-col{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;flex:1;min-width:26px;height:100%;gap:3px}
.vx-col-bars{display:flex;align-items:flex-end;justify-content:center;gap:2px;flex:1;width:100%}
.vx-col-bars i{width:32%;max-width:21px;display:block;min-height:0;background:var(--vx-fill);border-radius:3px 3px 0 0;border:1px solid #ffffff55;transform-origin:bottom;box-shadow:inset 0 2px #ffffff38}
.vx-col small{font-size:9px;color:var(--vx-muted);white-space:nowrap;transform:none}
.vx-waffle{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;margin-top:9px}.vx-waffle i{height:10px;border-radius:2px;background:var(--vx-fill);border:1px solid #ffffff50}
html[data-vx-depth="0"] body :is(.card,.kpi,.sh-hero,.sh-box,.vx-section,.vx-tile){box-shadow:none!important;transform:none!important}
html[data-vx-depth="1"] body :is(.card,.kpi,.sh-hero,.vx-tile){box-shadow:0 3px 8px #15243a26,inset 0 1px 2px #ffffff40!important}
html[data-vx-depth="2"] body :is(.card,.kpi,.sh-hero,.sh-box,.vx-section,.vx-tile){box-shadow:0 7px 15px #13233c40,0 2px 3px #13233c50,inset 0 1px 2px #ffffff60!important}
html[data-vx-depth="2"] body .vx-fill{box-shadow:inset 0 2px #ffffff66,inset 0 -2px #172d4266!important}
html[data-vx-depth="0"] .uifx-tilt{transform:none!important;will-change:auto!important}
html body .vx-settings-btn[data-vx-merged]{display:none!important}
html body [data-vrt-effects-switch],html body .vx-settings-btn{visibility:visible!important;opacity:1!important;display:inline-flex!important;align-items:center;justify-content:center;min-height:32px;white-space:nowrap;border:1.5px solid var(--vx-border)!important;border-radius:7px!important;padding:5px 8px!important;font-size:12px!important;background:var(--vx-panel)!important;color:var(--vx-ink)!important}
.vx-sheet-tools{display:flex;align-items:center;justify-content:flex-end;gap:6px;padding:3px 9px;border-bottom:1px solid var(--vx-border);font-size:11px;color:var(--vx-muted)}
.vx-controls{width:min(390px,calc(100vw - 26px));margin:auto;padding:18px;border:2px solid var(--vx-border);border-radius:13px;color:var(--vx-ink);background:var(--vx-panel);box-shadow:0 14px 48px #0006;font:14px/1.5 system-ui,sans-serif}
.vx-controls::backdrop{background:#10192899}.vx-controls h3{font-size:17px;margin:0 0 8px}.vx-controls label{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:12px 0}.vx-controls select,.vx-controls button{border:1.5px solid var(--vx-border);background:var(--vx-panel);color:var(--vx-ink);border-radius:6px;padding:7px 10px}.vx-controls p{font-size:12px;color:var(--vx-muted)}.vx-controls .vx-end{display:flex;justify-content:flex-end;margin-top:12px}
tr[data-vx-hidden="1"]{display:none!important}
.vx-runner{display:none;pointer-events:none;animation:none!important;filter:drop-shadow(0 0 3px currentColor)}
html[data-vrt-motion=on] svg.vx-inview .vx-runner{display:block}
html[data-vrt-motion=on] .vx-seen :is(.vx-fill,.vx-hbar-fill,.pbar>i,.lnp-b>i,.pb-c,.pb-s):not(.vv-rank-bar){animation:vx-grow calc(1.6s * var(--vx-time)) cubic-bezier(.2,.8,.2,1) both}
html[data-vrt-motion=on] .vx-seen :is(.vx-fill,.vx-hbar-fill,.pbar>i,.lnp-b>i,.pb-c,.pb-s):not(.vv-rank-bar)::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 20%,#fff8 48%,transparent 75%);animation:none;opacity:0}
html[data-vrt-motion=on] svg.vx-seen :is(.vx-svg-bar){transform-box:fill-box;transform-origin:center bottom;animation:vx-rise calc(1.4s * var(--vx-time)) ease-out both,vx-glow calc(4.7s * var(--vx-time)) ease-in-out infinite;animation-delay:calc(var(--vx-delay,0s) * var(--vx-time)),calc(1.4s * var(--vx-time))}
html[data-vrt-motion=on] .vx-seen .vx-col-bars i{animation:vx-rise calc(1.5s * var(--vx-time)) ease-out both,vx-glow calc(4.7s * var(--vx-time)) ease-in-out infinite}
html[data-vrt-motion=on] .vx-seen .vx-tree :is(button,.vx-leaf),html[data-vrt-motion=on] .vx-seen .vx-waffle i{animation:vx-cell calc(.8s * var(--vx-time)) ease-out both,vx-glow calc(5.4s * var(--vx-time)) ease-in-out infinite;animation-delay:var(--vx-delay,0s),calc(1.2s * var(--vx-time))}
html[data-vrt-motion=on] .vx-seen:not(.vx-inview) :is(.vx-fill,.vx-hbar-fill,.pbar>i,.lnp-b>i,.pb-c,.pb-s,.vx-svg-bar,.vx-col-bars i,.vx-tree button,.vx-leaf,.vx-waffle i),html[data-vrt-motion=on] .vx-seen:not(.vx-inview) :is(.vx-fill,.vx-hbar-fill,.pbar>i,.lnp-b>i,.pb-c,.pb-s)::after{animation-play-state:paused!important}
@keyframes vx-grow{from{transform:scaleX(.08)}to{transform:scaleX(1)}}@keyframes vx-rise{from{transform:scaleY(.08)}to{transform:scaleY(1)}}@keyframes vx-glow{0%,100%{filter:brightness(1)}50%{filter:brightness(1.23) saturate(1.12)}}@keyframes vx-flow{0%,15%{transform:translateX(-110%)}75%,100%{transform:translateX(110%)}}@keyframes vx-cell{from{opacity:.8}to{opacity:1}}
@media(max-width:560px){.vx-section{padding:9px}.vx-tile{padding:8px}.vx-tree{height:125px}.vx-row{grid-template-columns:minmax(65px,1fr) minmax(40px,1fr) auto}.vx-sheet-tools{font-size:10px}.vx-controls{padding:14px}}

/* Data colors must never inherit metallic button skins. */
html body .vv-heat button[data-level],html body .vx-waffle button[data-vx-status]{background:var(--vx-data-color)!important;background-image:none!important;border:1.5px solid #6f8190!important;box-shadow:inset 0 1px 2px #ffffff55!important;min-height:0!important;padding:0!important;position:relative;overflow:hidden}
html body .vx-waffle button[data-vx-status]{display:block;width:100%;height:13px;border-radius:3px!important;cursor:pointer}
html body .vv-heat button[data-level="0"]{box-shadow:none!important}
html body .vv-heat button[data-level]:focus-visible,html body .vx-waffle button:focus-visible{outline:2px solid #1b263c!important;outline-offset:2px}
/* 2026-12-10 Paul：熱圖跟「款式狀態 100 格」一樣，一格一格由左到右、由下往上出現，不閃 */html[data-vrt-motion=on] .vx-seen .vv-heat button[data-level]{animation:vx-waffle-rise clamp(.32s,calc(.45s * var(--vx-time)),4s) cubic-bezier(.18,.75,.24,1) both;animation-delay:calc(var(--vx-delay,0s) * clamp(1,var(--vx-time),6))}html[data-vrt-motion=on] .vx-seen:not(.vx-inview) .vv-heat button[data-level]{animation-play-state:paused}html body .vv-heat button[data-level]::after{content:none!important;animation:none!important}html[data-vrt-motion=off] .vv-heat button,html body .vx-noanim button,html body .vx-noanim i{opacity:1!important;transform:none!important;animation:none!important}html body .vv-heat thead th:first-child,html body .vv-heat tbody th{position:sticky;left:0;z-index:3}
html[data-vrt-motion=on] .vx-waffle-wrap.vx-seen .vx-waffle button[data-vx-status]{animation:vx-waffle-rise clamp(.32s,calc(.45s * var(--vx-time)),4s) cubic-bezier(.18,.75,.24,1) both;animation-delay:calc(var(--vx-delay,0s) * clamp(1,var(--vx-time),6))}
html[data-vrt-motion=on] .vx-waffle-wrap.vx-seen:not(.vx-inview) .vx-waffle button{animation-play-state:paused}
@keyframes vx-waffle-rise{0%{opacity:0;transform:translateY(7px) scale(.65)}75%{opacity:1;transform:translateY(-1px) scale(1.025)}100%{opacity:1;transform:none}}
html[data-vrt-motion=off] .vx-waffle button,html[data-vx-settled="1"] .vx-waffle button{opacity:1!important;transform:none!important;animation:none!important}
html[data-vrt-motion=on] .vx-seen .vv-heat button[data-level]:not([data-level="0"])::after,html[data-vrt-motion=on] .vx-seen .vx-waffle button::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 15%,#fff9 48%,transparent 80%);animation:none;opacity:0}
html[data-vrt-motion=on] .vx-seen:not(.vx-inview) .vv-heat button::after,html[data-vrt-motion=on] .vx-seen:not(.vx-inview) .vx-waffle button::after{animation-play-state:paused!important}
html[data-vx-settled="1"] :is(.vx-seen,.mp-play) *,html[data-vx-settled="1"] :is(.vx-seen,.mp-play) *::after{animation:none!important;transition:none!important}
html[data-vx-settled="1"] .vx-runner{display:none!important}
html[data-vx-settled="1"] :is(.vx-seen,.mp-play) :is(.vx-fill,.vv-rank-bar,.mp-arc,.vv-series,.vx-svg-bar){opacity:1;transform:none}
.vx-detail{width:min(460px,calc(100vw - 26px));max-height:85dvh;overflow:auto;padding:17px;border:2px solid var(--vx-border);border-radius:13px;background:var(--vx-panel);color:var(--vx-ink);font:14px/1.5 system-ui,sans-serif}
.vx-detail::backdrop{background:#14243c99}.vx-detail h3{font-size:17px;margin:0 0 10px}.vx-detail p{color:var(--vx-muted);font-size:12px}.vx-detail dl{display:grid;grid-template-columns:1fr auto;gap:8px;margin:12px 0}.vx-detail dd{margin:0;font-weight:700;text-align:right}.vx-detail dt{color:var(--vx-muted)}.vx-detail-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.vx-detail-actions :is(button,a){font:inherit;padding:8px 10px;border:1.5px solid var(--vx-border);border-radius:6px;color:var(--vx-ink);background:var(--vx-panel);text-decoration:none;cursor:pointer}
.vx-detail table{width:100%;font-size:12px;border-collapse:collapse}.vx-detail td,.vx-detail th{padding:6px 3px;text-align:left;border-bottom:1px solid var(--vx-line)}

@media(prefers-reduced-motion:reduce){.vx-runner{display:none!important}.vx-seen *,.vx-seen *::after{animation:none!important;transition:none!important}}
`;
const st=d.createElement('style');st.id='vrt-visual-enhance-v2-css';st.textContent=css;d.head.appendChild(st);
const mode=()=>['loop','ambient','static'].includes(get('vrt_viz_replay_mode','loop'))?get('vrt_viz_replay_mode','loop'):'loop';
const interval=()=>[10,20,30,45,60,120,180,300].includes(Number(get('vrt_viz_replay_seconds','20')))?Number(get('vrt_viz_replay_seconds','20')):20;
let replayTimer=0,settleTimer=0;
let lastPlay=0;
function cycle(){
 if(!enabled()||d.hidden)return;
 lastPlay=Date.now();d.querySelectorAll('.vx-noanim').forEach(x=>x.classList.remove('vx-noanim'));
 html.dataset.vxSettled='0';
 const targets=[...visible].filter(x=>x.isConnected);
 for(const x of targets)x.classList.remove('vx-seen');
 void d.documentElement.offsetWidth;
 for(const x of targets)x.classList.add('vx-seen');
 w.dispatchEvent(new CustomEvent('vrt:visualreplay'));
 kick();
}
function schedule(){
 w.clearTimeout(replayTimer);w.clearTimeout(settleTimer);
 html.dataset.vxSettled='0';
 if(!enabled()||d.hidden)return;
 if(mode()==='loop'){
  replayTimer=w.setTimeout(function repeat(){if(enabled()&&!d.hidden){cycle();replayTimer=w.setTimeout(repeat,interval()*1000)}},interval()*1000);
 }else if(mode()==='static'){
  settleTimer=w.setTimeout(()=>{html.dataset.vxSettled='1';w.dispatchEvent(new CustomEvent('vrt:visualsettle'));},Math.max(4000,3500/speed()));
 }
}
function apply(){html.style.setProperty('--vx-time',String(1/speed()));html.dataset.vxDepth=String(depth());if(!w.VRTMotion)html.dataset.vrtMotion=(!media.matches&&get('vrt_visual_effects','on')!=='off')?'on':'off';d.querySelectorAll('.vx-settings-btn').forEach(b=>{b.textContent='⚙ '+L('特效','FX')+' '+speed()+'×';b.title=L('速度與3D強度設定','Speed and 3D settings')});d.querySelectorAll('.vx-sheet-state').forEach(x=>x.textContent=(enabled()?L('特效：開','Effects: on'):L('特效：關','Effects: off'))+' · '+speed()+'×');schedule();kick()}
function toggle(v){if(w.VRTMotion)w.VRTMotion.set(v);else{put('vrt_visual_effects',v?'on':'off');apply();w.dispatchEvent(new CustomEvent('vrt:motionchange'))}}
function settings(){let x=d.getElementById('vx-settings');if(!x){x=d.createElement('dialog');x.id='vx-settings';x.className='vx-controls';d.body.appendChild(x)}
x.innerHTML='<h3>'+L('平台特效設定','Platform effects')+'</h3><label>'+L('特效開關','Motion')+'<input type="checkbox" data-vx-on '+((w.VRTMotion?w.VRTMotion.requested:get('vrt_visual_effects','on')!=='off')?'checked':'')+'></label><label>'+L('動畫速度（預設慢速）','Motion speed (slow default)')+'<select data-vx-speed>'+[.1,.25,.5,.75,1,1.5,2].map(n=>'<option value="'+n+'" '+(n===speed()?'selected':'')+'>'+n+'×</option>').join('')+'</select></label><label>'+L('3D 立體強度','3D depth')+'<select data-vx-depth>'+[L('關閉','Off'),L('輕度','Light'),L('加強','Strong')].map((v,i)=>'<option value="'+i+'" '+(depth()===i?'selected':'')+'>'+v+'</option>').join('')+'</select></label><label>'+L('播放模式','Playback')+'<select data-vx-mode>'+[['loop',L('循環重播','Loop replay')],['ambient',L('播完保留微動態','Keep ambient motion')],['static',L('播完靜止','Stop after playback')]].map(([k,n])=>'<option value="'+k+'" '+(mode()===k?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label>'+L('重播間隔（秒）','Replay interval (sec)')+'<select data-vx-interval>'+[10,20,30,45,60,120,180,300].map(n=>'<option value="'+n+'" '+(interval()===n?'selected':'')+'>'+n+'</option>').join('')+'</select></label><p>'+L('一次設定，平台及彈窗共用。各圖表保持自己的節奏；動畫只呈現原始報表，不會產生即時假數字。','One setting across pages and details. Each chart retains its own rhythm; animations do not invent live data.')+'</p>'+(media.matches?'<p>'+L('系統已啟用減少動態效果。','System reduced motion is active.')+'</p>':'')+'<div class="vx-end"><button type="button" data-vx-close>'+L('完成','Done')+'</button></div>';
x.querySelector('[data-vx-on]').onchange=e=>{toggle(e.target.checked);apply()};
x.querySelector('[data-vx-speed]').onchange=e=>{put('vrt_viz_speed',e.target.value);apply()};
x.querySelector('[data-vx-depth]').onchange=e=>{put('vrt_viz_depth',e.target.value);apply()};
x.querySelector('[data-vx-mode]').onchange=e=>{put('vrt_viz_replay_mode',e.target.value);apply();cycle()};
x.querySelector('[data-vx-interval]').onchange=e=>{put('vrt_viz_replay_seconds',e.target.value);apply()};
x.querySelector('[data-vx-close]').onclick=()=>{if(x.close)x.close();else x.removeAttribute('open')};
if(!x.open){if(x.showModal)x.showModal();else x.setAttribute('open','')}
}
function settingsButton(){const b=d.createElement('button');b.type='button';b.className='vx-settings-btn';b.textContent='⚙ '+L('特效','FX')+' '+speed()+'×';b.onclick=e=>{e.stopPropagation();settings()};return b}
/* 12/20 驗收：頁首已有共用「頁面工具」（調色盤＋特效）時只留那一組：特效鈕改開本頁的特效設定（開關＋速度＋3D），頁首／浮動的「⚙ 特效 0.5×」和浮動 🎨 收起，不再重複 */
const sharedTool=k=>d.querySelector('.psj-shared-tools>button[data-psj-compact-tool="'+k+'"]:not([hidden])');
d.addEventListener('click',e=>{const t=e.target&&e.target.closest&&e.target.closest('.psj-shared-tools>button[data-psj-compact-tool="fx"]');if(!t)return;e.preventDefault();e.stopImmediatePropagation();settings()},true);
function mergeShared(){const fx=!!sharedTool('fx'),pal=!!sharedTool('pal');d.querySelectorAll('.vx-settings-btn').forEach(x=>{if(x.closest('.vx-sheet-tools,dialog'))return;if(fx)x.setAttribute('data-vx-merged','');else x.removeAttribute('data-vx-merged')});const vp=d.getElementById('vpBtn');if(vp){if(pal){if(vp.style.getPropertyValue('display')!=='none'){vp.dataset.vxMerged='1';vp.style.setProperty('display','none','important')}}else if(vp.dataset.vxMerged){delete vp.dataset.vxMerged;vp.style.removeProperty('display')}}}
function ensureControls(){
 const b=d.querySelector('[data-vrt-effects-switch]');if(b&&!b.parentElement.querySelector('.vx-settings-btn'))b.after(settingsButton());
 mergeShared();
 d.querySelectorAll('.sheet.on .sh-box').forEach(box=>{if(box.querySelector('.vx-sheet-tools'))return;const row=d.createElement('div');row.className='vx-sheet-tools';const state=d.createElement('span');state.className='vx-sheet-state';state.textContent=(enabled()?L('特效：開','Effects: on'):L('特效：關','Effects: off'))+' · '+speed()+'×';row.append(state,settingsButton());box.querySelector('.sh-hd')?.after(row)});
}
const ns='http://www.w3.org/2000/svg',svg=(tag,attrs)=>{const a=d.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>a.setAttribute(k,v));return a};
const watched=new Set(),visible=new Set(),runners=new Map();let raf=0,last=0,phase=0,drawAt=0;
function kick(){if(!raf&&html.dataset.vxSettled!=='1'&&enabled()&&!d.hidden&&[...runners.keys()].some(s=>visible.has(s)&&s.isConnected)){last=0;raf=w.requestAnimationFrame(frame)}}
function frame(t){raf=0;if(d.hidden||!enabled()||html.dataset.vxSettled==='1')return;const dt=last?Math.min(.08,(t-last)/1000):0;last=t;phase+=dt*speed();if(t-drawAt>=35){drawAt=t;for(const [s,list] of runners){if(!s.isConnected||!visible.has(s))continue;for(const x of list){try{const p=x.path.getPointAtLength(x.len*((phase/x.period+x.offset)%1));x.dot.setAttribute('cx',p.x);x.dot.setAttribute('cy',p.y)}catch(_){}}}}
kick()}
const io=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{for(const e of es){const x=e.target;if(e.isIntersecting&&e.intersectionRatio>0){visible.add(x);x.classList.add('vx-seen','vx-inview')}else{visible.delete(x);x.classList.remove('vx-inview')}}kick()},{threshold:[0,.01]}):null;
function watch(x){if(x.closest('#kn-mask,.pkn-mask,.gip-ov,.modal,dialog,[aria-modal="true"],[data-fx="off"]')||watched.has(x))return;watched.add(x);if(io)io.observe(x);else{x.classList.add('vx-seen','vx-inview');visible.add(x)}}
function decorateSvg(s){
 if(s.closest('#kn-mask,.pkn-mask,.gip-ov,.modal,dialog,[aria-modal="true"],[data-fx="off"]')||s.dataset.vxSvg)return;s.dataset.vxSvg='1';watch(s);
 if(s.matches('svg.chart,svg.spark'))s.querySelectorAll('rect').forEach((r,i)=>{if(Number(r.getAttribute('height'))>0){r.classList.add('vx-svg-bar');r.style.setProperty('--vx-delay',((i%10)*.06)+'s')}});
 const list=[];const group=svg('g',{'pointer-events':'none','aria-hidden':'true','class':'vx-geometry'});
 const series=[...s.querySelectorAll(s.classList.contains('vv-trend')?'.vv-series':'polyline')].slice(0,4);
 for(let i=0;i<series.length;i++){const p=series[i],color=getComputedStyle(p).stroke||C[i];const parts=p.tagName.toLowerCase()==='path'?(p.getAttribute('d')||'').split(/(?=M)/).filter(x=>x.includes('L')):null;
  const geoms=parts?parts.slice(0,14).map(seg=>svg('path',{d:seg,fill:'none',stroke:'none'})):[p];for(const [j,g] of geoms.entries()){if(g!==p)group.appendChild(g);const dot=svg('circle',{r:3.5,fill:color,class:'vx-runner',cx:0,cy:0});dot.style.color=color;group.appendChild(dot);list.push({path:g,dot,len:0,period:5+(i*.8)+(j%3)*.5,offset:(j*.17+i*.24)%1})}}
 if(list.length){s.appendChild(group);for(const x of list){try{x.len=x.path.getTotalLength();const pt=x.path.getPointAtLength(0);x.dot.setAttribute('cx',pt.x);x.dot.setAttribute('cy',pt.y)}catch(_){x.len=0}if(x.len<=0)x.dot.remove()}const valid=list.filter(x=>x.len>0);if(valid.length)runners.set(s,valid)}
 kick()
}
function cleanup(){for(const x of watched)if(!x.isConnected){io?.unobserve(x);visible.delete(x);watched.delete(x);runners.delete(x)}}
const heatColors=['#e3e9ee','#9bcdf8','#439cdd','#13a78b','#e7a42f'];
function dataColors(){
 d.querySelectorAll('.vv-heat button[data-level]').forEach((b,i)=>{
   const color=heatColors[Number(b.dataset.level)]||heatColors[0];
   if(b.dataset.vxDataColor!==color){b.dataset.vxDataColor=color;b.style.setProperty('--vx-data-color',color);b.style.setProperty('background',color,'important');b.style.setProperty('background-image','none','important');}
 });
 /* 由下往上、由左到右的出現順序；線別欄固定在左邊（手機往右滑到最新日也看得到是哪一組），一打開就捲到最新日 */
 /* 2026-12-10 Paul：設 30 秒重播，但資料同步重畫表格時又會動 → 兩次重播之間新畫出來的表格直接顯示，不再動 */
 d.querySelectorAll('table.vv-heat').forEach(t=>{if(!t.dataset.vxBorn){t.dataset.vxBorn='1';if(lastPlay&&Date.now()-lastPlay<interval()*1000-500)t.classList.add('vx-noanim');else lastPlay=Date.now();}const rows=[...t.tBodies[0]?.rows||[]],R=rows.length,C=Math.max(1,...rows.map(r=>r.querySelectorAll('button[data-level]').length));const step=Math.min(.035,2.6/Math.max(1,R*C));
   rows.forEach((r,ri)=>r.querySelectorAll('button[data-level]').forEach((b,ci)=>b.style.setProperty('--vx-delay',(((R-1-ri)*C+ci)*step).toFixed(3)+'s')));
   const pan=t.closest('.vv-panel,.vv-dialog,section,.vx-tile')||t.parentElement;let bg='';for(let e=pan;e&&!bg;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(c&&c!=='transparent'&&!/rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(c))bg=c}
   t.querySelectorAll('thead th:first-child,tbody th').forEach(h=>{h.style.background=bg||'var(--vv-bg)';h.style.boxShadow='4px 0 6px -4px rgba(0,0,0,.25)'});
   const sc=t.closest('.vv-heat-scroll');if(sc&&!sc.dataset.vxEnd){sc.dataset.vxEnd='1';requestAnimationFrame(()=>{sc.scrollLeft=sc.scrollWidth})}});
 d.querySelectorAll('.vv-heat-scroll').forEach(watch);
}
function heatLegend(){d.querySelectorAll('[data-vv-panel="heat"],.vv-dialog').forEach(p=>{if(!p.querySelector('.vv-heat')||p.querySelector('.vx-heat-key'))return;const x=d.createElement('div');x.className='vx-heat-key';const labels=[L('無日報','No report'),L('低／零','Low/zero'),L('中','Medium'),L('較高','Higher'),L('高','High')];x.innerHTML=labels.map((v,i)=>'<span><i style="background:'+['#a6b2bf36','#9bcdf8','#439cdd','#13a78b','#e7a42f'][i]+'"></i>'+v+'</span>').join('');p.querySelector('.vv-heat-scroll')?.after(x)})}
function section(title){const x=d.createElement('section');x.className='vx-section';x.innerHTML='<h3>'+E(title)+'</h3><div class="vx-grid"></div>';return x}
function tile(parent,title){const x=d.createElement('div');x.className='vx-tile';x.innerHTML='<h4>'+E(title)+'</h4>';parent.querySelector('.vx-grid').append(x);return x}
function note(p,s){const x=d.createElement('p');x.textContent=s;p.appendChild(x)}
function legend(p,items){const x=d.createElement('div');x.className='vx-labels';x.innerHTML=items.map(it=>'<span><i style="background:'+it.c+'"></i>'+E(it.name)+'</span>').join('');p.appendChild(x)}
function barRows(p,items,unit='',cb){const max=Math.max(1,...items.map(x=>pos(x.v)));items.forEach((it,i)=>{const row=d.createElement(cb?'button':'div');row.className='vx-row';if(cb){row.type='button';row.onclick=()=>cb(it,row)}row.innerHTML='<span>'+E(it.name)+'</span><span class="vx-track"><i class="vx-fill" style="width:'+pos(it.v)/max*100+'%;--vx-fill:'+(it.c||C[i%8])+'"></i></span><b>'+F(it.v)+(unit?' '+E(unit):'')+'</b>';p.appendChild(row)})}
function stack(p,items){const total=items.reduce((a,x)=>a+pos(x.v),0);if(!total){note(p,L('無可用資料','No data'));return}const el=d.createElement('div');el.className='vx-stack';el.innerHTML=items.map((x,i)=>'<i class="vx-fill" title="'+E(x.name+' '+F(x.v))+'" style="width:'+pos(x.v)/total*100+'%;--vx-fill:'+(x.c||C[i%8])+'"></i>').join('');p.appendChild(el)}
function columns(p,items,keys,labels){if(!items.length){note(p,L('無可用資料','No data'));return}const max=Math.max(1,...items.flatMap(x=>keys.map(k=>pos(x[k]))));const el=d.createElement('div');el.className='vx-cols-scroll';el.innerHTML='<div class="vx-cols">'+items.map(x=>'<div class="vx-col"><div class="vx-col-bars">'+keys.map((k,i)=>N(x[k])===null?'':`<i style="height:${pos(x[k])/max*100}%;--vx-fill:${labels[i].c}" title="${E(x.name+' · '+labels[i].name+' '+F(x[k]))}"></i>`).join('')+'</div><small>'+E(x.name)+'</small></div>').join('')+'</div>';p.appendChild(el);legend(p,labels)}
function tree(p,items,cb){const sorted=items.filter(x=>pos(x.v)>0).slice().sort((a,b)=>b.v-a.v);const total=sorted.reduce((a,x)=>a+pos(x.v),0);if(!total){note(p,L('無可用資料','No data'));return}
const top=sorted.slice(0,8);const other=sorted.slice(8).reduce((a,x)=>a+pos(x.v),0);if(other>0)top.push({name:L('其他','Other'),v:other,c:C[8]});const bins=[[],[]];let sums=[0,0];top.forEach((x,i)=>{const b=i===0?0:(sums[0]<=sums[1]?0:1);bins[b].push(x);sums[b]+=pos(x.v)});const el=d.createElement('div');el.className='vx-tree';bins.forEach((bin,j)=>{if(!sums[j])return;const col=d.createElement('div');col.style.width=sums[j]/total*100+'%';bin.forEach((x,i)=>{const b=d.createElement(cb&&x.key!=null?'button':'span');if(b.tagName==='BUTTON'){b.type='button';b.onclick=()=>cb(x)}else b.className='vx-leaf';b.style.flex=String(pos(x.v));b.style.setProperty('--vx-fill',x.c||C[(i+j*4)%8]);b.style.setProperty('--vx-delay',(i*.1)+'s');b.title=x.name+' '+F(x.v)+' ('+F(pos(x.v)/total*100)+'%)';b.innerHTML='<span>'+E(x.name)+'</span><small>'+F(x.v)+'</small>';col.appendChild(b)});el.appendChild(col)});p.appendChild(el);
 note(p,L('面積＝各列數量占比；前8列及其他。','Area = quantity share; top 8 rows plus other.'))
}
function riskKey(row,today){if(!(N(row.qty)>0&&N(row.balance)>0))return null;const s=String(row.shipDate||'');if(!/^\d{4}-\d\d-\d\d$/.test(s)||!Number.isFinite(Date.parse(s))||!Number.isFinite(Date.parse(today)))return 'undated';const n=Math.round((Date.parse(s)-Date.parse(today))/86400000);return n<0?'late':n<=14?'soon':n<=30?'next': 'later'}
function production(rows,today){
 const anchor=d.getElementById('krow'),body=d.getElementById('ptbody');if(!anchor||!body||!Array.isArray(rows))return;
 d.getElementById('vx-production-risk')?.remove();
 const x=section(L('訂單交期與未完成量','Due dates and outstanding quantities'));x.id='vx-production-risk';anchor.after(x);
 const spec=[['late',L('已逾期','Overdue'),'#d84d55'],['soon',L('0–14 天','0–14 days'),'#e88c28'],['next',L('15–30 天','15–30 days'),'#d3a42a'],['later',L('30 天以上','Over 30 days'),'#1684df'],['undated',L('未有交期','No date'),'#718096']];
 const buckets=spec.map(([key,name,c])=>({key,name,c,v:0,count:0}));const cust=new Map();
 rows.forEach((r,i)=>{const k=riskKey(r,today);if(body.children[i]){body.children[i].removeAttribute('data-vx-hidden');body.children[i].dataset.vxRisk=k||''}if(!k)return;const b=buckets.find(x=>x.key===k);b.v+=pos(r.balance);b.count++;const label=String(r.customer||L('未指定','Unassigned')).split(',')[0];cust.set(label,(cust.get(label)||0)+pos(r.balance))});
 const a=tile(x,L('交期風險｜未完成件數','Due risk | outstanding pieces'));stack(a,buckets);let active='';const msg=d.createElement('p');msg.textContent=L('點分類可篩選下方原明細；再點一次恢復。','Select a category to filter the original table; select again to clear.');
 barRows(a,buckets.map(b=>({...b,name:b.name+' · '+b.count+L('款',' styles')})),L('件','pcs'),(it,row)=>{active=active===it.key?'':it.key;let n=0;[...body.children].forEach(tr=>{const show=!active||tr.dataset.vxRisk===active;tr.dataset.vxHidden=show?'0':'1';if(show)n++});a.querySelectorAll('button.vx-row').forEach(b=>b.setAttribute('aria-pressed',String(b===row&&!!active)));msg.textContent=active?L('顯示原明細 ','Showing ')+n+L(' 款；再點可恢復全部。',' styles; select again to clear.'):L('已恢復原篩選全部明細。','All originally filtered rows restored.')});a.appendChild(msg);
 const b=tile(x,L('客戶未完成量｜依現有款式清單','Customer outstanding | current style list'));tree(b,[...cust].map(([name,v],i)=>({name,v,c:C[i%8]})));note(b,L('沿用原款式未完成量與首列客戶名稱，非 PO 細分；僅現有篩選範圍。','Uses current style balances and first displayed customer, not a PO-level split.'));
 watch(x)
}
function customer(data,tab,periods){if(!data)return;const root=d.getElementById(tab);if(!root||tab==='import'||tab==='detail')return;root.querySelector('.vx-customer-viz')?.remove();const x=section(L('動態分析｜原始報表資料','Visual analysis | original report'));x.classList.add('vx-customer-viz');
 const k=root.querySelector('.kpis');if(k)k.after(x);else{const first=root.querySelector('.card');if(first)first.before(x);else root.prepend(x)}
 const cust=(data.customers||[]).map((v,i)=>({name:String(v.customer||'—'),v:pos(v.orderQty),done:N(v.completedQty),bal:N(v.balanceQty),key:i,c:C[i%8]}));
 const clickCustomer=it=>{if(typeof w.customerDetail==='function')w.customerDetail(it.key)};
 if(tab==='dashboard'){
  const o=data.overall;if(!o){x.remove();return}const a=tile(x,L('訂單、完成、未完成｜同一刻度','Order, complete, balance | same scale'));barRows(a,[{name:L('訂單','Order'),v:o.orderQty,c:C[0]},{name:L('完成','Complete'),v:o.completedQty,c:C[1]},{name:L('未完成','Balance'),v:o.balanceQty,c:C[4]}],L('件','pcs'));note(a,L('直接採用 Dashboard 快照，不重算其完成率。','Dashboard snapshot; completion rate is not recalculated.'));
  const b=tile(x,L('客戶訂單占比樹狀圖','Customer order treemap'));tree(b,cust,clickCustomer);
  const c=tile(x,L('待作、缺布、在製與成品','Not sewn, no fabric, WIP and FG'));barRows(c,[{name:L('待車縫','Not sewing'),v:o.actualNotSewn,c:C[3]},{name:L('缺布','No fabric'),v:o.noFabric,c:C[4]},{name:'Cut WIP',v:o.cuttingWip,c:C[2]},{name:'FG pcs',v:o.fgPcs,c:C[1]}],L('件','pcs'));note(c,L('各欄可能重疊，不相加。','Measures may overlap; not summed.'));
 }else if(tab==='customer'){
  const a=tile(x,L('客戶訂單排名（前8列）','Customer order rank (top 8 rows)'));barRows(a,cust.slice().sort((a,b)=>b.v-a.v).slice(0,8),L('件','pcs'),clickCustomer);
  const b=tile(x,L('客戶未完成量分布','Customer balance distribution'));tree(b,cust.map(z=>({...z,v:pos(z.bal)})),clickCustomer)
 }else if(tab==='product'){
  const products=(data.products||[]).map((r,i)=>({name:String(r.product||'—')+' #'+(i+1),v:pos(r.orderQty),done:N(r.completedQty),bal:N(r.balanceQty),c:C[i%8]}));const a=tile(x,L('產品組合樹狀圖','Product mix treemap'));tree(a,products);note(a,L('保留原報表重複產品列；# 為來源列序號，不自行合併。','Repeated product rows retained; # is the source row number.'));
  const b=tile(x,L('產品完成／未完成比較','Product completed vs balance'));columns(b,products.slice().sort((a,b)=>b.v-a.v).slice(0,8).map(z=>({...z,name:z.name.slice(0,13)})),['done','bal'],[{name:L('完成','Completed'),c:C[1]},{name:L('未完成','Balance'),c:C[4]}]);note(b,L('前8列依訂單量；負數不繪柱，明細保留原值。','Top 8 by order; negative values not plotted; original table retained.'))
 }else if(tab==='trend'){
  const a=tile(x,L('ETD 期間訂單與完成比較','ETD order vs completion'));const items=(periods||[]).slice().sort((a,b)=>a.period.localeCompare(b.period)).slice(-18).map(z=>({name:z.period,order:N(z.order),done:N(z.done),bal:N(z.bal)}));columns(a,items,['order','done','bal'],[{name:L('訂單','Order'),c:C[0]},{name:L('完成','Completed'),c:C[1]},{name:L('未完成','Balance'),c:C[4]}]);note(a,L('依原報表 ETD 期間，最多18個；非每日即時實績。負值保留於原明細。','Up to 18 ETD periods; not live daily output. Negative values remain in the original table.'))
 }
 watch(x)
}
function hub(top,groups,open){if(!top||!Array.isArray(groups)||groups.length<2)return;const g=groups[0],label=String(g.kpis?.[0]?.[1]??'');if(!label)return;const rows=groups.filter(v=>String(v.kpis?.[0]?.[1]??'')===label).map((v,i)=>{const raw=String(v.kpis[0][0]).trim();return {name:String(v.title||'—'),v:/^-?[\d,]+(?:\.\d+)?%?$/.test(raw)?Number(raw.replace(/[,%]/g,'')):null,raw,record:v,c:C[i%8]}}).filter(v=>v.v!=null&&v.v>=0);if(rows.length<2||rows.some(v=>v.raw.endsWith('%')!==rows[0].raw.endsWith('%')))return;
 const x=section(L('目前清單｜同指標比較','Current list | common metric'));x.classList.add('vx-hub-viz');const a=tile(x,label);barRows(a,rows.slice().sort((a,b)=>b.v-a.v).slice(0,8),rows[0].raw.endsWith('%')?'%':'',it=>open?.(it.record));note(a,L('只比較相同指標之前8項；點選可開啟原卡片。','Top 8 comparable entries; select to open original card.'));top.appendChild(x);watch(x)
}
function statusWaffle(){const v=w.VRTVisualOverview?.views?.get('production'),m=v?.model,p=d.querySelector('#vrtVisualProduction [data-vv-panel="status"]');if(!p||!m?.statuses||p.querySelector('.vx-waffle-wrap'))return;const total=m.statuses.reduce((a,x)=>a+pos(x.count),0);if(!total)return;
 const x=d.createElement('div');x.className='vx-waffle-wrap';const labels={none:L('未開始','Not started'),cut:L('裁剪中','Cutting'),sew:L('車縫中','Sewing'),done:L('完成','Complete')},colors={none:C[8],cut:C[0],sew:C[3],done:C[1]};let offset=0,ends=m.statuses.map(s=>{offset+=pos(s.count);return {end:offset,key:s.key}});const htmlCells=Array.from({length:100},(_,i)=>{const q=(i+.5)*total/100,k=ends.find(e=>q<=e.end)?.key||ends.at(-1).key;return '<button type="button" data-vx-status="'+k+'" aria-label="'+E(labels[k])+'" title="'+E(labels[k])+'" style="--vx-data-color:'+colors[k]+';background:'+colors[k]+'!important;--vx-delay:'+(i*.026).toFixed(3)+'s"></button>'}).join('');x.innerHTML='<h4 style="margin:10px 0 4px">'+L('款式狀態｜100格占比','Style status | 100-cell share')+'</h4><div class="vx-waffle">'+htmlCells+'</div>';legend(x,m.statuses.map(s=>({name:labels[s.key]+' '+F(s.count),c:colors[s.key]})));note(x,L('每格約 1%，取整示意；精確款數以上表為準。','Each cell represents about 1%; exact counts above.'));if(lastPlay&&Date.now()-lastPlay<interval()*1000-500)x.classList.add('vx-noanim');p.append(x);watch(x);x.addEventListener('click',e=>{const b=e.target.closest('[data-vx-status]');if(b)chartDetail(v,{kind:'status',key:b.dataset.vxStatus})})
}
function chartDetail(view,sel){
 const m=view?.model;if(!m)return false;
 const statusNames={none:L('未開始','Not started'),cut:L('裁剪中','Cutting'),sew:L('車縫中','Sewing'),done:L('完成','Complete')};
 const fmtLine=l=>(l.section==='Garment'?L('成衣','Garment'):l.section==='Apron'?L('圍裙','Apron'):l.section)+' '+l.name;
 let title='',pairs=[],link='',extra='',filter=null;
 if(sel.kind==='status'){
  const s=m.statuses?.find(x=>x.key===sel.key);if(!s)return false;
  title=statusNames[s.key];pairs=[[L('款數','Styles'),F(s.count)],[L('占全部款式','Share'),m.styleCount?F(s.count/m.styleCount*100)+'%':'—']];
  extra='<p>'+L('依目前款式總表，非選取期間的日報。','Based on the current style list, not daily reports for the period.')+'</p>';
  filter=()=>w.vrtVisualFilterStatus?.(s.key);
 }else if(sel.kind==='line'){
  const l=m.lines?.find(x=>x.key===sel.key);if(!l)return false;
  title=fmtLine(l);pairs=[[L('期間','Period'),m.start+' – '+m.anchor],[L('車縫產量','Sewn pcs'),F(l.stats.pieces)],[L('效率','Efficiency'),l.stats.eff==null?'—':F(l.stats.eff)+'%'],[L('日報天數','Reported days'),F(l.stats.dayCount)]];
  const rows=(l.rows||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,12);
  if(rows.length)extra='<p>'+L('最近日報列（最多12筆）','Latest report rows (up to 12)')+'</p><table><thead><tr><th>'+L('日期','Date')+'</th><th>'+L('件數','Pieces')+'</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+E(r.date)+'</td><td>'+F(r.pieces)+'</td></tr>').join('')+'</tbody></table>';
  link='vrt_hub_v1.html?v=20261204.2#output/drill/'+encodeURIComponent(l.name||'');
  filter=()=>{view.options.line=l.key;view.render(true)};
 }else if(sel.kind==='date'){
  const l=sel.line?m.lines?.find(x=>x.key===sel.line):null;
  const rows=l?(l.rows||[]).filter(r=>r.date===sel.key):null;
  const a=l?(rows.length?w.VRTVisualCore.aggregate(rows):null):null;
  const day=m.daily?.find(r=>r.date===sel.key);title=(l?fmtLine(l)+' · ':'')+sel.key;
  pairs=[[L('車縫產量','Sewn pcs'),F(l?a?.pieces:day?.sew)],[L('效率','Efficiency'),(l?a?.eff:day?.eff)==null?'—':F(l?a.eff:day.eff)+'%']];
  if(!l)pairs.push([L('裁剪產量','Cut pcs'),F(day?.cut)]);
  if(l&&!rows.length)extra='<p>'+L('這條線當日沒有日報，不代表產量為零。','No report for this line on this date; not a zero value.')+'</p>';
  if(l){link='vrt_hub_v1.html?v=20261204.2#output/drill/'+encodeURIComponent(l.name||'');if(rows.length)extra+='<p>'+L('日報筆數','Report rows')+'：'+rows.length+'</p>'}
  filter=()=>{view.selectedDate=sel.key;if(l)view.options.line=l.key;view.render(true)};
 }else return false;
 let box=d.getElementById('vx-chart-detail');if(box?.open)box.close();if(!box){box=d.createElement('dialog');box.id='vx-chart-detail';box.className='vx-detail';d.body.appendChild(box)}
 box.innerHTML='<h3>'+E(title)+'</h3><dl>'+pairs.map(([a,b])=>'<dt>'+E(a)+'</dt><dd>'+E(b)+'</dd>').join('')+'</dl>'+extra+'<div class="vx-detail-actions"><button type="button" data-filter>'+L('連動原圖／總表','Filter original view')+'</button>'+(link?'<a href="'+E(link)+'" target="_top">'+L('開啟線別詳細卡','Open line detail')+' →</a>':'')+'<button type="button" data-close>'+L('關閉','Close')+'</button></div>';
 box.querySelector('[data-filter]').onclick=()=>{box.close();filter?.()};
 box.querySelector('[data-close]').onclick=()=>box.close();
 box.showModal();return true;
}
function injectFrame(f){try{const child=f.contentDocument;if(!child?.head||child===d||f.contentWindow.location.origin!==location.origin||!f.contentWindow.location.pathname.endsWith('.html'))return;if(f.contentWindow.VRTVisualPlus||child.querySelector('script[data-vx-shared],script[src*="vrt-visual-enhance-v2.js"]'))return;const s=child.createElement('script');s.src=src;s.dataset.vxShared='1';child.head.appendChild(s)}catch(_){}}
function scan(){cleanup();ensureControls();heatLegend();dataColors();statusWaffle();d.querySelectorAll('svg.vv-trend,svg.chart,svg.spark').forEach(decorateSvg);d.querySelectorAll('.pbar,.lnp-b,.pb,.vx-track,.vx-section,.vx-waffle-wrap,.vx-hbar-track').forEach(watch);d.querySelectorAll('iframe').forEach(f=>{if(!f.dataset.vxFrame){f.dataset.vxFrame='1';f.addEventListener('load',()=>injectFrame(f))}injectFrame(f)});kick()}
let queued=0;function queue(){if(queued)return;queued=w.setTimeout(()=>{queued=0;scan()},110)}
function boot(){apply();scan();try{const a=w.vrtVisualProgressData?.();if(a)production(a.rows,a.today);const b=w.vrtVisualCustomerData?.();if(b)customer(b.data,b.tab,b.periods)}catch(e){console.warn('VRT visual snapshot unavailable',e)}
 new MutationObserver(rs=>{if(rs.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1)))queue()}).observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']});d.addEventListener('visibilitychange',()=>{if(!d.hidden){apply();queue()}else if(raf){w.cancelAnimationFrame(raf);raf=0}});w.addEventListener('storage',e=>{if(['vrt_viz_speed','vrt_viz_depth','vrt_visual_effects','vrt_lang','vrt_viz_replay_mode','vrt_viz_replay_seconds'].includes(e.key)){apply();queue()}});w.addEventListener('vrt:motionchange',()=>{apply();queue()});media.addEventListener?.('change',apply)}
w.VRTVisualPlus={get speed(){return speed()},get depth(){return depth()},settings,production,customer,hub,apply,chartDetail,version:'20261209.1'};
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
