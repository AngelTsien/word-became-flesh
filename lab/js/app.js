/* 道成肉身 —— 沉浸式长滚动 + 遥控器演讲模式 */
(function(){
'use strict';
const SC=window.SCENES,N=SC.length;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse=matchMedia('(pointer:coarse)').matches||matchMedia('(hover:none)').matches;
const SCRUB=reduce?true:.7, OUT=.8, FIN_TAIL=.25;
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>Array.from((r||document).querySelectorAll(s));
const main=$('#main'),probe=$('#probe');
const VH=()=>probe.offsetHeight||innerHeight;
const cl=t=>Math.max(0,Math.min(1,t)),lerp=(a,b,t)=>a+(b-a)*t,sm=t=>t*t*(3-2*t);
let seed=11;const rnd=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646};
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

/* ---------- 文字：保持原文一字不差，只包 span（经节号 + 分句） ---------- */
function clauses(s){const m=s.match(/[^，。；！？：、]+[，。；！？：、”’]*|[，。；！？：、”’]+/g)||[s];return m.join('')===s?m:[s]}
function tokHTML(s){
  const parts=s.split(/(\d+ ?)/);let html='',pend='';
  parts.forEach(p=>{if(!p)return;
    if(/^\d+ ?$/.test(p)){pend+=`<span class="vn">${p}</span>`;return}
    clauses(p).forEach(c=>{const ch=Array.from(c);html+=pend?`<span class="u"><span class="nb">${pend}${esc(ch[0])}</span>${esc(ch.slice(1).join(''))}</span>`:`<span class="u">${esc(c)}</span>`;pend=''});
  });
  if(pend)html+=`<span class="u">${pend}</span>`;
  return html;
}
function lineHTML(s,step){
  const m=s.match(/^(【[^】]+】)([\s\S]*)$/);
  const body=m?m[2]:s;
  return `<p class="vl" data-t data-step="${step}">${m?`<span class="ref u">${esc(m[1])}</span>`:''}${tokHTML(body)}</p>`;
}
const charsHTML=s=>Array.from(s).map(c=>`<span class="c">${esc(c)}</span>`).join('');

/* ---------- 画布素材（一次性画进小 canvas，由 GPU 放大） ---------- */
const rgb=h=>{h=h.replace('#','');return[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]};
const CVS={glow:[128,128],rays:[512,512],beam:[64,512],fog:[256,160],veil:[160,110],planet:[512,256],bloom:[256,256]};
const cv=(t,c,style,cls)=>{const [w,h]=CVS[t];return `<canvas class="cv${cls?' '+cls:''}" data-cv="${t}" data-c="${c}" width="${coarse&&t==='rays'?384:w}" height="${coarse&&t==='rays'?384:h}" style="${style||''}"></canvas>`};
/* 方形元素：以 (x%,y%) 为中心，边长 w（vmin 等单位） */
const sq=(x,y,w)=>`left:${x}%;top:${y}%;width:${w};height:${w};margin-left:calc(${w} / -2);margin-top:calc(${w} / -2)`;
const fill='left:0;top:0;width:100%;height:100%';
function paint(el){
  const t=el.dataset.cv,x=el.getContext('2d'),w=el.width,h=el.height,c=rgb(el.dataset.c),rg=c.join(',');
  x.clearRect(0,0,w,h);
  if(t==='glow'||t==='bloom'){
    const g=x.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    if(t==='glow'){g.addColorStop(0,'rgba(255,252,240,1)');g.addColorStop(.08,`rgba(${rg},.95)`);g.addColorStop(.3,`rgba(${rg},.38)`);g.addColorStop(.6,`rgba(${rg},.1)`);g.addColorStop(1,`rgba(${rg},0)`)}
    else{g.addColorStop(0,`rgba(${rg},1)`);g.addColorStop(.35,`rgba(${rg},.55)`);g.addColorStop(.7,`rgba(${rg},.15)`);g.addColorStop(1,`rgba(${rg},0)`)}
    x.fillStyle=g;x.fillRect(0,0,w,h);
  }else if(t==='rays'){
    x.translate(w/2,h/2);x.globalCompositeOperation='lighter';
    const n=36;for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2+rnd()*.08,len=w*(.32+rnd()*.18),wd=.012+rnd()*.03;
      const g=x.createRadialGradient(0,0,0,0,0,len);g.addColorStop(0,`rgba(${rg},.38)`);g.addColorStop(.25,`rgba(${rg},.15)`);g.addColorStop(1,`rgba(${rg},0)`);
      x.fillStyle=g;x.beginPath();x.moveTo(0,0);x.arc(0,0,len,a-wd,a+wd);x.closePath();x.fill();
    }
    x.setTransform(1,0,0,1,0,0);
  }else if(t==='beam'){
    const g=x.createLinearGradient(0,0,w,0);g.addColorStop(0,`rgba(${rg},0)`);g.addColorStop(.35,`rgba(${rg},.35)`);g.addColorStop(.5,'rgba(255,253,244,1)');g.addColorStop(.65,`rgba(${rg},.35)`);g.addColorStop(1,`rgba(${rg},0)`);
    x.fillStyle=g;x.fillRect(0,0,w,h);
    x.globalCompositeOperation='destination-in';const v=x.createLinearGradient(0,0,0,h);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(.12,'rgba(0,0,0,1)');v.addColorStop(.85,'rgba(0,0,0,1)');v.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=v;x.fillRect(0,0,w,h);x.globalCompositeOperation='source-over';
  }else if(t==='fog'){
    [[.5,.5,.48,.46,.95],[.3,.35,.3,.3,.7],[.7,.65,.32,.32,.7],[.45,.8,.3,.22,.6]].forEach(b=>{x.save();x.translate(b[0]*w,b[1]*h);x.scale(b[2]*w,b[3]*h);const g=x.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,`rgba(${rg},${b[4]})`);g.addColorStop(.6,`rgba(${rg},${b[4]*.6})`);g.addColorStop(1,`rgba(${rg},0)`);x.fillStyle=g;x.fillRect(-1,-1,2,2);x.restore()});
  }else if(t==='veil'){
    x.save();x.translate(w/2,h/2);x.scale(w/2,h/2);const g=x.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,`rgba(${rg},.9)`);g.addColorStop(.38,`rgba(${rg},.72)`);g.addColorStop(.68,`rgba(${rg},.28)`);g.addColorStop(1,`rgba(${rg},0)`);x.fillStyle=g;x.fillRect(-1.05,-1.05,2.1,2.1);x.restore();
  }else if(t==='planet'){
    const R=w*.9,cx=w/2,cy=R+h*.18;
    const at=x.createRadialGradient(cx,cy,R*.96,cx,cy,R*1.12);at.addColorStop(0,`rgba(${rg},.9)`);at.addColorStop(.25,`rgba(${rg},.35)`);at.addColorStop(1,`rgba(${rg},0)`);
    x.fillStyle=at;x.fillRect(0,0,w,h);
    const g=x.createLinearGradient(0,cy-R,0,h);g.addColorStop(0,'#1d3a6e');g.addColorStop(.12,'#0b1834');g.addColorStop(1,'#03060f');
    x.fillStyle=g;x.beginPath();x.arc(cx,cy,R,0,Math.PI*2);x.fill();
    x.strokeStyle='rgba(255,236,190,.85)';x.lineWidth=1.5;x.beginPath();x.arc(cx,cy,R,Math.PI*1.2,Math.PI*1.8);x.stroke();
  }
}

