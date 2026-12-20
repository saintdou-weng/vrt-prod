/* Start visible reports at the beginning of their animation, not while offscreen. */
(() => {
 'use strict';
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const entries=new Map(),visible=new Set();
 const get=(k,f)=>{try{return localStorage.getItem(k)??f}catch(_){return f}};
 const enabled=()=>!media.matches&&(window.VRTMotion?.enabled??get('vrt_visual_effects','on')!=='off');
 const speed=()=>Math.max(.1,Math.min(2,Number(get('vrt_viz_speed','0.5'))||.5));
 function play(canvas) {
   const e=entries.get(canvas);
   if(!e||e.played||!visible.has(canvas)||!enabled()||document.hidden)return;
   if(!e.chart.data.datasets.some(d=>d.data.some(x=>Number(x)>0)))return;
   e.played=true;
   const o=e.chart.options;
   o.animation={duration:Math.round(850/speed()),easing:'easeOutCubic',animateRotate:true};
   e.chart.reset();
   e.chart.update();
 }
 const io=new IntersectionObserver(es=>{
   for(const e of es){if(e.isIntersecting&&e.intersectionRatio>=.12){visible.add(e.target);play(e.target)}else visible.delete(e.target)}
 },{threshold:[0,.12]});
 function refresh() {
   if(!enabled())for(const e of entries.values()){e.chart.stop();e.chart.options.animation=false;e.chart.update('none');e.played=false}
   else for(const c of visible)play(c);
 }
 addEventListener('vrt:motionchange',refresh);
 document.addEventListener('visibilitychange',refresh);
 window.PRODCanvasMotion={
   start(charts){for(const chart of Object.values(charts)){const c=chart.canvas;if(!c)continue;chart.stop();chart.options.animation=false;chart.update('none');entries.set(c,{chart,played:false});io.observe(c)}},
   clear(){io.disconnect();visible.clear();entries.clear()}
 };
})();
