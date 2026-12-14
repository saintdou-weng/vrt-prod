/* 2026-12-15 I60：頁面上的數字卡片（.kpi、頁首 .hstat）點了可以往下看：
   卡片 → 同一區塊表格的「📅 月／年明細」（月 → 每天 → 每一筆 → 回原本那筆）。
   沿用共用 period-drill，不另做新畫面；卡片原本就能點的（有自己的功能）不動。只讀，不改資料。 */
(function(){try{
  if(window.__vrtCardDrill)return;window.__vrtCardDrill=1;
  var d=document;
  function lang(){var l=(d.documentElement.lang||'').toLowerCase();return l.indexOf('km')===0?'km':l.indexOf('en')===0?'en':'zh'}
  function T(zh,en,km){var l=lang();return l==='en'?en:l==='km'?km:zh}
  function vis(e){return !!(e&&e.offsetParent!==null&&e.getClientRects().length)}
  function box(card){
    if(card.classList.contains('hstat'))return d.querySelector('.sec.on,.section.on,.tab-pane.active,.panel.on,main')||d.body;
    return card.closest('.sec,section,.tab-pane,.panel,[id^="sec-"],[id^="tab-"],[id^="pg-"],.page,main')||d.body;
  }
  function btnFor(card){var b=box(card);var list=[].filter.call(b.querySelectorAll('.pd-btn'),vis);return list[0]||null}
  function eligible(c){
    if(c.closest('table,a,button,[onclick],#vsdBox,.pd-box,[role=dialog]'))return false;
    if(c.hasAttribute('onclick')||c.querySelector('a,button,[onclick]'))return false;
    if(getComputedStyle(c).cursor==='pointer')return false;
    return true;
  }
  var css=false;
  function mark(){
    if(!window.VRTPeriodDrill)return;
    if(!css){css=true;var s=d.createElement('style');s.textContent='[data-cd]{cursor:pointer}[data-cd]:hover{outline:2px solid #3b82f6;outline-offset:1px}';(d.head||d.documentElement).appendChild(s)}
    [].forEach.call(d.querySelectorAll('.kpi,.hstat'),function(c){
      if(c.hasAttribute('data-cd')||c.hasAttribute('data-cd-no'))return;
      if(!vis(c))return;
      if(!eligible(c)){c.setAttribute('data-cd-no','');return}
      if(!btnFor(c))return;
      c.setAttribute('data-cd','');c.title=T('點開看明細（月 → 每天 → 每一筆）','Open details (month → day → record)','បើកលម្អិត (ខែ → ថ្ងៃ → កំណត់ត្រា)');
    });
  }
  d.addEventListener('click',function(e){
    var c=e.target.closest&&e.target.closest('[data-cd]');
    if(c){var b=btnFor(c);if(b){e.preventDefault();b.click();return}}
    clearTimeout(mark._t);mark._t=setTimeout(mark,1500);
  });
  function start(){setTimeout(mark,3000);setTimeout(mark,8000)}
  if(d.readyState==='complete')start();else addEventListener('load',start,{once:true});
}catch(e){}})();