/* ---------- 线描（只用 transform/opacity 动画） ---------- */
const SVG={
 figure:`<svg viewBox="0 0 120 220" class="fig"><path d="M60 16a13 13 0 1 1 0 26a13 13 0 1 1 0-26z"/><path d="M44 52q16-8 32 0l4 16 34-40 5 5-37 48 2 40 8 98H74l-14-86-14 86H28l8-98 0-64z"/></svg>`,
 tent:`<svg viewBox="0 0 600 300" class="tent"><path class="tf" d="M40 290L300 40L560 290Z"/><path d="M40 290L300 40L560 290M300 40V12M300 40L230 290M300 40L370 290M10 290H590"/><path class="door" d="M262 290L300 150L338 290Z"/></svg>`,
 tablets:`<svg viewBox="0 0 260 220" class="tab"><path d="M20 210V60a50 50 0 0 1 100 0v150zM140 210V60a50 50 0 0 1 100 0v150z"/><path class="ln" d="M40 80h60M40 100h60M40 120h60M40 140h60M40 160h60M40 180h60M160 80h60M160 100h60M160 120h60M160 140h60M160 160h60M160 180h60"/></svg>`,
 wave:i=>`<svg viewBox="0 0 1200 200" preserveAspectRatio="none" class="wave"><path d="M0 ${70+i*6}C150 ${20+i*10} 300 ${120-i*6} 450 ${70+i*4}S750 ${20+i*8} 900 ${70}S1100 ${110} 1200 ${60+i*5}V200H0Z"/></svg>`,
 serpent:`<svg viewBox="0 0 600 120" class="serp"><path class="sb" d="M14 84C80 24 140 112 210 72S330 22 400 72S512 104 548 64"/><path class="sl" d="M14 84C80 24 140 112 210 72S330 22 400 72S512 104 548 64"/><ellipse class="sh" cx="562" cy="58" rx="22" ry="14" transform="rotate(-24 562 58)"/></svg>`,
 radiant:`<svg viewBox="0 0 200 300" class="rad"><path d="M100 30a20 20 0 1 1 0 40a20 20 0 1 1 0-40z"/><path d="M72 84q28-12 56 0l34 70-10 6-28-46 4 70 14 112H58l14-112 4-70-28 46-10-6z"/></svg>`
};

/* ---------- 每个场景的视觉 ---------- */
const lampPos=[];for(let n=0;lampPos.length<26&&n<2000;n++){const x=3+rnd()*94,y=4+rnd()*92;if(x>6&&x<94&&y>17&&y<85)continue;lampPos.push([x,y,.5+rnd()*.9])}
/* 每个场景：一幅水彩画（img/）+ 光层 + 雾层；镜头推进由 build() 统一处理 */
const ART={dawn:{i:'dawn',d:.32},passage:{i:'dawn_b',d:.6},head1:{i:'gather',d:.42},gather:{i:'gather',d:.5},create:{i:'create',d:.48,cam:0},beam:{i:'beam',d:.42},outline1:{i:'gather_b',d:.62},
 head2:{i:'witness',d:.42,pos:'82% 50%'},witness:{i:'witness',d:.5},reject:{i:'reject',d:.45},lamps:{i:'lamps',d:.52},outline2:{i:'lamps_b',d:.62},
 head3:{i:'tent',d:.36,cam:0},tent:{i:'tent',d:.5,alt:'serpent'},grace:{i:'grace',d:.64,cam:0},reveal:{i:'reveal',d:.46,alt:'glory'},outline3:{i:'reveal_b',d:.62},final:{i:'glory',light:1},dao:{i:'dao',d:.52,src:'img/dao.webp?v=1'},logos:{i:'logos',d:.48,src:'img/logos.webp?v=2',pos:'50% 18%'}};
