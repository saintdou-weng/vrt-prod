(() => {
 'use strict';
 window.PRODRememberDisclosure=(details,key,defaultOpen=true)=>{
   if(!details||details.dataset.prodRemember)return;
   details.dataset.prodRemember='1';
   let v=null;try{v=localStorage.getItem(key)}catch(_){}
   details.open=v===null?defaultOpen:v==='1';
   details.addEventListener('toggle',()=>{try{localStorage.setItem(key,details.open?'1':'0')}catch(_){}});
 };
 const boot=()=>document.querySelectorAll('details[data-prod-fold]').forEach(x=>PRODRememberDisclosure(x,x.dataset.prodFold,x.hasAttribute('open')));
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
