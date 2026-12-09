import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {mkdir} from "node:fs/promises";
import path from "node:path";

const root=path.dirname(fileURLToPath(import.meta.url));
const fallback=path.join(process.env.USERPROFILE,".codex","skills","video-shotcraft","workbench");
const local=createRequire(import.meta.url);
const shared=createRequire(path.join(fallback,"package.json"));
let requireFrom=local;
try { local.resolve("@remotion/bundler"); } catch { requireFrom=shared; }
const {bundle}=requireFrom("@remotion/bundler");
const {renderMedia,renderStill,selectComposition}=requireFrom("@remotion/renderer");
const output=path.join(root,"out");
await mkdir(output,{recursive:true});
const serveUrl=await bundle({
  entryPoint:path.join(root,"src","entry.ts"),
  publicDir:path.join(root,"public"),
  webpackOverride:config=>({...config,resolve:{...config.resolve,modules:[path.join(fallback,"node_modules"),"node_modules"]}}),
});
const browserExecutable="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const still=process.argv.includes("--still");
const only=process.argv.find(arg=>["Landscape","Portrait"].includes(arg));
for(const id of only?[only]:["Landscape","Portrait"]){
  const options={serveUrl,browserExecutable,chromiumOptions:{disableWebSecurity:false}};
  const composition=await selectComposition({...options,id});
  for(const frame of [0,59,140,228,328,441,491,565]){
    if(still) await renderStill({...options,composition,frame,imageFormat:"jpeg",scale:0.4,output:path.join(output,id+"-"+frame+".jpg")});
  }
  if(!still) {
    let last=-1;
    await renderMedia({...options,composition,codec:"h264",pixelFormat:"yuv420p",imageFormat:"jpeg",muted:true,
      crf:17,concurrency:3,outputLocation:path.join(output,"sleigh-race-crazygames-"+id.toLowerCase()+".mp4"),
      onProgress:({progress})=>{const step=Math.floor(progress*5);if(step!==last){console.log(id,step*20+"%");last=step;}}
    });
  }
}