const fl=(k,x,y,w,c)=>`<div class="vx" data-k="${k}" style="${sq(x,y,w)};opacity:0">${cv('glow',c||'#fff3d6',fill)}</div>`;
const burst=(tl,q,k,t,a,s)=>{tl.fromTo(q(k),{opacity:0,scale:.15},{opacity:1,scale:s||1.5,duration:.12,ease:'power2.out'},t).to(q(k),{opacity:a==null?.35:a,scale:(s||1.5)*.72,duration:.3,ease:'power2.inOut'},t+.12)};
const VIS={
 dawn:{html:()=>`<div class="vx" data-k="core" style="${sq(50,21,'120vmin')}">${cv('rays','#ffe3a6',fill)}</div><div class="vx" style="${sq(50,21,'60vmin')}">${cv('glow','#ffd98f',fill+';opacity:.5','breathe')}</div>`},
 passage:{html:()=>`<div class="vx" data-k="g" style="${sq(50,48,'110vmin')}">${cv('glow','#cfdcff',fill)}</div>`,
   anim:(tl,q,T)=>{T.P.forEach((p,k)=>tl.fromTo(q('g'),{opacity:.12+k*.08,scale:.8+k*.06},{opacity:.2+k*.08,scale:.86+k*.06,duration:.9},T.win(k)))}},
 head1:{html:()=>`<div class="vx" data-k="r" style="${sq(54,38,'130vmin')}">${cv('rays','#fff0c8',fill)}</div>${fl('fl',54,38,'90vmin')}`,
   anim:(tl,q)=>{burst(tl,q,'fl',.28,.45,1.6);tl.fromTo(q('r'),{scale:.3,opacity:0},{scale:1,opacity:.75,duration:.55,ease:'power3.out'},.3)}},
 gather:{html:()=>`<div class="vx" data-k="g" style="${sq(54,36,'100vmin')}">${cv('bloom','#ffe8b8',fill)}</div>`,
   anim:(tl,q,T,st)=>{tl.fromTo(q('g'),{scale:.1,opacity:0},{scale:1,opacity:.5,duration:.8,ease:'power2.out'},.1).fromTo(st,{g:0},{g:1,duration:.8},.05)}},
 create:{html:()=>`${fl('sun',73,76,'60vmin','#ffe2a0')}<div class="vx" data-k="r" style="${sq(73,76,'120vmin')}">${cv('rays','#ffe2a6',fill)}</div>`,
   anim:(tl,q,T,st,root,art)=>{tl.fromTo(art,{scale:1.42,yPercent:16},{scale:1.1,yPercent:-2,duration:.88,ease:'power2.inOut'},0);
     tl.fromTo(q('sun'),{opacity:0,scale:.3},{opacity:1,scale:1,duration:.4,ease:'power2.out'},.45).fromTo(q('r'),{opacity:0,scale:.4},{opacity:.6,scale:1,duration:.4},.5)}},
 beam:{html:()=>`<div class="vx dk" data-k="dk"></div><div class="vx" data-k="dl" style="left:-30%;top:-10%;width:80%;height:120%">${cv('fog','#000003',fill)}</div><div class="vx" data-k="dr" style="right:-30%;top:-10%;width:80%;height:120%">${cv('fog','#000003',fill)}</div><div class="vx" data-k="r" style="${sq(66,16,'150vmin')}">${cv('rays','#fff0c8',fill)}</div>${fl('fl',66,18,'120vmin','#fff6e0')}<div class="vx" data-k="b" style="left:57%;top:-6%;width:24vmin;margin-left:-12vmin;height:105%;transform-origin:50% 0;rotate:14deg">${cv('beam','#ffe3a6',fill,'flick')}</div>`,
   anim:(tl,q)=>{tl.fromTo(q('dk'),{opacity:.94},{opacity:.94,duration:.01},0).fromTo([q('dl'),q('dr')],{xPercent:0,opacity:1},{xPercent:0,opacity:1,duration:.01},0);
     /* 光照进黑暗：爆发 */
     burst(tl,q,'fl',.42,.3,1.8);
     tl.to(q('dk'),{opacity:0,duration:.22,ease:'power2.out'},.44).to(q('dl'),{xPercent:-75,duration:.4,ease:'power3.out'},.44).to(q('dr'),{xPercent:75,duration:.4,ease:'power3.out'},.44)
       .fromTo(q('r'),{opacity:0,scale:.2},{opacity:.8,scale:1.1,duration:.45,ease:'power3.out'},.44).fromTo(q('b'),{scaleY:0,opacity:0},{scaleY:1,opacity:.7,duration:.3,ease:'power2.out'},.42)}},
 head2:{html:()=>`<div class="vx" data-k="b" style="left:50%;top:-5%;width:16vmin;margin-left:-8vmin;height:110%">${cv('beam','#ffe1a0',fill)}</div>${fl('fl',50,46,'100vmin','#ffe8b8')}`,
   anim:(tl,q)=>{tl.fromTo(q('b'),{scaleY:0,opacity:0,transformOrigin:'50% 0%'},{scaleY:1,opacity:.6,duration:.5},.08);burst(tl,q,'fl',.3,.5,1.4)}},
 witness:{html:()=>`${fl('o',85,50,'70vmin','#ffdc96')}`,
   anim:(tl,q)=>{tl.fromTo(q('o'),{scale:.2,opacity:0},{scale:1,opacity:.9,duration:.6,ease:'power2.out'},.12)}},
 reject:{html:()=>`<div class="vx dk" data-k="dk" style="opacity:0"></div><div class="vx" data-k="w" style="left:-20%;top:-35%;width:140%;height:95%">${cv('fog','#2a0504',fill)}</div><div class="vx" data-k="w2" style="left:-10%;top:-30%;width:120%;height:85%">${cv('fog','#000000',fill)}</div><div class="vx" data-k="w3" style="left:-20%;bottom:-30%;width:140%;height:70%">${cv('fog','#000000',fill)}</div>${fl('lt',50,70,'30vmin','#ffe4b0')}`,
   anim:(tl,q,T,st)=>{tl.fromTo(q('lt'),{opacity:0,scale:.3},{opacity:.85,scale:1,duration:.4},.25).to(q('lt'),{opacity:.25,scale:.6,duration:.3},.66);
     const w=T.win(1);
     /* 约壹5：全世界卧在那恶者手下——沉重的黑暗压下来 */
     tl.fromTo([q('w'),q('w2')],{y:()=>-VH()*.6,opacity:0},{y:0,opacity:1,duration:.7,stagger:.08,ease:'power2.in'},w+.08).fromTo(q('w3'),{y:()=>VH()*.4,opacity:0},{y:0,opacity:.95,duration:.6},w+.15)
       .to(q('dk'),{opacity:.6,duration:.6},w+.1).to(q('lt'),{opacity:0,duration:.3},w+.1).fromTo(st,{alt:0},{alt:1,duration:.7},w+.1)}},
 lamps:{html:()=>lampPos.map(([x,y,s])=>`<div class="vx lamp" style="${sq(x,y,(s*8).toFixed(1)+'vmin')}">${cv('glow','#ffcf7a',fill,'flick')}</div>`).join('')+fl('g',58,30,'70vmin','#ffe6b0'),
   anim:(tl,q,T,st,root)=>{tl.fromTo(q('g'),{opacity:0,scale:.3},{opacity:.8,scale:1,duration:.5},.15).fromTo($$('.lamp',root),{opacity:0,scale:.2,y:()=>VH()*.05},{opacity:1,scale:1,y:0,duration:.2,stagger:{each:.018,from:'random'}},.2)}},
 head3:{html:()=>`${fl('g',50,40,'90vmin','#fff0c8')}<div class="vx" data-k="r" style="${sq(50,40,'130vmin')}">${cv('rays','#ffe9b8',fill)}</div>`,
   anim:(tl,q,T,st,root,art)=>{tl.fromTo(art,{scale:1.5,yPercent:22},{scale:1.12,yPercent:2,duration:.85,ease:'power2.inOut'},0)
     .fromTo(q('g'),{y:()=>-VH()*.6,scale:.4,opacity:0},{y:0,scale:1,opacity:.9,duration:.42,ease:'power2.in'},.05);burst(tl,q,'g',.47,.55,1.35);
     tl.fromTo(q('r'),{opacity:0,scale:.4},{opacity:.7,scale:1,duration:.35,ease:'power3.out'},.47)}},
 tent:{html:()=>`${fl('tg',50,78,'60vmin','#ffd27a')}<div class="vx" data-k="b" style="left:50%;top:-6%;width:26vmin;margin-left:-13vmin;height:84%">${cv('beam','#ffe2a6',fill,'flick')}</div>${fl('sd',37,80,'60vmin','#fff3d0')}`,
   anim:(tl,q,T,st,root,art,art2)=>{tl.fromTo(q('tg'),{opacity:0,scale:.3},{opacity:.9,scale:1,duration:.4},.35).fromTo(q('b'),{scaleY:0,opacity:0,transformOrigin:'50% 0%'},{scaleY:1,opacity:.6,duration:.45,ease:'power2.out'},.1);
     /* 创3:15：女人的后裔与蛇 */
     const w=T.win(1);
     tl.to([q('tg'),q('b')],{opacity:0,duration:.3},w+.05).fromTo(art2,{opacity:0,scale:1.3},{opacity:1,scale:1.12,duration:.45,ease:'power2.out'},w+.05);
     burst(tl,q,'sd',w+.5,.55,1.4)}},
 grace:{html:()=>`${fl('g',78,30,'80vmin','#fff0c8')}<div class="vx" data-k="r" style="${sq(78,30,'120vmin')}">${cv('rays','#fff0c8',fill)}</div>`,
   anim:(tl,q,T,st,root,art)=>{tl.fromTo(art,{scale:1.3,xPercent:5},{scale:1.1,xPercent:-1,duration:.85,ease:'power2.inOut'},0)
     .fromTo(q('g'),{opacity:0,scale:.4},{opacity:.8,scale:1,duration:.5},.3).fromTo(q('r'),{opacity:0,scale:.5},{opacity:.5,scale:1,duration:.5},.35)}},
 reveal:{html:()=>`<div class="vx" data-k="r" style="${sq(50,52,'130vmin')}">${cv('rays','#ffe6b0',fill)}</div>${fl('g',50,56,'90vmin','#ffe0a0')}
   ${fl('oj',12,50,'50vmin','#ffd98a')}${fl('op',88,50,'40vmin','#bcd0ff')}
   <div class="vx" data-k="bl" style="left:50%;top:40%;width:120vmax;height:120vmax;margin-left:-60vmax;margin-top:-60vmax;opacity:0">${cv('bloom','#fff2d0',fill)}</div>`,
   anim:(tl,q,T,st,root,art,art2)=>{const W=T.win;
     tl.fromTo(q('r'),{opacity:0,scale:.6},{opacity:.4,scale:.9,duration:.6},.1).fromTo(q('g'),{opacity:0,scale:.4},{opacity:.5,scale:.9,duration:.6},.1)
       .set([q('oj'),q('op')],{opacity:0,scale:.5},0).set(q('bl'),{opacity:0,scale:.3},0).set(art2,{opacity:0},0);
     tl.to(q('r'),{opacity:.55,scale:1.05,duration:.6},W(1)+.2).to(q('g'),{opacity:.65,scale:1,duration:.6},W(1)+.2);
     tl.to(q('r'),{opacity:.7,scale:1.15,duration:.6},W(2)+.2).to(q('g'),{opacity:.8,scale:1.1,duration:.6},W(2)+.2);
     tl.to(q('r'),{opacity:0,duration:.35},W(3)+.05).to(q('g'),{opacity:.3,scale:.7,duration:.4},W(3)+.05).to(q('oj'),{opacity:1,scale:1,duration:.5},W(3)+.3).to(q('op'),{opacity:.35,scale:.8,duration:.5},W(3)+.3);
     tl.to(q('oj'),{scale:1.12,duration:.5},W(4)+.3);
     tl.to(q('op'),{opacity:1,scale:1.05,duration:.35},W(5)+.2).to(q('oj'),{scale:1.2,duration:.35},W(5)+.55);
     /* 提前3:16：凯旋的金白荣耀 */
     tl.to([q('oj'),q('op'),q('g')],{opacity:0,duration:.35},W(6)+.05).fromTo(art2,{opacity:0,scale:1.28},{opacity:1,scale:1.14,duration:.6,ease:'power2.out'},W(6)+.1).to(q('sh'),{opacity:0,duration:.6},W(6)+.1).fromTo(q('sh2'),{opacity:0},{opacity:1,duration:.6},W(6)+.1);burst(tl,q,'bl',W(6)+.5,.35,1);
     tl.to(q('r'),{opacity:.35,scale:1.2,duration:.6},W(6)+.3).to(st,{alt:.55,duration:.7},W(6)+.1);
     tl.to(q('bl'),{opacity:.45,scale:.85,duration:.6},W(7)+.2).to(st,{alt:.8,duration:.7},W(7)+.1).to(q('r'),{opacity:.42,scale:1.35,duration:.6},W(7)+.3);
     tl.to(q('bl'),{opacity:.55,scale:1,duration:.6},W(8)+.2).to(st,{alt:1,duration:.7},W(8)+.1).to(q('r'),{opacity:.5,scale:1.5,duration:.6},W(8)+.3);
   }},
 dao:{html:()=>`<div class="vx dao-orbit" data-k="orb" style="${sq(50,50,'150vmin')}">${cv('rays','#e8d6a0',fill)}</div>${fl('g',50,48,'90vmin','#ffe6b0')}`,
  anim:(tl,q)=>{tl.fromTo(q('orb'),{opacity:0,scale:.75},{opacity:.42,scale:1,duration:.8},.05).fromTo(q('g'),{opacity:0,scale:.4},{opacity:.4,scale:1,duration:.7},.12)}},
 logos:{html:()=>`<div class="vx" data-k="r" style="${sq(50,28,'125vmin')}">${cv('rays','#ffe6b0',fill)}</div>${fl('g',50,28,'80vmin','#fff0c8')}`,
  anim:(tl,q)=>{tl.fromTo(q('r'),{opacity:0,scale:.45},{opacity:.65,scale:1,duration:.7},.08);burst(tl,q,'g',.22,.4,1.45)}},
 outline1:{html:()=>`<div class="vx" data-k="r" style="${sq(50,50,'125vmin')}">${cv('rays','#cfdcff',fill)}</div>`,anim:(tl,q)=>{tl.fromTo(q('r'),{opacity:0,scale:.7},{opacity:.35,scale:1,duration:.7},.1)}},
 outline2:{html:()=>`<div class="vx" data-k="r" style="${sq(50,50,'125vmin')}">${cv('rays','#ffe0a0',fill)}</div>`,anim:(tl,q)=>{tl.fromTo(q('r'),{opacity:0,scale:.7},{opacity:.35,scale:1,duration:.7},.1)}},
 outline3:{html:()=>`<div class="vx" data-k="r" style="${sq(50,50,'125vmin')}">${cv('rays','#ffe6b0',fill)}</div>`,anim:(tl,q)=>{tl.fromTo(q('r'),{opacity:0,scale:.7},{opacity:.45,scale:1,duration:.7},.1)}},
 final:{html:()=>`<div class="vx" data-k="bl" style="${sq(50,40,'120vmax')}">${cv('bloom','#fffaf0',fill)}</div><div class="vx" data-k="r" style="${sq(50,30,'130vmin')}">${cv('rays','#ffffff',fill)}</div>`,
   anim:(tl,q)=>{tl.fromTo(q('bl'),{opacity:0,scale:.3},{opacity:.7,scale:1,duration:.7,ease:'power2.out'},.05).fromTo(q('r'),{opacity:0,scale:.5},{opacity:.6,scale:1,duration:.6},.2)}}
};
const artHTML=v=>{const a=ART[v];if(!a)return'';const im=(n,k,o)=>`<div class="vx art" data-k="${k}"${o?' style="opacity:0"':''}><img src="${a.src||('../img/'+n+'.webp?v=1')}" alt="" decoding="async" draggable="false"${a.pos?` style="object-position:${a.pos}"`:''}></div>`;
  return im(a.i,'art')+(a.alt?im(a.alt,'art2',1):'')+`<div class="vx shade${a.light?' lt':''}" data-k="sh" style="--d:${a.d||.5}"></div>${a.alt==='glory'?'<div class="vx shade warm" data-k="sh2" style="opacity:0"></div>':''}<div class="vx fg" data-k="fg">${cv('fog',a.light?'#fff6e2':'#081028',fill)}</div><div class="vx fg fg2">${cv('fog',a.light?'#ffffff':'#1a2450',fill)}</div>`};
