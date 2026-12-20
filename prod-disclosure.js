(() => {
 'use strict';
 window.PRODRememberDisclosure=(details,key,defaultOpen=true)=>{
   if(!details||details.dataset.prodRemember)return;
   details.dataset.prodRemember='1';
   let v=null;try{v=localStorage.getItem(key)}catch(_){}
   details.open=v===null?defaultOpen:v==='1';
   const summary=details.querySelector(':scope > summary');
   let state=null;
   if(details.classList.contains('prod-fold')&&summary){
     state=document.createElement('span');state.className='prod-fold-state';state.setAttribute('aria-hidden','true');summary.append(state);
   }
   const paint=()=>{if(!state)return;const lang=document.documentElement.lang||'';
     state.textContent=/^en/i.test(lang)?(details.open?'Collapse ▴':'Expand ▾'):/^(?:km|kh)/i.test(lang)?(details.open?'បិទ ▴':'បើក ▾'):(details.open?'收起 ▴':'展開 ▾');
   };
   paint();
   if(state)new MutationObserver(paint).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
   details.addEventListener('toggle',()=>{paint();try{localStorage.setItem(key,details.open?'1':'0')}catch(_){}});
 };
 const boot=()=>document.querySelectorAll('details[data-prod-fold]').forEach(x=>PRODRememberDisclosure(x,x.dataset.prodFold,x.hasAttribute('open')));
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();

/* Shared responsive controls; keep original handlers and permissions. */
(()=>{const d=document;const src='https://saintdou-weng.github.io/ac-admin/shared/psj-inline-controls-v1.js?v=20261220.inline1';if(!d.querySelector('script[src*="/psj-inline-controls-v1.js"]')){const s=d.createElement('script');s.src=src;d.head.append(s);}})();
