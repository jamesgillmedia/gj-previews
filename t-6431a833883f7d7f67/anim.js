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
/* the sequence: points 0..5 light down the spine, then the left dot ends it */
var T0=0.5, STEP=0.28, RISE=0.18, LEFT_AT=2.45, FADE_AT=4.8, FADE_LEN=0.8;
function tp(i){return T0+STEP*i;}
function env(t){return t<FADE_AT?1:cl(1-(t-FADE_AT)/FADE_LEN);}
function pv(i,t){return eo((t-tp(i))/RISE)*env(t);}
function flash(i,t){var d=t-tp(i);return d<0||d>0.45?0:(1-d/0.45)*env(t);}
function lv(t){return eo((t-LEFT_AT)/0.3)*env(t);}
function lflash(t){var d=t-LEFT_AT;return d<0||d>0.6?0:(1-d/0.6)*env(t);}
var V = {
 main:{n:'main',label:'Red night',style:'glow',lit:function(){return RED;},left:RED,dim:'#3a1614',dimL:'#5a2226',stem:'#4A201C',rdot:'#6E3C38',line:'#C13B32'},
 amber:{n:'1',label:'Amber',style:'glow',lit:function(){return AMB;},left:AMB,dim:'#3d2c12',dimL:'#5a4116',stem:'#4A381C',rdot:'#6E5A38',line:'#B8842A'},
 disks:{n:'2',label:'Disks',style:'disk',lit:function(){return RED;},left:RED,dim:'#6a2a28',dimL:'#6a2a28',stem:'#4A201C',rdot:'#6E3C38',line:'#C13B32'},
 teal:{n:'3',label:'Teal',style:'glow',lit:function(){return TEAL;},left:TEAL,dim:'#123a36',dimL:'#16504a',stem:'#1A403B',rdot:'#38625E',line:'#1F9C8C'},
 tealred:{n:'4',label:'Teal to red',style:'glow',lit:function(i){return lerpHex(TEAL,RED,i/5);},left:RED,dim:'#2a2a28',dimL:'#5a2226',stem:'#2F3430',rdot:'#6E4A48',line:'#8A6A60'},
 redteal:{n:'5',label:'Red to teal',style:'glow',lit:function(i){return lerpHex(RED,TEAL,i/5);},left:TEAL,dim:'#2a2a28',dimL:'#16504a',stem:'#2F3430',rdot:'#4A6A66',line:'#8A6A60'},
 pulse:{n:'6',label:'Amber pulse',style:'pulse',lit:function(){return AMB;},left:AMB,dim:'#3d2c12',dimL:'#5a4116',stem:'#4A381C',rdot:'#6E5A38',line:'#B8842A'}
};
var ORDER=['amber','disks','teal','tealred','redteal','pulse'];
function el(n,a,p){var e=document.createElementNS(NS,n);for(var k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e;}
var uid=0;
function build(host,vid){
  var v=V[vid],id='f'+(uid++);
  var svg=el('svg',{viewBox:'-124 -790 500 830',role:'img','aria-label':'ii mark animation, '+v.label});
  svg.style.cssText='display:block;width:100%;height:100%;overflow:visible';
  var defs=el('defs',{},svg);
  var f=el('filter',{id:id,x:'-100%',y:'-100%',width:'300%',height:'300%'},defs);
  el('feGaussianBlur',{stdDeviation:'16'},f);
  var halo=el('g',{filter:'url(#'+id+')'},svg), g=el('g',{},svg), top=el('g',{},svg);
  var R={v:v,svg:svg,halo:[],pts:[],seg:[],ring:[],hl:null};
  M.stems.forEach(function(s){R.stem=(R.stem||[]);R.stem.push(el('rect',{x:s[0],y:s[1],width:s[2],height:s[3],fill:v.stem},g));});
  R.bar=el('line',{x1:M.bar[0],y1:M.bar[1],x2:M.bar[2],y2:M.bar[3],'stroke-width':10.08,'stroke-linecap':'round',stroke:v.line,opacity:.5},g);
  M.zig.forEach(function(z){R.seg.push(el('line',{x1:z[0],y1:z[1],x2:z[2],y2:z[3],'stroke-width':7.14,'stroke-linecap':'round',stroke:v.line,opacity:.5},g));});
  R.dR=el('circle',{cx:M.dotR[0],cy:M.dotR[1],r:M.dotR[2],fill:v.rdot},g);
  R.hl=el('circle',{cx:M.dotL[0],cy:M.dotL[1],r:M.dotL[2]*1.5,fill:v.left,opacity:0},halo);
  R.dL=el('circle',{cx:M.dotL[0],cy:M.dotL[1],r:M.dotL[2],fill:v.dimL},g);
  M.pts.forEach(function(p,i){
    R.halo.push(el('circle',{cx:p[0],cy:p[1],r:p[2]*2.6,fill:v.lit(i),opacity:0},halo));
    R.ring.push(el('circle',{cx:p[0],cy:p[1],r:p[2],fill:'none','stroke-width':4,stroke:v.lit(i),opacity:0},top));
    R.pts.push(el('circle',{cx:p[0],cy:p[1],r:p[2],fill:v.dim},top));
  });
  if(v.style==='disk'){R.pts.forEach(function(c){c.setAttribute('stroke',v.dim);c.setAttribute('stroke-width',5);c.setAttribute('fill','#060304');});
    R.dL.setAttribute('stroke',v.dimL);R.dL.setAttribute('stroke-width',8);R.dL.setAttribute('fill','#060304');}
  host.appendChild(svg);return R;
}
function render(R,t){
  var v=R.v,disk=v.style==='disk',pulse=v.style==='pulse',i;
  for(i=0;i<6;i++){
    var p=M.pts[i],a=pv(i,t),fl=flash(i,t),c=v.lit(i),pt=R.pts[i];
    var s=1+(disk?0.7*a:0.35*fl);
    if(pulse){s=1+0.25*fl+0.12*a*Math.sin((t-tp(i))*5.2);}
    pt.setAttribute('r',(p[2]*s).toFixed(2));
    if(disk){pt.setAttribute('fill',mix('#060304',c,a));pt.setAttribute('stroke',mix(v.dim,c,a));R.halo[i].setAttribute('opacity',0);}
    else{pt.setAttribute('fill',mix(v.dim,c,a));R.halo[i].setAttribute('opacity',(a*0.28+fl*0.5).toFixed(3));
         R.halo[i].setAttribute('r',(p[2]*(2.4+fl*1.4)).toFixed(1));}
    if(pulse){var d=t-tp(i),k=d>0&&d<0.9?d/0.9:-1;
      R.ring[i].setAttribute('opacity',k<0?0:((1-k)*0.8*env(t)).toFixed(3));
      R.ring[i].setAttribute('r',k<0?p[2]:(p[2]*(1.2+3.2*k)).toFixed(1));}
    if(i>0){R.seg[i-1].setAttribute('stroke',mix(v.line,c,a*0.75));R.seg[i-1].setAttribute('opacity',(0.5+0.45*a).toFixed(3));}
  }
  var l=lv(t),lf=lflash(t);
  if(disk){R.dL.setAttribute('fill',mix('#060304',v.left,l));R.dL.setAttribute('stroke',mix(v.dimL,v.left,l));}
  else R.dL.setAttribute('fill',mix(v.dimL,v.left,l));
  R.dL.setAttribute('r',(63*(1+0.12*lf)).toFixed(1));
  R.hl.setAttribute('opacity',disk?0:(l*0.3+lf*0.5).toFixed(3));
  R.bar.setAttribute('stroke',mix(v.line,v.left,l));R.bar.setAttribute('opacity',(0.5+0.5*l).toFixed(3));
  if(pulse){var dd=t-LEFT_AT,kk=dd>0&&dd<1.0?dd/1.0:-1;R.hl.setAttribute('opacity',(l*0.3+(kk<0?0:(1-kk)*0.5)).toFixed(3));}
}
var live=[],t0=performance.now(),frozen=null,raf=0;
function clock(){return frozen!==null?frozen:(((performance.now()-t0)/1000)%T);}
function tick(){var t=clock();for(var i=0;i<live.length;i++)render(live[i],t);raf=requestAnimationFrame(tick);}
window.IIAnim={V:V,ORDER:ORDER,T:T,
  mount:function(host,vid){var R=build(host,vid);live.push(R);render(R,clock());return R;},
  unmount:function(R){var k=live.indexOf(R);if(k>=0)live.splice(k,1);if(R.svg.parentNode)R.svg.parentNode.removeChild(R.svg);},
  frame:function(host,vid,t){var R=build(host,vid);render(R,t);return R;},
  start:function(){if(!raf)tick();},
  setT:function(t){frozen=t;if(raf){cancelAnimationFrame(raf);raf=0;}for(var i=0;i<live.length;i++)render(live[i],t);}};
})();