/* 天空调色：top, bottom, 光晕强度, 暖度, 光晕 y, 星光, 粒子色, 粒子竖直速度, 粒子密度, 亮场景 */
const PAL={
 dawn:['#010208','#060a1a',.2,.55,.5,.95,'cool',-.004,.6],
 passage:['#02040c','#081028',.26,.4,.45,.9,'cool',-.004,.7],
 head1:['#030616','#0b1634',.36,.12,.5,.9,'cool',-.006,.8],
 gather:['#040818','#0e1a3c',.46,.2,.5,.8,'cool',0,1],
 create:['#050c22','#12285a',.38,.35,.85,1,'cool',-.004,.8],
 beam:['#010207','#070b1e',.22,.5,.5,.5,'gold',0,.6],
 outline1:['#050b20','#112146',.32,.35,.45,.8,'cool',-.004,.6],
 head2:['#070b1e','#191f42',.4,.55,.4,.75,'gold',-.006,.7],
 witness:['#080c1f','#1e2346',.42,.6,.3,.7,'gold',-.004,.7],
 reject:['#060812','#14152a',.2,.5,.5,.5,'gold',.002,.6],
 reject_alt:['#0c0304','#2e0a07',.1,1,.15,.15,'red',.03,.7],
 lamps:['#080b1d','#221f40',.38,.7,.7,.6,'gold',-.008,.8],
 outline2:['#090d22','#26264a',.36,.65,.45,.6,'gold',-.004,.6],
 head3:['#0d0f24','#352c4c',.52,.85,.25,.5,'gold',.01,.8],
 tent:['#100f26','#43333e',.56,.9,.3,.45,'gold',.012,.8],
 grace:['#121530','#4a3d46',.52,.9,.6,.4,'gold',-.01,.8],
 reveal:['#121430','#4e3f30',.55,.95,.45,.35,'gold',-.01,.9],
 reveal_alt:['#1e150c','#5e4322',.7,1,.85,.05,'gold',-.05,1],
 outline3:['#1c140c','#4e3a20',.6,1,.5,.1,'gold',-.02,.8],
 dao:['#02040c','#0a1430',.32,.55,.5,.85,'gold',0,.7],
 logos:['#030616','#101a3a',.42,.7,.28,.8,'gold',-.004,.75],
 final:['#fbf3e0','#e8cc8c',.95,1,.5,0,'gold',-.02,.4]
};
const mkPal=a=>({top:rgb(a[0]),bot:rgb(a[1]),glow:a[2],warm:a[3],gy:a[4],stars:a[5],pc:a[6],vy:a[7],n:a[8]});

