// Procedural pixel-art painter: every sprite in the game is drawn here.
import {hx,toHex,mix,shade,rng,clamp,FONT} from "./util.js";
export function painter(ctx,S,W,H){
 const C=S.c,k=H/108,base=H-14;
 const R=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
 const P=(x,y,c)=>R(x,y,1,1,c);
 const OR=(x,y,w,h,c,ol=C.ol)=>{R(x,y,w,h,ol);R(x+1,y+1,w-2,h-2,c)};
 const ell=(cx,cy,rx,ry,c)=>{ctx.fillStyle=c;cx=Math.round(cx);cy=Math.round(cy);for(let y=-ry;y<=ry;y++){const w=Math.round(rx*Math.sqrt(Math.max(0,1-(y*y)/(ry*ry))));ctx.fillRect(cx-w,cy+y,w*2+1,1)}};
 const circ=(cx,cy,r,c)=>ell(cx,cy,r,r,c);
 const ocirc=(cx,cy,r,c)=>{circ(cx,cy,r+1,C.ol);circ(cx,cy,r,c)};
 const grp=list=>{list.forEach(s=>s.e?ell(s.e[0],s.e[1],s.e[2]+1,s.e[3]+1,C.ol):R(s.r[0]-1,s.r[1]-1,s.r[2]+2,s.r[3]+2,C.ol));list.forEach(s=>s.e?ell(...s.e,s.c):R(...s.r,s.c))};
 const line=(x0,y0,x1,y1,c)=>{const n=Math.max(1,Math.max(Math.abs(x1-x0),Math.abs(y1-y0))|0);for(let i=0;i<=n;i++)P(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,c)};
 const text=(str,x,y,c,s=2)=>{[...str].forEach((ch,i)=>{const gl=FONT[ch]||FONT[" "];gl.forEach((row,j)=>{for(let q=0;q<3;q++)if(row[q]==="1"){R(x+(i*4+q)*s+1,y+j*s+1,s,s,C.ol);R(x+(i*4+q)*s,y+j*s,s,s,c)}})})};
 const g={W,H,k,base,C,R,P,OR,circ,ocirc,ell,grp,text,line,ctx};
 const wrap=(v,span)=>((v%span)+span)%span;

 g.sky=()=>{const n=12,bh=Math.ceil(H/n);for(let i=0;i<n;i++){R(0,i*bh,W,bh,mix(C.skyTop,C.skyBot,i/(n-1)));if(S.dither&&i>0){const p=mix(C.skyTop,C.skyBot,(i-1)/(n-1));for(let x=0;x<W;x++){if(x%2===0)P(x,i*bh,p);if(x%4===1)P(x,i*bh+1,p);if(x%8===3)P(x,i*bh+2,p)}}}};
 g.nightSky=t=>{if(!S.night)return;const r=rng(7);for(let i=0;i<150;i++){const x=r()*W,y=r()*H*.55,tw=(t+i*7)%50<3;P(x,y,tw?C.snowSh:"#ffffff");if(i%14===0&&!tw){P(x-1,y,C.snowSh);P(x+1,y,C.snowSh);P(x,y-1,C.snowSh);P(x,y+1,C.snowSh)}}
  ctx.globalAlpha=.22;for(let x=0;x<W;x+=1){const y=26*k+Math.sin(x/30+t/40)*8*k+Math.sin(x/9)*2;R(x,y,1,11*k,x%3?C.aur1:C.aur2);R(x,y+11*k,1,6*k,C.aur2)}ctx.globalAlpha=1;
  const mx=W*.84,my=30*k,mr=Math.round(9*k);ocirc(mx,my,mr,C.moon);circ(mx+5,my-4,Math.round(mr*.55),mix(C.moon,"#ffffff",.5));circ(mx-mr*.5,my+mr*.4,2,shade(C.moon,.85));
  const bl=t%200<6;R(mx-7,my-3,3,bl?1:4,C.ol);R(mx+4,my-3,3,bl?1:4,C.ol);R(mx-4,my+5,8,1,C.ol);P(mx-5,my+4,C.ol);P(mx+4,my+4,C.ol);R(mx-10,my+2,2,1,"#ffb0a0");R(mx+8,my+2,2,1,"#ffb0a0")};
 g.cloud=(x,y,s)=>{const b=[[0,0,s],[s,-s*.5,s*1.25],[s*2.2,0,s*.9],[s*1.1,s*.3,s*1.1]];b.forEach(([a,c,r])=>circ(x+a,y+c,Math.round(r)+1,C.ol));b.forEach(([a,c,r])=>circ(x+a,y+c,Math.round(r),C.cloudSh));b.forEach(([a,c,r])=>circ(x+a,y+c-2,Math.round(r)-2,C.cloud));b.forEach(([a,c,r])=>circ(x+a-r*.3,y+c-r*.45,Math.max(1,Math.round(r*.3)),mix(C.cloud,"#ffffff",.6)))};
 g.clouds=(cam,t)=>{const r=rng(3);for(let i=0;i<6;i++){const s=Math.round((4+r()*4)*k),sp=.06+r()*.06,span=W+120;const x=wrap(r()*span-cam*sp-t*.1,span)-60;g.cloud(x,(24+r()*36)*k,s)}};
 g.hills=cam=>{const off=cam*.1;
  if(S.biome==="lake"){for(let x=0;x<W;x++){const xx=x+off,pk=Math.abs(((xx*.012)%2+2)%2-1),h=H*.5+pk*H*.16+Math.sin(xx*.07)*2*k;R(x,h,1,H-h,mix(C.far,C.snow,S.night?.22:.12));if(pk<.25)R(x,h,1,3+Math.round((.25-pk)*20),mix(C.far,C.snow,.75))}return}for(let x=0;x<W;x++){const xx=x+off,h=H*.68+Math.sin(xx*.025)*7*k+Math.sin(xx*.09)*3*k;R(x,h,1,H-h,C.far);R(x,h,1,2,mix(C.far,C.snow,.6))}
  const off2=cam*.22,span=W+80,r=rng(17),vc=mix(C.far,C.ol,.25);for(let i=0;i<13;i++){const w=(8+r()*10)*k,h=(8+r()*14)*k,x=wrap(r()*span-off2,span)-40,y=H*.76-h;R(x,y,w,H*.76-y+40,vc);R(x-1,y-2,w+2,3,mix(C.far,C.snow,.5));for(let j=0;j<3;j++){const a=r(),b=r();if(r()>.4)R(x+2+a*(w-5),y+3+b*(h-5),2,2,S.night?C.win:mix(vc,C.win,.5))}}
  for(let x=0;x<W;x++){const xx=x+cam*.35,h=H*.80+Math.sin(xx*.04+2)*4*k;R(x,h,1,H-h,mix(C.far,C.snowSh,.35));P(x,h,mix(C.far,C.snow,.7))}};
 g.tree=(cx,b,h)=>{cx=Math.round(cx);for(let i=0;i<h;i++){const hw=Math.floor(i*.45)+1+((i%5)>2?1:0);R(cx-hw-1,b-h+i,hw*2+3,1,C.ol)}for(let i=1;i<h;i++){const hw=Math.floor(i*.45)+((i%5)>2?1:0);R(cx-hw,b-h+i,hw*2+1,1,C.tree);R(cx,b-h+i,hw+1,1,C.treeDk);if(i%5===3||i<4)R(cx-hw,b-h+i,hw*2+1,1,C.snow)}R(cx-1,b,3,2,C.ol)};
 g.trees=cam=>{const span=W+60,r=rng(11),n=S.biome==="forest"?30:S.biome==="lake"?5:14;for(let i=0;i<n;i++){const a=r(),b=r();g.tree(wrap(a*span-cam*.55,span)-30,base-3*k,Math.round((7+b*5)*k))}};
 g.ground=()=>{if(S.biome==="lake"){OR(-1,base,W+2,H-base+1,C.ice);R(0,base+1,W,1,"#ffffff");const r=rng(5);for(let i=0;i<W/9;i++){R(r()*W,base+3+r()*(H-base-4),6+r()*10,1,mix(C.ice,"#ffffff",.5))}return}OR(-1,base,W+2,H-base+1,C.snow);R(0,base+1,W,1,"#ffffff");const r=rng(5);for(let i=0;i<W/5;i++)R(r()*W,base+3+r()*(H-base-4),2+r()*3,1,C.snowSh)};
 g.CW=Math.round(7*k);g.CH=Math.round(11*k);g.ST=Math.round(3+2*k);
 // tall ice pillar obstacle (Frozen Lake)
 g.spire=(x,w,h,t)=>{x=Math.round(x);const top=base-h;
  for(let i=0;i<h;i++){const f=i/h,hw=Math.max(1,Math.round(w/2*Math.min(1,f*2.2)));R(x+w/2-hw-1,top+i,hw*2+2,1,C.ol);}
  for(let i=1;i<h;i++){const f=i/h,hw=Math.max(0,Math.round(w/2*Math.min(1,f*2.2))-1);R(x+w/2-hw,top+i,hw*2+1,1,C.ice);R(x+w/2-hw,top+i,Math.max(1,Math.round(hw*.6)),1,mix(C.ice,"#ffffff",.6))}
  if((t+x)%90<6)R(x+w/2-1,top+h*.3,2,2,"#ffffff")};
 // clock tower obstacle (Old Town)
 g.tower=(x,w,h,t)=>{x=Math.round(x);const top=base-h,rh=Math.round(w*.9),bt=top+rh;OR(x,bt,w,h-rh,C.wallDk);R(x+2,bt+1,w-4,h-rh-1,C.wall);for(let yy=bt+3;yy<base;yy+=5)R(x+2,yy,w-4,1,C.wallDk);
  for(let i=0;i<rh;i++){const hw=Math.max(1,Math.round((w/2+2)*i/rh));R(x+w/2-hw-1,top+i,hw*2+2,1,C.ol);if(i)R(x+w/2-hw,top+i,hw*2,1,i<4?C.snow:C.roof)}
  const cy=bt+Math.round(w*.75),cx=x+Math.floor(w/2);circ(cx,cy,Math.floor(w/2)-2,C.ol);circ(cx,cy,Math.floor(w/2)-3,S.night?C.win:"#fff4d6");const a=t/60;R(cx,cy,1,1,C.ol);R(cx+Math.round(Math.cos(a)*4),cy+Math.round(Math.sin(a)*4),1,1,C.ol);R(cx,cy-3,1,3,C.ol);
  for(let yy=cy+w;yy<base-8;yy+=14)R(x+w/2-2,yy,4,6,S.night?C.win:C.wallDk);R(x-1,bt-1,w+2,2,C.snow)};
 g.house=(x,w,h,o,t)=>{x=Math.round(x);const top=base-h,cw=g.CW,ch=g.CH;
  if(o.chim!=null){const cx=x+o.chim;OR(cx,top-ch,cw,ch+3,C.chim);R(cx+cw-4,top-ch+1,3,ch+1,shade(C.chim,.8));for(let yy=top-ch+3;yy<top;yy+=4)R(cx+2+((yy>>2)%2?3:0),yy,4,1,shade(C.chim,.7));OR(cx-2,top-ch-3,cw+4,5,C.snow);R(cx-1,top-ch-2,cw+2,1,"#ffffff");R(cx+2,top-ch-1,cw-4,1,C.ol);
   if(o.wish){const used=o.done&&o.done.has(0),sx=cx+Math.floor(cw/2),sy=top-ch-16+Math.round(Math.sin(t/10)*2);if(used)ctx.globalAlpha=.3;else{ctx.globalAlpha=.25+.1*Math.sin(t/6);circ(sx,sy,9,C.gold);ctx.globalAlpha=1}
    R(sx-1,sy-5,3,11,C.ol);R(sx-5,sy-1,11,3,C.ol);R(sx-2,sy-2,5,5,C.ol);R(sx,sy-4,1,9,C.gold);R(sx-4,sy,9,1,C.gold);R(sx-1,sy-1,3,3,C.gold);P(sx,sy,"#ffffff");ctx.globalAlpha=1;
    if(!used){ctx.globalAlpha=.35;R(cx+1,top-ch-3,cw-2,2,"#fff3a0");ctx.globalAlpha=1}}}
  OR(x,top,w,h+1,C.wall);R(x+w-6,top+1,5,h-1,shade(C.wall,.88));
  for(let yy=top+6;yy<base-1;yy+=6)for(let xx=x+2+((yy/6)%2?4:0);xx<x+w-5;xx+=9){R(xx,yy,5,1,C.wallDk);R(xx,yy-1,2,1,mix(C.wall,"#ffffff",.25))}
  const ww=Math.round(6*k),wh=Math.round(7*k);
  for(let wy=top+Math.round(5*k);wy<base-wh-Math.round(6*k);wy+=wh+Math.round(5*k))for(let wx=x+Math.round(4*k);wx<x+w-ww-3;wx+=ww+Math.round(6*k)){
   if(S.night){ctx.globalAlpha=.22;R(wx-3,wy-3,ww+6,wh+6,C.win);ctx.globalAlpha=1}
   OR(wx,wy,ww,wh,C.win);R(wx+1,wy+1,ww-2,2,mix(C.win,"#ffffff",.5));R(wx+Math.floor(ww/2),wy+1,1,wh-2,C.ol);R(wx+1,wy+Math.floor(wh/2),ww-2,1,C.ol);R(wx+1,wy+1,3,wh-2,C.roof);R(wx+ww-4,wy+1,3,wh-2,C.roof);OR(wx-1,wy+wh-1,ww+2,3,C.snow)}
  if(o.door){const dw=Math.round(7*k),dh=Math.round(10*k),dx=x+Math.floor(w/2)-Math.floor(dw/2);OR(dx,base-dh,dw,dh+1,C.roof);R(dx+1,base-dh+1,dw-2,1,mix(C.roof,"#ffffff",.3));R(dx+dw-4,base-dh/2,2,2,C.gold);ocirc(dx+dw/2,base-dh+5,3,C.tree);P(dx+dw/2,base-dh+8,"#ff3b3b")}
  const st=g.ST;OR(x-3,top-st,w+6,st+2,C.snow);R(x-2,top-st+1,w+4,1,"#ffffff");R(x-2,top,w+4,1,C.snowSh);
  const r=rng(o.seed||7);for(let xx=x+1;xx<x+w-4;xx+=5+Math.floor(r()*6)){const d=2+Math.floor(r()*4);R(xx-1,top+1,5,d+1,C.ol);R(xx,top+1,3,d,C.snow);R(xx+2,top+1,1,d,C.snowSh)}
  const cols=["#ff3b3b","#3be07a",C.gold,"#4dc3ff"];for(let xx=x;xx<x+w;xx+=5){const li=(((xx-x)/5|0)%4),yy=top+4+Math.round(Math.sin((xx-x)/w*Math.PI*3)*1.5+1.5);P(xx,yy-1,C.ol);const on=(li+Math.floor(t/10))%3!==0;R(xx,yy,2,2,on?cols[li]:shade(cols[li],.45))}};
 g.smoke=(x,y,t)=>{for(let i=0;i<5;i++){const p=((t*.4+i*8)%40)/40;ctx.globalAlpha=(1-p)*.7;circ(x+Math.sin(p*6+i)*3,y-p*30*k,Math.round(2+p*5),C.smoke)}ctx.globalAlpha=1};

 g.sleigh=(x,y,col,t,o={})=>{x=Math.round(x);y=Math.round(y);const ph=o.ph||0;
  const dk=shade(col,.68),lt=mix(col,"#ffffff",.35),O=C.ol,gold=C.gold;
  const tl=o.boost?28:16;for(let i=1;i<tl;i++){ctx.globalAlpha=1-i/tl;R(x-i*3,y+24+Math.round(Math.sin((t+i*3)/3)*1.5),2,2,o.trail?o.trail[i%o.trail.length]:i%2?col:gold)}ctx.globalAlpha=1;
  const dx=x+46,dy=y+6,gp=Math.floor(t/(o.boost?4:7)+ph)%2;
  // smooth gallop: each leg swings on a sine with a bending knee (front legs tuck back, hind legs kick)
  const gph=(t+ph*9)*(o.boost?.34:.2);
  const seg=(x0,y0,x1,y1,w,c)=>{const n=Math.max(1,Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0))));for(let i=0;i<=n;i++){const u=i/n;R(Math.round(x0+(x1-x0)*u-(w-1)/2),Math.round(y0+(y1-y0)*u),w,w,c)}};
  const limb=(hx,hy,a,b,w,front,off,c)=>{const sv=Math.sin(gph+off);
   const th=front?.35+.6*sv:-.4+.55*sv,bend=front?-(.25+1.1*Math.max(0,sv)):.2+.8*Math.max(0,sv);
   const kx=hx+Math.sin(th)*a,ky=hy+Math.cos(th)*a,fx=kx+Math.sin(th+bend)*b,fy=ky+Math.cos(th+bend)*b;
   seg(hx,hy,kx,ky,w+2,O);seg(kx,ky,fx,fy,w+2,O);seg(hx,hy,kx,ky,w,c);seg(kx,ky,fx,fy,w,c);R(Math.round(fx-(w-1)/2),Math.round(fy)+w-1,w,1,O)};
  const legs4=(hind,front,hy,a,b,w,cFar,cNear)=>{limb(hind[0],hy,a,b,w,false,Math.PI+.7,cFar);limb(front[0],hy,a,b,w,true,.7,cFar);limb(hind[1],hy,a,b,w,false,Math.PI,cNear);limb(front[1],hy,a,b,w,true,0,cNear)};
  const ch=o.char||0;
  if(ch===0){ // classic reindeer
  legs4([dx+4,dx+7],[dx+15,dx+18],dy+13,4,4,2,C.deerDk,C.deer);
  grp([{e:[dx+11,dy+10,10,5],c:C.deer},{e:[dx+1,dy+7,2,2],c:mix(C.deer,"#ffffff",.6)},{r:[dx+17,dy+1,5,9],c:C.deer},{e:[dx+23,dy+1,5,4],c:C.deer},{e:[dx+28,dy+3,3,2],c:mix(C.deer,"#ffffff",.25)},{e:[dx+19,dy-3,2,1],c:C.deer}]);
  R(dx+4,dy+12,14,2,mix(C.deer,"#ffffff",.4));R(dx+3,dy+6,15,1,mix(C.deer,"#ffffff",.25));
  [[0,0],[0,-1],[-1,-2],[-1,-3],[-2,-4],[-2,-5],[-3,-6],[0,-4],[1,-5],[1,-6],[-1,-6],[-4,-6]].forEach(([a,b])=>{P(dx+21+a,dy-3+b,C.deerDk);P(dx+25+a,dy-3+b,C.deerDk)});
  R(dx+24,dy,1,2,O);P(dx+25,dy,"#ffffff");P(dx+22,dy+3,"#ff9fae");
  ocirc(dx+31,dy+2,2,C.nose);P(dx+30,dy+1,"#ffffff");if(S.night){ctx.globalAlpha=.3;circ(dx+31,dy+2,5,C.nose);ctx.globalAlpha=1}
  R(dx+4,dy+7,13,2,col);R(dx+4,dy+7,13,1,lt);ocirc(dx+16,dy+11,1,gold);
  } else if(ch===1){ // a pair of corgis
   const cg="#e8963c",cwh="#fff4e6";
   [[dx+1,dy+12,0],[dx+18,dy+8,1]].forEach(([cx,cy,j])=>{const sv=Math.sin(gph*1.6+j*2.1);seg(cx+3,cy+4,cx+3-sv*2,cy+7,4,O);seg(cx+9,cy+4,cx+9+sv*2,cy+7,4,O);seg(cx+3,cy+4,cx+3-sv*2,cy+7,2,cg);seg(cx+9,cy+4,cx+9+sv*2,cy+7,2,cg);
    grp([{e:[cx+6,cy+2,6,3],c:cg},{e:[cx+13,cy-1,3,3],c:cg},{r:[cx+11,cy-6,2,3],c:cg},{r:[cx+14,cy-6,2,3],c:cg},{e:[cx-1,cy,2,2],c:cwh}]);
    R(cx+3,cy+3,7,2,cwh);ell(cx+15,cy,2,1,cwh);P(cx+17,cy-1,O);P(cx+14,cy-2,O);P(cx+12,cy-5,"#ffb0a0");P(cx+15,cy-5,"#ffb0a0");R(cx+3,cy+1,6,1,col);if(gp===j)R(cx+15,cy+1,1,2,"#ff7a9a")});
   line(dx+4,dy+12,dx+21,dy+9,O);
  } else if(ch===2){ // snorkelling dolphin
   const dg="#6aa8d8",dl="#d6ecff",b=Math.round(Math.sin(gph*.8)*1.4);
   grp([{e:[dx+13,dy+10+b,11,4],c:dg},{e:[dx+26,dy+10+b,4,2],c:dg},{r:[dx+11,dy+3+b,4,4],c:dg},{e:[dx+1,dy+8-b,3,2],c:dg},{e:[dx+1,dy+13+b,3,2],c:dg}]);
   R(dx+5,dy+12+b,17,2,dl);P(dx+22,dy+8+b,O);
   grp([{r:[dx+19,dy+6+b,6,3],c:"#2a2a2a"}]);R(dx+20,dy+7+b,4,1,"#7fd4ff");grp([{r:[dx+18,dy-2+b,2,8],c:"#ffd23c"}]);R(dx+17,dy-3+b,4,2,"#ff5e6a");
   if(t%30<15){ocirc(dx+20,dy-7+b-(t%15)/3,1,"#cfefff")}
   R(dx+5,dy+7+b,12,2,col);
  } else { // giant, unbothered moose
   const mo="#7a4a2a",ml="#9a6a42",an="#d9b27a",mdk=shade(mo,.75);
   legs4([dx+4,dx+9],[dx+18,dx+23],dy+12,5,5,3,mdk,mo);
   grp([{e:[dx+13,dy+8,13,7],c:mo},{r:[dx+22,dy-2,6,10],c:mo},{e:[dx+30,dy+1,6,4],c:mo},{e:[dx+35,dy+3,3,3],c:ml},{r:[dx+26,dy+5,3,5],c:mo}]);
   R(dx+3,dy+3,18,2,ml);R(dx+5,dy+13,16,2,shade(mo,.8));
   grp([{r:[dx+18,dy-9,9,3],c:an},{r:[dx+30,dy-9,9,3],c:an},{r:[dx+26,dy-7,5,2],c:an}]);[0,3,6].forEach(a=>{grp([{r:[dx+18+a,dy-12,2,3],c:an},{r:[dx+31+a,dy-12,2,3],c:an}])});
   R(dx+28,dy-1,4,1,O);R(dx+28,dy-2,4,1,shade(mo,.7));P(dx+37,dy+3,O);
   R(dx+4,dy+5,16,2,col);R(dx+4,dy+5,16,1,lt);
  }
  const n=o.sack||0,sr=Math.round(4+Math.min(n,8)*1.1);
  if(n>=6&&t%24<16){const dd=(t%24)/4|0;R(dx+20,dy-3+dd,1,2,"#7fd4ff");R(dx+16,dy+1+dd,1,2,"#7fd4ff")}
  if(n>0){grp([{r:[x+3,y+12-sr,8,8],c:o.pc1||"#3fbf6a"}]);R(x+6,y+13-sr,2,6,gold)}
  if(n>3){grp([{r:[x+12,y+10-sr,7,9],c:o.pc2||"#4aa3ff"}]);R(x+15,y+11-sr,2,7,gold)}
  grp([{e:[x+10,y+15,sr+3,sr+1],c:C.sack}]);ell(x+13,y+18,Math.max(2,sr-1),Math.max(2,sr-2),shade(C.sack,.82));R(x+5,y+15-sr,2,2,mix(C.sack,"#ffffff",.35));R(x+8,y+17,4,3,shade(C.sack,.65));
  const tiny=ch===3,so=tiny?4:0;
  const body=[{e:[x+28,y+16+so/2,tiny?5:7,tiny?5:7],c:col},{e:[x+34,y+15+so/2,4,2],c:col},{e:[x+38,y+15+so/2,2,2],c:"#2e8b57"}];
  const head=[{e:[x+29,y+6+so,tiny?4:5,tiny?4:5],c:ch===2?"#e0a878":C.skin}];
  if(ch!==1)head.push({e:[x+30,y+11+so,tiny?4:5,tiny?3:4],c:C.beard});
  if(ch===1)head.push({e:[x+24,y-1,4,3],c:"#d8d8e2"},{e:[x+28,y+3,6,3],c:"#d8d8e2"},{e:[x+28,y+13,8,3],c:"#b06ad0"});
  else head.push({r:[x+23,y-2+so,tiny?9:11,4],c:col},{e:[x+21,y+so,3,2],c:col},{e:[x+18,y+1+so,2,2],c:"#ffffff"},{r:[x+23,y+1+so,tiny?10:12,3],c:"#ffffff"});
  grp(body.concat(head));
  ell(x+31,y+18+so/2,tiny?2:3,tiny?3:4,dk);
  if(ch===1){R(x+27,y+5,4,3,O);R(x+28,y+6,2,1,"#cfefff");R(x+31,y+5,4,3,O);R(x+32,y+6,2,1,"#cfefff");R(x+30,y+10,3,1,O);P(x+34,y+8,"#ff8fa0");R(x+22,y-2,3,1,"#ffffff");R(x+26,y+12,6,1,"#d89af0")}
  else{R(x+24,y-1+so,tiny?7:9,1,lt);R(x+23,y+3+so,tiny?10:12,1,mix(C.beard,C.snowSh,.6));
   if(o.stun){R(x+30,y+5+so,1,1,O);R(x+32,y+5+so,1,1,O);P(x+31,y+6+so,O);P(x+30,y+7+so,O);P(x+32,y+7+so,O)}
   else if(ch===2){R(x+27,y+4+so,8,2,O);P(x+28,y+4+so,"#5ab0ff");P(x+32,y+4+so,"#5ab0ff")}
   else R(x+31,y+5+so,1,2,O);
   P(x+32,y+8+so,"#ff8fa0");P(x+33,y+7+so,"#f19a8a");R(x+29,y+9+so,tiny?4:5,1,mix(C.beard,C.snowSh,.5));
   if(ch===2){P(x+27,y+13,"#ff5e8a");P(x+30,y+14,"#ffd23c");P(x+33,y+13,"#5aff8a");P(x+29,y+12,"#ff9a2e")}}
  const sl=o.sl||"classic",bc=sl==="ginger"?"#b8733a":sl==="armour"?"#8a93a6":col,bl=mix(bc,"#ffffff",.35),bd=shade(bc,.68),trim=sl==="ginger"?bc:sl==="armour"?"#5a6274":gold;
  if(sl==="cargo"){grp([{r:[x-10,y+13,11,16],c:"#a0703a"},{r:[x-7,y+6,8,8],c:"#c08a4a"}]);R(x-9,y+18,9,1,"#6e4a24");R(x-9,y+23,9,1,"#6e4a24");R(x-6,y+9,6,1,"#6e4a24");R(x-4,y+13,1,16,C.gold)}
  if(sl==="rocket"){const fl=2+(t%4);ell(x-7-fl,y+23,4+fl,2,"#ffd23c");ell(x-5-(fl>>1),y+23,2+(fl>>1),1,"#ff5e2a");grp([{r:[x-3,y+19,4,8],c:"#9aa3b5"},{r:[x+1,y+9,4,7],c:bd}])}
  grp([{r:[x+1,y+15,7,14],c:bc},{r:[x+1,y+21,40,9],c:bc},{e:[x+42,y+20,3,5],c:bc}]);
  R(x+2,y+16,5,1,bl);R(x+2,y+22,38,1,bl);R(x+2,y+27,39,2,bd);R(x+2,y+24,39,2,trim);
  if(sl==="ginger"){for(let i=0;i<39;i++)P(x+2+i,y+24+((i>>1)&1),"#ffffff");[[9,"#ff5e8a"],[20,"#5aff8a"],[31,"#4dc3ff"]].forEach(([a,c])=>ocirc(x+a,y+21,1,c))}
  else if(sl==="armour"){for(let i=x+4;i<x+40;i+=6){P(i,y+23,"#e8ecf5");P(i,y+28,"#e8ecf5")}grp([{r:[x+41,y+22,5,7],c:"#6a7386"}])}
  else for(let i=x+4;i<x+40;i+=5)P(i,y+24,bd);
  P(x+42,y+19,bd);P(x+43,y+20,bd);P(x+42,y+21,trim);
  grp([{r:[x+3,y+32,40,2],c:gold},{r:[x+8,y+30,2,2],c:gold},{r:[x+33,y+30,2,2],c:gold},{r:[x+43,y+28,2,6],c:gold}]);R(x+3,y+32,40,1,mix(gold,"#ffffff",.5));
  line(x+39,y+15,dx+5,dy+8,O);
  if(o.you){const ax=x+28,ay=y-14+Math.round(Math.sin(t/8)*1.5);R(ax-3,ay,7,1,O);R(ax-2,ay+1,5,1,O);P(ax,ay+2,O);R(ax-2,ay,5,1,"#ffffff");R(ax-1,ay+1,3,1,"#ffffff")}
  if(o.stun){for(let i=0;i<3;i++){const a=t/6+i*2.1;R(x+28+Math.cos(a)*10,y-6+Math.sin(a)*3,2,2,gold)}}
  if(o.shield){ctx.globalAlpha=.35+.15*Math.sin(t/5);ctx.strokeStyle="#ffe7a8";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x+38,y+15,44,25,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1}
 };
 g.present=(x,y,col)=>{x=Math.round(x);y=Math.round(y);OR(x,y,13,13,col);R(x+5,y+1,3,11,C.gold);R(x+1,y+5,11,3,C.gold);R(x+2,y+2,4,1,mix(col,"#ffffff",.4));ocirc(x+4,y-2,2,C.gold);ocirc(x+9,y-2,2,C.gold)};
 g.sparkle=(x,y,p,c=C.gold)=>{const s=3+p*10;[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]].forEach(([a,b],i)=>R(x+a*s,y+b*s,2,2,i%2?c:"#ffffff"))};
 g.goose=(x,y,t)=>{x=Math.round(x);y=Math.round(y);const up=Math.floor(t/6)%2;grp([{e:[x+5,y+2,5,2],c:"#f4f4f4"},{r:[x-4,y-2,2,3],c:"#3a3a3a"},{e:[x-5,y-3,2,2],c:"#3a3a3a"}]);R(x-10,y-3,3,1,"#ff9a2e");P(x-6,y-4,"#fff");R(x+1,y+3,7,1,"#cfcfcf");grp([{r:[x+3,up?y-4:y+4,4,4],c:"#dcdcdc"}]);R(x-6,y-6,4,1,C.ol)};
 g.kite=(x,y,t,col)=>{x=Math.round(x);y=Math.round(y+Math.sin(t/20)*3);for(let i=0;i<9;i++){R(x-i,y+i,i*2+1,1,C.ol);R(x-(17-i)+9-9,0,0,0,C.ol)}for(let i=0;i<9;i++)R(x-i,y+17-i,i*2+1,1,C.ol);for(let i=1;i<8;i++){R(x-i+1,y+i,i*2-1,1,col);R(x-i+1,y+17-i,i*2-1,1,mix(col,"#ffffff",.3))}R(x,y+1,1,15,C.ol);for(let i=0;i<10;i++)P(x+Math.sin(i/2+t/6)*3,y+18+i*2,i%3===0?C.gold:C.ol)};
 g.coal=(x,y)=>{ocirc(x,y,4,"#2b2b2b");P(x+1,y-3,"#ff7a2a");P(x-2,y,"#5a5a5a")};
 g.snowball=(x,y)=>{ocirc(x,y,3,"#ffffff");P(x+1,y+1,C.snowSh)};
 g.fruitcake=(x,y)=>{OR(x,y,14,9,"#8a4a24");R(x+1,y+1,12,2,"#ffffff");P(x+3,y+4,"#ff3b3b");P(x+8,y+5,"#3be07a");P(x+11,y+3,"#ff3b3b");P(x+5,y+6,"#3be07a")};
 g.itembox=(x,y,t,faded)=>{if(faded)ctx.globalAlpha=.22;const b=Math.round(Math.sin(t/12)*2),hue=["#ff5e6a","#ffcf4a","#4dc3ff","#7dff6a"][Math.floor(t/10)%4];OR(x,y+b,16,16,hue);R(x+1,y+1+b,14,2,mix(hue,"#ffffff",.5));R(x+1,y+13+b,14,2,shade(hue,.75));text("?",x+5,y+3+b,"#ffffff",2);ctx.globalAlpha=1};
 g.mistletoe=(cx,cy)=>{grp([{e:[cx-4,cy+1,4,2],c:"#3f9a54"},{e:[cx+4,cy+1,4,2],c:"#3f9a54"},{e:[cx,cy-2,2,4],c:"#3f9a54"}]);ocirc(cx-1,cy+4,1,"#ffffff");ocirc(cx+2,cy+4,1,"#ffffff");R(cx-3,cy-7,7,2,"#ff3b3b");R(cx,cy-5,1,3,"#ff3b3b")};
 g.krampus=(x,y,t)=>{x=Math.round(x);y=Math.round(y+Math.sin(t/5)*2);const fur="#3b2a2e",fl="#5a4046",l=Math.floor(t/5)%2?2:-2;
  grp([{r:[x+10+l,y+24,4,10],c:fur},{r:[x+22-l,y+24,4,10],c:fur},{e:[x+18,y+18,13,11],c:fur},{e:[x+5,y+14,4,3],c:fur},{e:[x+33,y+12,5,3],c:fur},{e:[x+29,y+5,9,8],c:fur}]);
  ell(x+18,y+20,8,6,fl);R(x+11+l,y+33,6,2,C.ol);R(x+21-l,y+33,6,2,C.ol);
  [[0,0],[1,-1],[2,-2],[2,-3],[3,-4],[3,-5],[2,-6],[1,-7]].forEach(([a,b])=>{R(x+23-a,y-2+b,2,2,"#e8d8b0");R(x+33+a,y-2+b,2,2,"#e8d8b0")});
  R(x+26,y+3,3,2,"#ffd23c");R(x+32,y+3,3,2,"#ffd23c");P(x+27,y+3,"#ff3b3b");P(x+33,y+3,"#ff3b3b");
  R(x+27,y+9,8,2,C.ol);R(x+30,y+10,3,7+Math.round(Math.sin(t/3)*2),"#ff4d6a");
  for(let i=0;i<6;i++)R(x+2+i*4,y+28+Math.round(Math.sin(t/4+i)*1.5),3,2,i%2?"#9a9aa8":"#cfcfdb");
  ctx.globalAlpha=.25;circ(x+30,y+4,12,"#ff3b3b");ctx.globalAlpha=1};
 g.itemIcon=(item,cx,cy,t)=>{
  if(item==="mistletoe"){g.mistletoe(cx,cy);return}
  if(item==="krampus"){const hx=cx,hy=cy+1;grp([{e:[hx,hy,7,6],c:"#3b2a2e"}]);R(hx-7,hy-9,2,5,"#e8d8b0");R(hx+6,hy-9,2,5,"#e8d8b0");R(hx-4,hy-2,2,2,"#ffd23c");R(hx+3,hy-2,2,2,"#ffd23c");R(hx-1,hy+3,3,4,"#ff4d6a");return}
  if(item==="coal")g.coal(cx,cy);
  else if(item==="snowball"){g.snowball(cx-5,cy+2);g.snowball(cx+4,cy+3);g.snowball(cx,cy-4)}
  else if(item==="turbo"){const pts=[[2,-8],[-3,0],[1,0],[-2,8],[4,-1],[0,-1],[3,-8]];for(let i=0;i<pts.length-1;i++)line(cx+pts[i][0],cy+pts[i][1],cx+pts[i+1][0],cy+pts[i+1][1],C.gold);R(cx-1,cy-3,3,5,C.gold)}
  else if(item==="cookie"){ocirc(cx,cy,7,"#c98a4a");P(cx-3,cy-2,"#4a2a14");P(cx+3,cy+1,"#4a2a14");P(cx,cy+4,"#4a2a14");P(cx+1,cy-4,"#4a2a14");R(cx-4,cy-6,4,1,"#e8b07a")}
  else if(item==="fruitcake")g.fruitcake(cx-7,cy-4)};
 return g;
}

