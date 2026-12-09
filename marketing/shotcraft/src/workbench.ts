import {Caption, Picture, Preview, Wipe, shots, total, transitions} from "./index";
export const WORKBENCH = {
  name:"Sleigh Race · CrazyGames",
  fps:30,width:1920,height:1080,total,background:"#17152c",
  shots:shots.map(s=>({id:s.id,label:s.id,from:s.from,duration:s.duration,component:Picture,props:s})),
  transitions:transitions.map(s=>({...s,label:"Coral wipe",component:Wipe,props:{color:s.color}})),
  captions:shots.filter(s=>s.headline).map(s=>({
    id:s.id+"-caption",label:s.headline,from:s.from,duration:s.duration,component:Caption,props:s,
    schema:[
      {type:"text",key:"headline",label:"Headline (| adds a line break)",default:s.headline},
      {type:"text",key:"detail",label:"Subheading",default:s.detail || ""},
      {type:"color",key:"color",label:"Accent",default:s.color},
      {type:"number",key:"size",label:"Type scale",min:0.5,max:1.15,step:0.05,default:1},
    ],
  })),
  order:["captions","transitions"],
  original:Preview,
};