/* ---------- 构建 DOM ---------- */
const secs=[],META=[];
SC.forEach((s,i)=>{
  const sec=document.createElement('section');sec.className=`sc t-${s.type} v-${s.vis}`;sec.id='sc'+i;
  let txt='',nSteps=1,cls='';
  if(s.type==='hero'){
    txt=`<div class="hero"><h1 class="ht" data-t aria-label="${esc(s.title)}">${charsHTML(s.title)}</h1><p class="hs" data-t>${esc(s.sub)}</p></div>`;
  }else if(s.type==='passage'){
    nSteps=s.groups.length;
    txt=`<div class="wrap">${cv('veil','#02040c','','veil')}<div class="blocks">${s.groups.map((g,k)=>`<div class="blk" data-b="${k}"><p class="vl pass" data-t data-step="${k}">${tokHTML(g)}</p></div>`).join('')}</div></div>`;
  }else if(s.type==='quote'){
    nSteps=s.steps.length;
    txt=`<div class="wrap quote">${cv('veil','#02040c','','veil')}${cv('glow','#ffe6b0','','hfl hfl2')}<div class="blocks">`+s.steps.map((st,k)=>{
      const title=st.title?`<h2 class="st" data-t aria-label="${esc(st.title)}">${charsHTML(st.title)}</h2><i class="orn"></i>`:'';
      const src=st.src?`<p class="qsrc" data-t data-step="${k}"><span class="u">${esc(st.src)}</span></p>`:'';
      const lines=(st.lines||[]).map(l=>`<p class="vl ql" data-t data-step="${k}"><span class="u">${esc(l)}</span></p>`).join('');
      return `<div class="blk" data-b="${k}">${title}${src}${lines}</div>`;
    }).join('')+`</div></div>`;
  }else if(s.type==='logos'){
    nSteps=1;
    const rows=s.rows.map((r,i)=>`<p class="llb" data-t>${esc(r[0])}</p><p class="${i===s.rows.length-1?'emph':'ll'}" data-t>${esc(r[1])}</p>`).join('');
    txt=`<div class="logos">${cv('veil','#02040c','','veil')}${cv('glow','#ffe6b0','','hfl')}<h2 class="lg" data-t>${esc(s.title)}</h2><p class="ls" data-t>${esc(s.sub)}</p><i class="orn"></i><div class="lrows">${rows}</div></div>`;
  }else if(s.type==='head'){
    txt=`<div class="head">${cv('glow','#ffe6b0','','hfl')}<h2 data-t aria-label="${esc(s.text)}">${charsHTML(s.text)}</h2><i class="rule"></i></div>`;
  }else if(s.type==='sub'){
    let k=0;const bl=s.blocks.map((b,bi)=>{const lines=b.steps.map(st=>st.map(l=>lineHTML(l,k)).join('')+(k++,''));const fl=b.steps.flat();return `<div class="blk${fl.length>3&&fl.slice(1).every(l=>l.length<12)?' lines6':''}" data-b="${bi}">${lines.join('')}</div>`});
    nSteps=k;
    txt=`<div class="wrap">${cv('veil','#02040c','','veil')}${cv('glow','#ffe6b0','','hfl hfl2')}${s.title?`<h2 class="st" data-t aria-label="${esc(s.title)}">${charsHTML(s.title)}</h2><i class="orn"></i>`:''}<div class="blocks">${bl.join('')}</div></div>`;
  }else if(s.type==='outline'){
    txt=`<div class="ol">${cv('veil','#02040c','','veil')}<h2 data-t>${esc(s.head)}</h2><ul>${s.rows.map(r=>`<li${r[0]?'':' class="noT"'}>${r[0]?`<span class="ot" data-t>${esc(r[0])}</span>`:''}<span class="rs">${r.slice(1).map(x=>`<span class="or" data-t>${esc(x)}</span>`).join('')}</span></li>`).join('')}</ul></div>`;
  }else{
    txt=`<div class="fin">${cv('veil','#fff8e8','','veil')}<h1 data-t>${esc(s.title)}</h1><p class="fs" data-t>${esc(s.sub)}</p><div class="cols">${s.cols.map(c=>`<div class="col"><h3 data-t>${esc(c.head)}</h3><ul>${c.rows.map(r=>`<li${r[0]?'':' class="noT"'}>${r[0]?`<span class="ot" data-t>${esc(r[0])}</span>`:''}<span class="rs">${r.slice(1).map(x=>`<span class="or" data-t>${esc(x)}</span>`).join('')}</span></li>`).join('')}</ul></div>`).join('')}</div></div>`;
  }
  sec.innerHTML=`<div class="stk"><div class="vis">${artHTML(s.vis)}${VIS[s.vis].html()}</div><div class="txt">${txt}</div></div>`;
  const P0=s.type==='hero'?0:1,P=[];for(let k=0;k<nSteps;k++)P.push(P0+k);
  const end=P[P.length-1]+(i===N-1?FIN_TAIL:OUT);
  sec.style.setProperty('--u',(end+1).toFixed(3));
  main.appendChild(sec);secs.push(sec);
  const pal=mkPal(PAL[s.vis]),alt=PAL[s.vis+'_alt']?mkPal(PAL[s.vis+'_alt']):null;
  META.push({P,end,pal,alt,st:{g:0,alt:0},light:s.vis==='final'});
});
$$('canvas[data-cv]').forEach(paint);

/* ---------- 字号自适应：每屏内容都完整放下（投影 / iPad / 大屏） ---------- */
function fit(){
  secs.forEach(sec=>{
    const el=$('.wrap,.ol,.fin,.logos',sec);if(!el)return;
    const txt=$('.txt',sec),cs=getComputedStyle(txt),avail=txt.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
    const blks=$$('.blk',el);blks.forEach(b=>b.style.setProperty('--bk',1));
    let k=1;sec.style.setProperty('--k',k);
    if(!blks.length){for(let n=0;n<40&&el.offsetHeight>avail&&k>.35;n++){k*=.97;sec.style.setProperty('--k',k.toFixed(4))}sec.dataset.k=k.toFixed(3);return}
    /* 每个经文块各自适配：标题字号不变，长段落才缩小 */
    const blocksEl=$('.blocks',el);const head=blocksEl?el.offsetHeight-blocksEl.offsetHeight:0;let mn=1;
    blks.forEach(b=>{let bk=1;for(let n=0;n<40&&head+b.offsetHeight>avail&&bk>.35;n++){bk*=.97;b.style.setProperty('--bk',bk.toFixed(4))}mn=Math.min(mn,bk)});
    sec.dataset.k=mn.toFixed(3);
  });
}

/* ---------- 平滑滚动 ---------- */
gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ignoreMobileResize:true,autoRefreshEvents:'visibilitychange,DOMContentLoaded,load'});
gsap.config({force3D:true});
gsap.ticker.lagSmoothing(0);
if('scrollRestoration' in history)history.scrollRestoration='manual';
let lenis=null;
if(!reduce&&!coarse&&window.Lenis){
  lenis=new Lenis({lerp:.09,wheelMultiplier:.9,smoothWheel:true,syncTouch:false});
  lenis.on('scroll',ScrollTrigger.update);
  gsap.ticker.add(t=>lenis.raf(t*1000));
  window.__lenis=lenis;
}
const scrollY_=()=>lenis?lenis.scroll:(window.scrollY||document.documentElement.scrollTop);

