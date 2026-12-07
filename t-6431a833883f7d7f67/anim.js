/* ii mark animation family. Geometry is read from the real ii mark (version 1, night).
   Timing is driven by our own clock (rAF), never by CSS animation or the OS Reduce Motion
   setting: it moves exactly the same with Reduce Motion on. */
(function(){
var M = {"dotL": [0.0, -666.0, 63.0], "dotR": [252.0, -666.0, 63.0], "pts": [[126.0, -666.0, 22.2], [92.4, -488.07, 18.5], [159.6, -381.48, 18.5], [92.4, -274.89, 18.5], [159.6, -168.3, 18.5], [92.4, -61.71, 18.5]], "bar": [0.0, -666.0, 252.0, -666.0], "zig": [[126.0, -666.0, 92.4, -488.07], [92.4, -488.07, 159.6, -381.48], [159.6, -381.48, 92.4, -274.89], [92.4, -274.89, 159.6, -168.3], [159.6, -168.3, 92.4, -61.71]], "stems": [[-42.0, -561.0, 84.0, 561.0], [210.0, -561.0, 84.0, 561.0]]};
var T = 6.0;
var NS = 'http://www.w3.org/2000/svg';
function hex(c){return [parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)];}
function mix(a,b,k){k=Math.max(0,Math.min(1,k));var A=hex(a),B=hex(b);
  return 'rgb('+Math.round(A[0]+(B[0]-A[0])*k)+','+Math.round(A[1]+(B[1]-A[1])*k)+','+Math.round(A[2]+(B[2]-A[2])*k)+')';}
function lerpHex(a,b,k){var A=hex(a),B=hex(b);var r=[0,1,2].map(function(i){return Math.round(A[i]+(B[i]-A[i])*k);});
  return '#'+r.map(function(v){return ('0'+v.toString(16)).slice(-2);}).join('');}
function cl(x){return x<0?0:x>1?1:x;}
function eo(x){x=cl(x);return 1-(1-x)*(1-x)*(1-x);}
var RED='#FF4457', AMB='#F2A73A', TEAL='#2DD4BF';
/* the sequence (Gill, 12:56): OUT, then back IN, one loop.
   Starts at the big main dot (left red dot), travels out through the constellation points down the spine
   to the bottom point, then comes back up the spine and ends on the main dot again.
   Every dot waits in a neutral dimmed state and takes its colour only when the light reaches it. */
var TB=0.3, STEP=0.28, RISE=0.18, FADE_AT=4.6, FADE_LEN=0.8;
/* beats: 0 = main dot, 1..6 = points 0..5 going out, 7..11 = points 4..0 coming back, 12 = main dot */
var NB=12;
function tb(k){return TB+STEP*k;}
function env(t){return t<FADE_AT?1:cl(1-(t-FADE_AT)/FADE_LEN);}
function rise(t,k){return eo((t-tb(k))/RISE);}
function pul(t,k,len){var d=t-tb(k);return d<0||d>len?0:1-d/len;}
/* destination colour of a variant at path progress u (0 at the start, 1 at the end) */
function dest(v,u){var A=v.c0,B=v.c1;return lerpHex(A,B,u);}
var NEU='#26201F';
var V = {
 main:{n:'main',label:'Red night',style:'glow',c0:RED,c1:RED},
 amber:{n:'1',label:'Amber',style:'glow',c0:AMB,c1:AMB},
 disks:{n:'2',label:'Disks',style:'disk',c0:RED,c1:RED},
 teal:{n:'3',label:'Teal',style:'glow',c0:TEAL,c1:TEAL},
 tealred:{n:'4',label:'Teal to red',style:'glow',c0:TEAL,c1:RED},
 redteal:{n:'5',label:'Red to teal',style:'glow',c0:RED,c1:TEAL},
 pulse:{n:'6',label:'Amber pulse',style:'pulse',c0:AMB,c1:AMB}
};
var ORDER=['amber','disks','teal','tealred','redteal','pulse'];
/* modes: palettes taken from the names sheet (paper, night), the ii apps (red mode) and ii-bits (1-bit red) */
var MODES={
 standard:{label:'Standard',ground:'#8E8E8C',ink:'#141312',stem:'#141312',line:'#141312',rdot:'#141312',neu:'#6E6C6A',map:'ink',bit:false,text:'#1A1918'},
 red:{label:'Red mode',ground:'#060304',ink:'#FF4457',stem:'#4A201C',line:'#C13B32',rdot:'#6E3C38',neu:'#2A1214',map:'red',text:'#FF4457'},
 bit:{label:'1-bit',ground:'#8E8E8C',ink:'#141312',stem:'#141312',line:'#141312',rdot:'#141312',neu:'#6E6C6A',map:'ink',bit:'paper',text:'#1A1918'},
 bitred:{label:'1-bit red mode',ground:'#060304',ink:'#FF4457',stem:'#FF4457',line:'#FF4457',rdot:'#FF4457',neu:'#5A1A20',map:'red',bit:'red',text:'#FF4457'},
 night:{label:'Night mode',ground:'#060304',ink:'#C13B32',stem:'#4A201C',line:'#C13B32',rdot:'#6E3C38',neu:'#2A1614',map:'red',bit:false,text:'#D9626C'},
 nightred:{label:'Night red mode',ground:'#060304',ink:'#FF4457',stem:'#4A201C',line:'#C13B32',rdot:'#6E3C38',neu:'#2A1214',map:'red',text:'#FF4457'}
};
var MODE_ORDER=['standard','red','bit','bitred','night','nightred'];
function mapped(m,c){ if(!m.map) return c; var C=hex(c);
  /* how far this colour is from red: green relative to red. Pure red #FF4457 -> 0, pure teal #2DD4BF -> 1 */
  var off=cl((C[1]/(C[0]+1)-0.27)/1.0);
  /* amber is allowed in the red modes (Gill's house rule) */
  var amber=cl((C[1]/(C[0]+1)-0.45)/0.2)*cl((1.35-C[1]/(C[0]+1))/0.2);
  if(m.map==='red') return lerpHex(c,'#C13B32',off*(1-amber));
  if(m.map==='ink') return lerpHex(c,'#141312',cl(off*2.4));
  return c; }
function el(n,a,p){var e=document.createElementNS(NS,n);for(var k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e;}
var uid=0;
function build(host,vid,mid){
  var v=V[vid],m=MODES[mid||'night'],id='f'+(uid++);
  var svg=el('svg',{viewBox:'-124 -790 500 830',role:'img','aria-label':'ii mark animation, '+v.label+', '+m.label});
  svg.style.cssText='display:block;width:100%;height:100%;overflow:visible';
  var defs=el('defs',{},svg);
  var f=el('filter',{id:id,x:'-100%',y:'-100%',width:'300%',height:'300%'},defs);
  el('feGaussianBlur',{stdDeviation:'16'},f);
  var halo=el('g',{filter:'url(#'+id+')'},svg), g=el('g',{},svg), top=el('g',{},svg);
  var R={v:v,m:m,svg:svg,halo:[],pts:[],seg:[],ring:[],hl:null};
  M.stems.forEach(function(s){R.stem=(R.stem||[]);R.stem.push(el('rect',{x:s[0],y:s[1],width:s[2],height:s[3],fill:m.stem},g));});
  R.bar=el('line',{x1:M.bar[0],y1:M.bar[1],x2:M.bar[2],y2:M.bar[3],'stroke-width':10.08,'stroke-linecap':'round',stroke:m.line,opacity:.55},g);
  M.zig.forEach(function(z){R.seg.push(el('line',{x1:z[0],y1:z[1],x2:z[2],y2:z[3],'stroke-width':7.14,'stroke-linecap':'round',stroke:m.line,opacity:.55},g));});
  R.dR=el('circle',{cx:M.dotR[0],cy:M.dotR[1],r:M.dotR[2],fill:m.rdot},g);
  R.hl=el('circle',{cx:M.dotL[0],cy:M.dotL[1],r:M.dotL[2]*1.5,fill:mapped(m,v.c0),opacity:0},halo);
  R.dL=el('circle',{cx:M.dotL[0],cy:M.dotL[1],r:M.dotL[2],fill:m.neu},g);
  M.pts.forEach(function(p,i){
    R.halo.push(el('circle',{cx:p[0],cy:p[1],r:p[2]*2.6,fill:m.ink,opacity:0},halo));
    R.ring.push(el('circle',{cx:p[0],cy:p[1],r:p[2],fill:'none','stroke-width':4,stroke:m.ink,opacity:0},top));
    R.pts.push(el('circle',{cx:p[0],cy:p[1],r:p[2],fill:m.neu},top));
  });
  if(v.style==='disk'){R.pts.forEach(function(c){c.setAttribute('stroke',m.neu);c.setAttribute('stroke-width',5);c.setAttribute('fill',m.ground);});
    R.dL.setAttribute('stroke',m.neu);R.dL.setAttribute('stroke-width',8);R.dL.setAttribute('fill',m.ground);}
  if(m.bit){
    var cv=document.createElement('canvas');cv.style.cssText='display:block;width:100%;height:100%';
    host.appendChild(cv);R.cv=cv;R.cx=cv.getContext('2d',{willReadFrequently:true});R.img=new Image();R.busy=false;R.pending=null;
    R.svg.setAttribute('xmlns',NS);
  } else host.appendChild(svg);
  return R;
}
var BAYER=[0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
function dither(R){
  var svg=R.svg,cv=R.cv,w=cv.clientWidth||300,h=cv.clientHeight||500,dpr=2;
  if(cv.width!==Math.round(w*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
  var xml=new XMLSerializer().serializeToString(svg);
  var url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
  if(R.busy){R.pending=url;return;}
  R.busy=true;
  R.img.onload=function(){
    var c=R.cx,W=cv.width,H=cv.height;c.clearRect(0,0,W,H);
    c.fillStyle=R.m.ground;c.fillRect(0,0,W,H);
    c.drawImage(R.img,0,0,W,H);
    var im=c.getImageData(0,0,W,H),d=im.data,red=R.m.bit==='red';
    var on=red?[255,68,87]:[20,19,18],off=red?[6,3,4]:[142,142,140];
    var cell=Math.max(1,Math.round(dpr*1.5));
    for(var y=0;y<H;y++){for(var x=0;x<W;x++){var i=(y*W+x)*4;
      var L=(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2])/255;
      /* contrast against ground */
      var gl=red?0.02:0.30; var val=red?cl((L-gl)/0.45):cl((gl+0.25-L)/0.45);
      var bx=((x/cell)|0)&7,by=((y/cell)|0)&7;var th=(BAYER[by*8+bx]+.5)/64;
      var o=val>th?on:off;d[i]=o[0];d[i+1]=o[1];d[i+2]=o[2];d[i+3]=255;}}
    c.putImageData(im,0,0);
    R.busy=false;if(R.pending){var p=R.pending;R.pending=null;R.img.src=p;}
  };
  R.img.src=url;
}
function render(R,t){
  var v=R.v,m=R.m,disk=v.style==='disk',pulse=v.style==='pulse',i,E=env(t);
  for(i=0;i<6;i++){
    var p=M.pts[i],pt=R.pts[i];
    var ko=1+i, kr=(i<5)?(11-i):-1;          /* out beat, return beat */
    var ao=rise(t,ko)*E, ar=kr>0?rise(t,kr)*E:0;
    var a=Math.max(ao,ar);
    var u=(kr>0&&t>=tb(kr))?kr/NB:ko/NB;       /* colour follows the light: out, then back */
    var c=mapped(m,dest(v,u));
    var fl=Math.max(pul(t,ko,0.45),kr>0?pul(t,kr,0.45):0)*E;
    var s=1+(disk?0.7*a:0.35*fl);
    if(pulse){var last=Math.max(tb(ko),kr>0&&t>=tb(kr)?tb(kr):-1);s=1+0.25*fl+0.12*a*Math.sin((t-last)*5.2);}
    pt.setAttribute('r',(p[2]*s).toFixed(2));
    if(disk){pt.setAttribute('fill',mix(m.ground,c,a));pt.setAttribute('stroke',mix(m.neu,c,a));R.halo[i].setAttribute('opacity',0);}
    else{pt.setAttribute('fill',mix(m.neu,c,a));R.halo[i].setAttribute('fill',c);R.halo[i].setAttribute('opacity',(a*0.28+fl*0.5).toFixed(3));
         R.halo[i].setAttribute('r',(p[2]*(2.4+fl*1.4)).toFixed(1));}
    if(pulse){var k1=pul(t,ko,0.9),k2=kr>0?pul(t,kr,0.9):0,k=Math.max(k1,k2);
      var dd1=t-tb(ko),dd2=kr>0?t-tb(kr):-1,prog=dd2>=0&&dd2<0.9?dd2/0.9:(dd1>=0&&dd1<0.9?dd1/0.9:-1);
      R.ring[i].setAttribute('stroke',c);
      R.ring[i].setAttribute('opacity',prog<0?0:((1-prog)*0.8*E).toFixed(3));
      R.ring[i].setAttribute('r',prog<0?p[2]:(p[2]*(1.2+3.2*prog)).toFixed(1));}
    if(i>0){R.seg[i-1].setAttribute('stroke',mix(m.line,c,a*0.75));R.seg[i-1].setAttribute('opacity',(0.5+0.45*a).toFixed(3));}
  }
  /* main dot: beat 0 out, beat 12 back */
  var lo=rise(t,0)*E, lr=rise(t,12)*E, l=Math.max(lo,lr);
  var ul=t>=tb(12)?1:0; var cl_=mapped(m,dest(v,ul));
  var lf=Math.max(pul(t,0,0.6),pul(t,12,0.6))*E;
  if(disk){R.dL.setAttribute('fill',mix(m.ground,cl_,l));R.dL.setAttribute('stroke',mix(m.neu,cl_,l));}
  else R.dL.setAttribute('fill',mix(m.neu,cl_,l));
  R.dL.setAttribute('r',(63*(1+0.12*lf)).toFixed(1));
  R.hl.setAttribute('fill',cl_);
  R.hl.setAttribute('opacity',disk?0:(l*0.3+lf*0.5).toFixed(3));
  R.bar.setAttribute('stroke',mix(m.line,cl_,l));R.bar.setAttribute('opacity',(0.55+0.45*l).toFixed(3));
  if(R.cv)dither(R);
}
var live=[],t0=performance.now(),frozen=null,raf=0;
function clock(){return frozen!==null?frozen:(((performance.now()-t0)/1000)%T);}
function tick(){var t=clock();for(var i=0;i<live.length;i++)render(live[i],t);raf=requestAnimationFrame(tick);}
window.IIAnim={V:V,ORDER:ORDER,T:T,MODES:MODES,MODE_ORDER:MODE_ORDER,tb:tb,
  mount:function(host,vid,mid){var R=build(host,vid,mid);live.push(R);render(R,clock());return R;},
  unmount:function(R){var k=live.indexOf(R);if(k>=0)live.splice(k,1);if(R.svg.parentNode)R.svg.parentNode.removeChild(R.svg);},
  frame:function(host,vid,t,mid){var R=build(host,vid,mid);render(R,t);return R;},
  start:function(){if(!raf)tick();},
  setT:function(t){frozen=t;if(raf){cancelAnimationFrame(raf);raf=0;}for(var i=0;i<live.length;i++)render(live[i],t);}};
})();
