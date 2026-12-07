/* site-v3-3d front door: the + menu (m4, hub, tiled moon) and the quiet scroll hint. */
(function(){
'use strict';
function ready(f){if(document.readyState==='loading')addEventListener('DOMContentLoaded',f);else f()}
ready(function(){
  /* + menu */
  var b=document.querySelector('.fd-plus'),m=document.querySelector('.fd-plusm');
  if(b&&m){
    var set=function(o){m.hidden=!o;b.setAttribute('aria-expanded',o?'true':'false')};
    b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();set(m.hidden)});
    document.addEventListener('click',function(e){if(!m.hidden&&!e.target.closest('.fd-tr'))set(false)});
    addEventListener('keydown',function(e){if(e.key==='Escape'&&!m.hidden){set(false);b.focus()}});
  }

  /* counts come from the items themselves, so every summary adds up */
  function n(sel){return [].filter.call(document.querySelectorAll(sel),function(e){return getComputedStyle(e).display!=='none'}).length}
  function put(sel,re,v){[].forEach.call(document.querySelectorAll(sel),function(e){if(re.test(e.textContent))e.textContent=e.textContent.replace(re,v)})}
  function recount(){
    var nf=n('#film .it'),np=n('#photo .it'),no=n('#objects .it'),nj=n('#objects .it[data-cat="joio"]'),nd=n('#objects .it[data-cat="spaces"]'),ns=n('#spaces .it'); /* SPACES-HOOK: ns */
    if(nf){put('#film .ct,.sl small',/\d+ films/,nf+' films')}
    if(np){put('#photo .ct,.sl small',/\d+ photographs/,np+' photographs')}
    if(no){put('#objects .ct,.sl[data-sk="objects"] small',/\d+ works/,no+' works');
      put('#objects p',/joio\.co ceramics \(\d+\) · (?:carving \+ industrial \/ spatial design|spaces) \(\d+\)/,'joio.co ceramics ('+nj+') · spaces ('+nd+')')}
    if(ns){put('#spaces .ct,.sl[data-sk="spaces"] small',/\d+ works?/,ns+(ns===1?' work':' works'))} /* SPACES-HOOK */
    document.documentElement.setAttribute('data-fd-counts',[nf,np,no,nj,nd].concat(ns?[ns]:[]).join(','));
  }
  recount();
  /* quiet scroll hint: home only, before the first scroll */
  var root=document.documentElement,p=document.createElement('i');
  p.className='fd-peek';p.setAttribute('aria-hidden','true');document.body.appendChild(p);
  var done=false;
  function home(){return !location.hash||location.hash==='#'}
  /* a thin line in the clear gap between the lowest thing on screen (the mark) and the dock; a small dot just above the dock when there is no room */
  function place(){var d=document.querySelector('nav.dock'),r=d&&d.getBoundingClientRect();
    var floor=r&&r.height&&r.top<innerHeight?r.top:innerHeight-8,top=0,cross=false;
    [].forEach.call(document.querySelectorAll('.gj-mark,.chs .ch'),function(e){var q=e.getBoundingClientRect();if(!q.width)return;if(q.bottom<=floor+1){if(q.bottom>top)top=q.bottom}else if(q.top<floor)cross=true});
    var gap=floor-top,line=!cross&&gap>=26,h=line?Math.min(16,gap-10):3;
    p.classList.toggle('dot',!line);p.style.height=h+'px';
    p.style.setProperty('--fd-peek-b',Math.round(line?innerHeight-floor+(gap-h)/2:innerHeight-floor+6)+'px')}
  function tint(){var red=root.getAttribute('data-gj-c')==='red'||parseFloat(getComputedStyle(root).getPropertyValue('--gj-safe'))>0;p.classList.toggle('red',!!red)}
  function gone(){if(done)return;done=true;p.classList.add('gone');p.classList.remove('on')}
  function atTop(){var D=document.querySelector('.main');return (scrollY||0)<8&&(!D||D.scrollTop<8)}
  place();tint();
  if(home()&&atTop())setTimeout(function(){if(!done){place();p.classList.add('on')}},900);else gone();
  addEventListener('scroll',gone,{capture:true,passive:true});
  addEventListener('wheel',gone,{passive:true});
  addEventListener('touchmove',gone,{passive:true});
  addEventListener('hashchange',gone);
  addEventListener('resize',place);
  new MutationObserver(tint).observe(root,{attributes:true,attributeFilter:['data-gj-c','style']});
});
})();