/* ---------- 时间线：一个单位 = 一屏高的滚动距离 ---------- */
const yEm=(el,f)=>()=>Math.round(parseFloat(getComputedStyle(el).fontSize)*f);
function build(i){
  const s=SC[i],sec=secs[i],m=META[i],P=m.P,tl=gsap.timeline({defaults:{ease:'none'}});
  const T={P,win:k=>k===0?0:P[k-1]};
  const vis=$('.vis',sec),txt=$('.txt',sec);
  const q=k=>$(`[data-k="${k}"]`,vis);
  const inWin=k=>k===0?[.3,.95]:[P[k-1]+.35,P[k-1]+.93];
  const reveal=(lines,a,b)=>{
    const n=lines.length,seg=(b-a)/n;
    lines.forEach((ln,j)=>{
      const t0=a+j*seg,us=$$('.u',ln),d=Math.min(.45,seg*.7);
      tl.fromTo(ln,{y:yEm(ln,.55)},{y:0,duration:seg,ease:'power2.out'},t0);
      tl.fromTo(us,{opacity:0},{opacity:1,duration:d,stagger:us.length>1?(seg-d)/(us.length-1):0},t0);
    });
  };
  if(s.type!=='hero'){tl.fromTo(vis,{opacity:0},{opacity:1,duration:.45},0)}
  if(s.type==='passage'||s.type==='sub'){
    const veil=$('.veil',sec);tl.fromTo(veil,{opacity:0},{opacity:.95,duration:.4},.1);
    const title=$('.st',sec);
    if(title){tl.fromTo($$('.c',title),{opacity:0,scale:1.7,y:yEm(title,.2)},{opacity:1,scale:1,y:0,duration:.32,stagger:.045,ease:'power3.out'},.2);tl.fromTo($('.orn',sec),{scaleX:0},{scaleX:1,duration:.35},.4)}
    const blks=$$('.blk',sec);let prevBlk=null;
    for(let k=0;k<P.length;k++){
      const lines=$$(`.vl[data-step="${k}"]`,sec),blk=lines[0].closest('.blk');
      const [a,b]=inWin(k);
      if(prevBlk&&prevBlk!==blk){tl.to(prevBlk,{opacity:0,y:yEm(prevBlk,-.4),duration:.28},P[k-1]+.05)}
      reveal(lines,k===0&&title?Math.max(a,.42):a,b);
      if(!reduce){const hf=$('.hfl2',sec),t0=k===0?.18:P[k-1]+.3;if(hf)tl.fromTo(hf,{opacity:0,scale:.3},{opacity:.55,scale:1.15,duration:.16,ease:'power2.out'},t0).to(hf,{opacity:0,scale:1.3,duration:.4,ease:'power1.out'},t0+.16)}
      prevBlk=blk;
    }
  }else if(s.type==='quote'){
    const veil=$('.veil',sec);tl.fromTo(veil,{opacity:0},{opacity:.95,duration:.4},.1);
    const blks=$$('.blk',sec);let prevBlk=null;
    for(let k=0;k<P.length;k++){
      const blk=blks[k],[a,b]=inWin(k);
      if(prevBlk)tl.to(prevBlk,{opacity:0,y:yEm(prevBlk,-.4),duration:.28},P[k-1]+.05);
      const title=$('.st',blk);
      if(title){tl.fromTo($$('.c',title),{opacity:0,scale:1.7,y:yEm(title,.2)},{opacity:1,scale:1,y:0,duration:.32,stagger:.045,ease:'power3.out'},a+.08);tl.fromTo($('.orn',blk),{scaleX:0},{scaleX:1,duration:.3},a+.22)}
      const lines=$$(`.vl[data-step="${k}"], .qsrc[data-step="${k}"]`,sec);
      reveal(lines,title?a+.28:a,b);
      if(!reduce){const hf=$('.hfl2',sec),t0=k===0?.18:P[k-1]+.3;if(hf)tl.fromTo(hf,{opacity:0,scale:.3},{opacity:.55,scale:1.15,duration:.16,ease:'power2.out'},t0).to(hf,{opacity:0,scale:1.3,duration:.4,ease:'power1.out'},t0+.16)}
      prevBlk=blk;
    }
  }else if(s.type==='logos'){
    const el=$('.logos',sec);
    tl.fromTo($('.veil',el),{opacity:0},{opacity:.95,duration:.4},.1)
      .fromTo($('.hfl',el),{opacity:0,scale:.2},{opacity:.8,scale:1.2,duration:.2,ease:'power2.out'},.18).to($('.hfl',el),{opacity:.35,scale:1,duration:.4},.38)
      .fromTo($('.lg',el),{opacity:0,scale:1.8},{opacity:1,scale:1,duration:.45,ease:'power3.out'},.2)
      .fromTo($('.ls',el),{opacity:0,y:yEm(el,.4)},{opacity:1,y:0,duration:.3},.4)
      .fromTo($('.orn',el),{scaleX:0},{scaleX:1,duration:.3},.5)
      .fromTo($$('.llb,.ll,.emph',el),{opacity:0,y:yEm(el,.5)},{opacity:1,y:0,duration:.22,stagger:.055},.28);
  }else if(s.type==='head'){
    const h=$('h2',sec);tl.fromTo($('.hfl',sec),{opacity:0,scale:.2},{opacity:1,scale:1.25,duration:.18,ease:'power2.out'},.28).to($('.hfl',sec),{opacity:.4,scale:1,duration:.35},.46).fromTo($$('.c',h),{opacity:0,scale:2.2,y:yEm(h,.05)},{opacity:1,scale:1,y:0,duration:.38,stagger:.045,ease:'expo.out'},.25).fromTo($('.rule',sec),{scaleX:0},{scaleX:1,duration:.4},.5);
  }else if(s.type==='outline'){
    const el=$('.ol',sec);tl.fromTo($('.veil',el),{opacity:0},{opacity:.95,duration:.4},.1).fromTo($('h2',el),{opacity:0,y:yEm(el,.5)},{opacity:1,y:0,duration:.3},.25)
      .fromTo($$('li',el),{opacity:0,y:yEm(el,.6)},{opacity:1,y:0,duration:.3,stagger:.1},.4);
  }else if(s.type==='final'){
    const el=$('.fin',sec);tl.fromTo($('.veil',el),{opacity:0},{opacity:.9,duration:.4},.1).fromTo([$('h1',el),$('.fs',el)],{opacity:0,y:yEm(el,.5)},{opacity:1,y:0,duration:.3,stagger:.08},.2)
      .fromTo($$('.col',el),{opacity:0,y:yEm(el,.8)},{opacity:1,y:0,duration:.35,stagger:.1},.38);
  }
  const art=q('art'),art2=q('art2'),fg=q('fg'),A=ART[s.vis]||{};
  if(!reduce&&art){
    /* 镜头：入场推近，每按一步再推近一点；雾层视差 */
    if(s.type!=='hero'&&A.cam!==0)tl.fromTo(art,{scale:1.26,yPercent:2.5},{scale:1.1,yPercent:0,duration:.75,ease:'power2.out'},0);
    if(s.type!=='hero')for(let k=1;k<P.length;k++)tl.to(art,{scale:1.1+Math.min(.03*k,.15),xPercent:(k%2?-1:1)*1.6,yPercent:(k%2?.8:-.8),duration:.7,ease:'power3.inOut'},P[k-1]+.08);
    if(fg)tl.fromTo(fg,{yPercent:18,xPercent:-3},{yPercent:-12,xPercent:3,duration:m.end,data:'ambient'},0);
  }
  const V=VIS[s.vis];if(V.anim&&!reduce)V.anim(tl,q,T,m.st,vis,art,art2);
  if(!reduce)$$('canvas[data-cv=rays]',vis).forEach(c=>tl.fromTo(c,{rotation:-6},{rotation:6,duration:m.end,data:'ambient'},0));
  if(i<N-1){const t=P[P.length-1]+.12;tl.to(txt,{opacity:0,y:()=>-VH()*.035,duration:.5},t).to(vis,{opacity:0,duration:.6},t+.05);if(art&&!reduce)tl.to([art,art2].filter(Boolean),{scale:'+=.08',duration:.6},t+.05)}
  tl.to({},{duration:.001},m.end-.001);
  tl.getChildren(false,true,false).forEach(c=>{if(c.data==='ambient')return;const a=c.startTime(),b=a+c.totalDuration();P.forEach(p=>{if(a<p-1e-4&&b>p+1e-4)console.warn('step-span scene',i,'P',p,'tween',a.toFixed(3),b.toFixed(3))})});
  if(tl.duration()>m.end+.0011)console.warn('timeline overflow',i,tl.duration(),m.end);
  m.tl=tl;
  m.trig=ScrollTrigger.create({animation:tl,trigger:sec,start:'top top',end:'bottom bottom',scrub:SCRUB});
  ScrollTrigger.create({trigger:sec,start:'top bottom',end:'bottom top',onToggle:x=>sec.classList.toggle('on',x.isActive)});
}

