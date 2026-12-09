import React from "react";
import {AbsoluteFill, Composition, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";

const navy = "#17152c";
const white = "#f6f1ff";
const gold = "#ffcf4a";
const coral = "#ff5e6a";
const ice = "#b8e8f5";
const fps = 30;
export const total = 588;

export const shots = [
  {id:"cover", from:0, duration:18},
  {id:"launch", from:18, duration:78, take:"friends", offset:4.15, headline:"SANTA HAS|COMPETITION.", color:gold},
  {id:"friends", from:96, duration:85, headline:"BRING YOUR|FRIENDS", detail:"PRIVATE ROOMS  /  UP TO 4", color:ice},
  {id:"delivery", from:181, duration:98, take:"rooftops", offset:8.3, headline:"SPECIAL|DELIVERY!", detail:"DROP GIFTS DOWN CHIMNEYS", color:gold},
  {id:"items", from:279, duration:85, take:"night", offset:14.25, headline:"NAUGHTY LIST?|SEND COAL.", color:coral},
  {id:"workshop", from:364, duration:109, headline:"SOUP UP|YOUR SLEIGH", detail:"UPGRADE TEAMS & SLEIGHS", color:gold},
  {id:"boost", from:473, duration:63, take:"rooftops", offset:18.6, headline:"JINGLE|BOOST!", color:ice},
  {id:"end", from:536, duration:52},
];

export const font = <style>{`@font-face{font-family:Pixel;src:url("${staticFile("press-start.ttf")}") format("truetype");font-display:block}`}</style>;
const asset = (name:string) => staticFile("takes/" + name);
const easing = {extrapolateLeft:"clamp",extrapolateRight:"clamp"} as const;

type Shot = typeof shots[number];

function Snow({t}:{t:number}) {
  return <svg width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none" style={{position:"absolute",inset:0}}>
    {Array.from({length:42},(_,i)=>
      <rect key={i} x={(83*i+1000-(t*(1+i%3))%1000)%1000}
        y={(131*i+t*(1+i%4))%1000} width={i%4+1} height={i%4+1}
        fill={i%7===0 ? gold : white} opacity={0.16+(i%6)*0.07}/>)}
  </svg>;
}

export function Picture({id,take,offset=0}: Partial<Shot>) {
  const f = useCurrentFrame();
  const {width,height} = useVideoConfig();
  const portrait = width < height;
  const cover = staticFile(portrait?"cover-portrait.png":"cover-landscape.png");
  if(id==="cover" || id==="end"){
    const scale = id==="end"?interpolate(f,[0,14,20],[1.075,1.015,1.02],easing):1;
    return <AbsoluteFill style={{background:navy,overflow:"hidden"}}>
      <Img src={cover} style={{width,height,transform:`scale(${scale})`}}/>
      {id==="end" && <Snow t={f}/>}
    </AbsoluteFill>;
  }
  if(id==="friends" || id==="workshop"){
    const lobby = id==="friends";
    const clickFrame = 43;
    const switched = !lobby && f>=clickFrame;
    const entry = spring({fps,frame:f,config:{damping:17,mass:0.85}});
    const pulse = switched ? interpolate(f,[clickFrame,clickFrame+5,clickFrame+17],[1,1.04,1],easing):1;
    const boxWidth = width*(portrait?0.92:lobby?0.54:0.7);
    const workshopAsset = switched ? "workshop-after.png":"workshop-before.png";
    return <AbsoluteFill style={{background:lobby?"linear-gradient(142deg,#202950,#10122b)":"linear-gradient(138deg,#422039,#17152c)",overflow:"hidden"}}>
      <Snow t={f}/>
      <div style={{position:"absolute",top:portrait?"42%":lobby?"34%":"43%",left:(width-boxWidth)/2,width:boxWidth,
        opacity:interpolate(f,[0,7],[0,1],easing),transform:`translateY(${(1-entry)*70}px) scale(${pulse})`,
        border:`5px solid ${lobby?ice:switched?gold:coral}`,background:"#212345",
        boxShadow:`0 14px 0 #090a20`,padding:portrait?13:18}}>
        <Img src={asset(lobby?"lobby.png":workshopAsset)} style={{display:"block",width:"100%",height:"auto"}}/>
      </div>
      {!lobby && <div style={{position:"absolute",left:0,right:0,top:portrait?"62%":"69%",textAlign:"center",
        color:switched?gold:white,fontFamily:"Pixel",fontSize:portrait?37:42,
        textShadow:"0 7px #0d0f22",transform:`scale(${pulse})`}}>
        {switched?"LEVEL 2!":"ROCKET SLED"}
      </div>}
    </AbsoluteFill>;
  }

  const zoom = id==="delivery" ? interpolate(f,[0,14,89],[1,1.1,1.15],easing):id==="boost"?1.045:1.015;
  const viewWidth = Math.ceil(height*480/270);
  const portraitCrops = {launch:132, delivery:131, items:126, boost:110};
  const shift = portrait ? (viewWidth / 480)*(portraitCrops[id as keyof typeof portraitCrops] ?? 110) : (viewWidth-width)/2;
  return <AbsoluteFill style={{overflow:"hidden",background:navy}}>
    <div style={{position:"absolute",left:-shift,top:0,width:viewWidth,height,transformOrigin:portrait?"32% 54%":"40% 58%",transform:`scale(${zoom})`}}>
      <OffthreadVideo muted src={asset(take+".mp4")} trimBefore={Math.round(offset*fps)}
        style={{width:"100%",height:"100%",objectFit:"fill",imageRendering:"pixelated"}}/>
    </div>
    <AbsoluteFill style={{background:"linear-gradient(180deg,#161327b0 0%,#16132720 26%,transparent 44%,transparent 73%,#14122450 100%)"}}/>
  </AbsoluteFill>;
}

export function Caption({id,headline="",detail="",color=gold,size=1}:Partial<Shot>&{size?:number}){
  const frame = useCurrentFrame();
  const {width,height} = useVideoConfig();
  const p = width < height;
  const lobby = id==="friends" || id==="workshop";
  const from = id==="launch"?12:5;
  const lines = headline.split("|");
  return <AbsoluteFill style={{pointerEvents:"none",paddingTop:Math.round(height*(lobby?(p?0.19:0.095):(p?0.11:0.09))),textAlign:"center"}}>
    {font}
    {lines.map((line,i)=>{
      const local=frame-from-i*4;
      const s=spring({fps,frame:local,config:{damping:15,mass:0.55}});
      const px=Math.min(p?84:82,width*0.87/Math.max(...lines.map(l=>l.length)))*size;
      return <div key={line} style={{fontFamily:"Pixel",fontSize:px,lineHeight:1.37,color:i===lines.length-1?color:white,
        letterSpacing:"-0.035em",paintOrder:"stroke fill",WebkitTextStroke:`${px*0.22}px ${navy}`,textShadow:`0 ${px*0.13}px ${navy}`,
        opacity:interpolate(local,[0,3],[0,1],easing),transform:`translateY(${(1-s)*27}px) scale(${0.84+s*0.16})`}}>
        {line}
      </div>;
    })}
    {detail && <div style={{alignSelf:"center",marginTop:p?23:14,background:navy,borderBottom:`4px solid ${color}`,
      color:white,padding:p?"13px 20px":"10px 17px",fontFamily:"Arial, sans-serif",fontWeight:900,letterSpacing:"0.115em",
      fontSize:p?34:26,opacity:interpolate(frame,[from+11,from+19],[0,1],easing)}}>
      {detail}
    </div>}
  </AbsoluteFill>;
}

export function Wipe({color=coral}:{color?:string}){
  const f=useCurrentFrame();
  const left=interpolate(f,[0,4,10],[-120,-16,113],easing);
  return <AbsoluteFill style={{overflow:"hidden",pointerEvents:"none"}}>
    <div style={{position:"absolute",width:"25%",height:"130%",left:left+"%",top:"-15%",background:color,transform:"skewX(-18deg)",boxShadow:"-13px 0 #ffcf4a"}}/>
  </AbsoluteFill>;
}

export const transitions=[{id:"upgrade-wipe",from:360,duration:11,color:coral}];

export function Preview(){
  return <AbsoluteFill style={{background:navy}}>
    {shots.map(s=><Sequence key={s.id} from={s.from} durationInFrames={s.duration}><Picture {...s}/></Sequence>)}
    {shots.filter(s=>s.headline).map(s=><Sequence key={s.id} from={s.from} durationInFrames={s.duration}><Caption {...s}/></Sequence>)}
    {transitions.map(s=><Sequence key={s.id} from={s.from} durationInFrames={s.duration}><Wipe color={s.color}/></Sequence>)}
  </AbsoluteFill>;
}

export const Root=()=> <>
  <Composition id="Landscape" component={Preview} fps={fps} width={1920} height={1080} durationInFrames={total}/>
  <Composition id="Portrait" component={Preview} fps={fps} width={1080} height={1620} durationInFrames={total}/>
</>;