/* ---------- 步骤（遥控器每按一下 = 一步） ---------- */
let steps=[],tops=[];
function computeSteps(){
  const H=VH(),max=document.documentElement.scrollHeight-innerHeight;steps=[];tops=[];
  secs.forEach((sec,i)=>{let t=0,e=sec;while(e&&e!==document.body){t+=e.offsetTop;e=e.offsetParent}tops[i]=t;META[i].top=t;
    META[i].P.forEach((p,k)=>steps.push({y:Math.min(max,Math.round(t+p*H)),i,k}))});
}
const nearest=y=>{let b=0,d=1e12;steps.forEach((s,j)=>{const dd=Math.abs(s.y-y);if(dd<d){d=dd;b=j}});return b};
const ease=t=>-(Math.cos(Math.PI*t)-1)/2;
let gliding=false,queued=0,target=-1,glideRAF=0,glideTO=0;
function finishGlide(){gliding=false;clearTimeout(glideTO);save(target);if(queued){const d=queued;queued=0;go(d)}}
function glideTo(j){
  const y=steps[j].y,from=scrollY_(),dist=Math.abs(y-from),H=VH();
  if(dist<2){target=j;save(j);return}
  const dur=reduce?.01:Math.max(1.5,Math.min(2.5,1.15+.42*dist/H));
  gliding=true;target=j;
  if(lenis){
    lenis.scrollTo(y,{duration:dur,easing:ease,lerp:0,lock:true,force:true,onComplete:()=>{if(gliding)finishGlide()}});
    glideTO=setTimeout(()=>{if(gliding){lenis.scrollTo(y,{immediate:true,force:true});finishGlide()}},dur*1000+400);
  }else{
    const t0=performance.now();cancelAnimationFrame(glideRAF);
    const stepF=now=>{const p=cl((now-t0)/(dur*1000));window.scrollTo(0,from+(y-from)*ease(p));if(p<1&&gliding)glideRAF=requestAnimationFrame(stepF);else if(gliding)finishGlide()};
    glideRAF=requestAnimationFrame(stepF);
  }
}
function go(dir){
  if(!steps.length)return;
  if(gliding){if(!queued)queued=dir;return}
  const y=scrollY_(),tol=Math.max(3,VH()*.02);let j;
  if(dir>0){j=steps.findIndex(s=>s.y>y+tol);if(j<0)return}
  else{j=-1;for(let n=steps.length-1;n>=0;n--)if(steps[n].y<y-tol){j=n;break}if(j<0)return}
  glideTo(j);
}
function cancelGlide(){if(gliding&&!lenis){gliding=false;queued=0;cancelAnimationFrame(glideRAF)}}
addEventListener('touchstart',cancelGlide,{passive:true});
addEventListener('wheel',()=>{if(!lenis)cancelGlide()},{passive:true});
const NEXT=new Set(['PageDown','ArrowDown','ArrowRight']),PREV=new Set(['PageUp','ArrowUp','ArrowLeft']);
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  let d=0;
  if(NEXT.has(e.key)||(e.key===' '&&!e.shiftKey))d=1;
  else if(PREV.has(e.key)||(e.key===' '&&e.shiftKey))d=-1;
  else if(e.key==='Home'||e.key==='End'){e.preventDefault();if(!e.repeat&&!gliding)glideTo(e.key==='Home'?0:steps.length-1);return}
  else if(e.key==='f'||e.key==='F'){toggleFS();return}
  if(!d)return;
  e.preventDefault();
  if(e.repeat)return;   /* 按住不放不会连跳 */
  go(d);
},{capture:true});

/* 记住当前位置：刷新后回到同一步（完成状态） */
const KEY='wf-lab-step-v1';
function save(j){try{sessionStorage.setItem(KEY,String(j))}catch(e){}}
let saveT=0;
function onScrollEnd(){clearTimeout(saveT);saveT=setTimeout(()=>{if(!gliding)save(nearest(scrollY_()))},500)}
function jump(j){
  j=Math.max(0,Math.min(steps.length-1,j));const y=steps[j].y;
  if(lenis)lenis.scrollTo(y,{immediate:true,force:true});else window.scrollTo(0,y);
  ScrollTrigger.update();
  ScrollTrigger.getAll().forEach(st=>{const tw=st.getTween&&st.getTween();if(tw)tw.progress(1)});
  target=j;
}

/* ---------- 全屏 / 光标 ---------- */
function toggleFS(){const d=document,el=d.documentElement;
  if(d.fullscreenElement||d.webkitFullscreenElement){(d.exitFullscreen||d.webkitExitFullscreen).call(d)}
  else{const r=el.requestFullscreen||el.webkitRequestFullscreen;r&&r.call(el)}}
$('#fs').addEventListener('click',e=>{toggleFS();e.currentTarget.blur()});
let idleT=0;const wake=()=>{document.body.classList.remove('idle');clearTimeout(idleT);idleT=setTimeout(()=>document.body.classList.add('idle'),2500)};
addEventListener('mousemove',wake,{passive:true});wake();

/* ---------- 背景：天空 / 星 / 光晕 / 粒子 / 暗角 ---------- */
const st2=$("#st2"),stw=$('#stw'),sky=$('#sky'),skx=sky.getContext('2d'),stars=$('#stars'),haloC=$('#haloC'),haloW=$('#haloW'),fx=$('#fx'),fxx=fx.getContext('2d'),vig=$('#vignette'),bar=$('#bar i'),themeMeta=$('meta[name=theme-color]');
function paintHalo(el,c){const x=el.getContext('2d'),w=el.width,g=x.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);g.addColorStop(0,`rgba(${c},.55)`);g.addColorStop(.25,`rgba(${c},.25)`);g.addColorStop(.6,`rgba(${c},.06)`);g.addColorStop(1,`rgba(${c},0)`);x.fillStyle=g;x.fillRect(0,0,w,w)}
let haloWarm=-1;const HC=[170,195,255],HW=[255,206,120];
function setHalo(w){if(Math.abs(w-haloWarm)<.03)return;haloWarm=w;const x=haloC.getContext('2d');x.clearRect(0,0,256,256);paintHalo(haloC,mix(HC,HW,w).map(v=>v|0).join(','))}
(function(){const x=vig.getContext('2d'),g=x.createRadialGradient(64,64,30,64,64,92);g.addColorStop(0,'rgba(0,0,6,0)');g.addColorStop(1,'rgba(0,0,6,.6)');x.fillStyle=g;x.fillRect(0,0,128,128)})();
function paintTw(){
  [st2].forEach((c,n)=>{const w=Math.round(innerWidth*1.1),h=Math.round(VH()*1.1);c.width=w;c.height=h;const x=c.getContext('2d');seed=300+n*17;
    const k=Math.round(w*h/(coarse?30000:20000));
    for(let i=0;i<k;i++){const X=rnd()*w,Y=rnd()*h,r=.8+rnd()*1.1,g=x.createRadialGradient(X,Y,0,X,Y,r*6);g.addColorStop(0,'rgba(255,248,225,.95)');g.addColorStop(.25,'rgba(255,226,170,.45)');g.addColorStop(1,'rgba(255,226,170,0)');x.fillStyle=g;x.fillRect(X-r*6,Y-r*6,r*12,r*12)}})
}
function paintStars(){paintTw();
  const w=Math.round(innerWidth*1.1),h=Math.round(VH()*1.1),d=1;
  stars.width=w*d;stars.height=h*d;const x=stars.getContext('2d');x.scale(d,d);
  const n=Math.round(w*h/(coarse?5200:3800));seed=99;
  for(let i=0;i<n;i++){const r=rnd()<.93?.35+rnd()*.6:1+rnd()*.9,a=.25+rnd()*.7;x.fillStyle=rnd()<.15?`rgba(255,226,170,${a})`:`rgba(220,230,255,${a})`;x.beginPath();x.arc(rnd()*w,rnd()*h,r,0,6.283);x.fill();
    if(r>1.4){const g=x.createRadialGradient(0,0,0,0,0,r*5);x.save();x.translate(rnd()*w,rnd()*h);g.addColorStop(0,`rgba(255,240,210,${a*.5})`);g.addColorStop(1,'rgba(255,240,210,0)');x.fillStyle=g;x.fillRect(-r*5,-r*5,r*10,r*10);x.restore()}}
}
const SPR={};
[['cool','205,222,255'],['gold','255,214,140'],['red','255,110,80']].forEach(([k,c])=>{const s=document.createElement('canvas');s.width=s.height=32;const x=s.getContext('2d'),g=x.createRadialGradient(16,16,0,16,16,16);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.18,`rgba(${c},.9)`);g.addColorStop(.5,`rgba(${c},.22)`);g.addColorStop(1,`rgba(${c},0)`);x.fillStyle=g;x.fillRect(0,0,32,32);SPR[k]=s});
const NP=reduce?0:(coarse?70:150);const parts=[];seed=5;
for(let i=0;i<NP;i++)parts.push({x:rnd(),y:rnd(),vx:(rnd()-.5)*.012,vy:(rnd()-.5)*.008-.003,s:.5+rnd()*1.3,ph:rnd()*6.28,tw:.4+rnd()*1.2,a:rnd()*6.283,r:.82+rnd()*.3,w:(.05+rnd()*.08)*(rnd()<.5?-1:1),cut:rnd()});
let FW=1,FH=1,FD=1;
function sizeFx(){FD=1;FW=innerWidth;FH=VH();fx.width=Math.round(FW*FD);fx.height=Math.round(FH*FD)}
const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const css=c=>`rgb(${c[0]|0},${c[1]|0},${c[2]|0})`;
function palOf(i){const m=META[i];if(!m.alt||m.st.alt<=0)return m.pal;const a=m.pal,b=m.alt,t=m.st.alt;
  return{top:mix(a.top,b.top,t),bot:mix(a.bot,b.bot,t),glow:lerp(a.glow,b.glow,t),warm:lerp(a.warm,b.warm,t),gy:lerp(a.gy,b.gy,t),stars:lerp(a.stars,b.stars,t),pc:t<.5?a.pc:b.pc,pc2:b.pc,pt:t,vy:lerp(a.vy,b.vy,t),n:lerp(a.n,b.n,t)}}
let lastSky='',lastT=performance.now(),lastLight=null;
function frame(){
  const now=performance.now(),dt=Math.min(.05,(now-lastT)/1000);lastT=now;
  const y=scrollY_(),H=VH();
  /* 当前场景 i 与下一场景的混合 f */
  let i=0;for(let n=0;n<N;n++){const s=n===0?0:tops[n]+.6*H;if(y>=s)i=n}
  const m=META[i];let f=0;
  if(i<N-1){const e=m.top+(m.P[m.P.length-1]+.12)*H,s2=tops[i+1]+.6*H;if(y>e)f=sm(cl((y-e)/(s2-e)))}
  const A=palOf(i),B=i<N-1?palOf(i+1):A;
  const top=mix(A.top,B.top,f),bot=mix(A.bot,B.bot,f),key=css(top)+css(bot);
  if(key!==lastSky){const g=skx.createLinearGradient(0,0,0,256);g.addColorStop(0,css(top));g.addColorStop(1,css(bot));skx.fillStyle=g;skx.fillRect(0,0,2,256);lastSky=key;themeMeta.content=css(top)}
  const glow=lerp(A.glow,B.glow,f),warm=lerp(A.warm,B.warm,f),gy=lerp(A.gy,B.gy,f);
  stars.style.opacity=lerp(A.stars,B.stars,f).toFixed(3);
  const hy=((gy-.5)*H).toFixed(1),hs=(.75+glow*.5).toFixed(3);
  haloC.style.transform=`translate3d(0,${hy}px,0) scale(${hs})`;setHalo(warm);
  haloC.style.opacity=glow.toFixed(3);
  const light=f>.5?META[i+1].light:m.light;
  stw.style.opacity=light?0:Math.max(.55,lerp(A.stars,B.stars,f)).toFixed(2);
  if(light!==lastLight){document.body.classList.toggle('light',light);vig.style.opacity=light?'.18':'1';lastLight=light}
  const max=document.documentElement.scrollHeight-innerHeight;bar.style.transform=`scaleX(${max>0?cl(y/max).toFixed(4):0})`;
  /* 粒子 */
  if(NP){
    fxx.setTransform(FD,0,0,FD,0,0);fxx.clearRect(0,0,FW,FH);fxx.globalCompositeOperation='lighter';
    const vy=lerp(A.vy,B.vy,f),dens=lerp(A.n,B.n,f),G=sm(cl(m.st.g*(1-f)+(i<N-1?META[i+1].st.g*f:0)));
    const sprA=SPR[A.pc],sprB=SPR[B.pc],R=Math.min(FW,FH),cx=FW/2,cy=FH/2,t=now/1000;
    for(const p of parts){
      p.x+=p.vx*dt;p.y+=(p.vy+vy*(.6+p.s*.4))*dt;
      if(p.x<-.05)p.x+=1.1;else if(p.x>1.05)p.x-=1.1;if(p.y<-.05)p.y+=1.1;else if(p.y>1.05)p.y-=1.1;
      if(p.cut>dens)continue;
      let px=p.x*FW+Math.sin(t*.5+p.ph)*10,py=p.y*FH+Math.cos(t*.4+p.ph)*7;
      if(G>0){const a=p.a+t*p.w,ox=cx+Math.cos(a)*FW*.42*p.r,oy=cy+Math.sin(a)*FH*.43*p.r;px=lerp(px,ox,G);py=lerp(py,oy,G)}
      const al=(.35+.65*Math.abs(Math.sin(t*p.tw+p.ph)))*(.55+G*.35),sz=(6+p.s*9)*(1+G*.3);
      if(f<=0||sprA===sprB){fxx.globalAlpha=al;fxx.drawImage(sprA,px-sz/2,py-sz/2,sz,sz)}
      else{fxx.globalAlpha=al*(1-f);fxx.drawImage(sprA,px-sz/2,py-sz/2,sz,sz);fxx.globalAlpha=al*f;fxx.drawImage(sprB,px-sz/2,py-sz/2,sz,sz)}
    }
    fxx.globalAlpha=1;
  }
}

/* ---------- 启动 ---------- */
function layout(){fit();sizeFx();paintStars()}
let lastW=innerWidth,lastH=0;
function relayout(keep){
  const j=keep!=null?keep:nearest(scrollY_());
  layout();ScrollTrigger.refresh();lenis&&lenis.resize();computeSteps();jump(j);
  lastW=innerWidth;lastH=VH();
}
let rT=0;
addEventListener('resize',()=>{clearTimeout(rT);rT=setTimeout(()=>{if(innerWidth!==lastW||Math.abs(VH()-lastH)>40){const j=gliding?target:nearest(scrollY_());gliding=false;queued=0;relayout(j)}},180)});
addEventListener('scroll',onScrollEnd,{passive:true});
function start(){
  layout();
  for(let i=0;i<N;i++)build(i);
  ScrollTrigger.refresh();computeSteps();lastW=innerWidth;lastH=VH();
  let j=0;try{j=parseInt(sessionStorage.getItem(KEY)||'0',10)||0}catch(e){}
  if(location.hash.startsWith('#s')){const h=parseInt(location.hash.slice(2),10);if(h>=0)j=h}
  jump(j);
  gsap.ticker.add(frame);
  requestAnimationFrame(()=>{document.body.classList.add('go');$('#cover').classList.add('done')});
  window.__wf={steps:()=>steps.map(s=>s.y),stepInfo:()=>steps.map(s=>[s.i,s.k]),go,jump,state:()=>({gliding,target,queued,y:scrollY_()}),ks:()=>secs.map(s=>+s.dataset.k||1)};
}
const fontsReady=document.fonts&&document.fonts.load?Promise.all([document.fonts.load('400 20px "WF Serif"'),document.fonts.load('700 20px "WF Serif"')]).catch(()=>{}):Promise.resolve();
Promise.race([fontsReady,new Promise(r=>setTimeout(r,2500))]).then(start);
})();
