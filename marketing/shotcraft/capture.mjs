import {spawn} from "node:child_process";
import {mkdir, writeFile} from "node:fs/promises";

const base = "http://127.0.0.1:8877";
const debug = "http://127.0.0.1:9228";
const out = new URL("./public/takes/", import.meta.url);
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const server = spawn(process.execPath, ["server/server.js"], {env: {...process.env, PORT: "8877"}, stdio:"inherit"});
const edge = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", [
  "--headless", "--disable-gpu", "--no-first-run", "--disable-background-timer-throttling",
  "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  "--remote-debugging-port=9228", "--window-size=1280,900",
  "--user-data-dir=" + new URL("./edge-profile/", import.meta.url).pathname.slice(1), "about:blank"
], {stdio:"ignore"});

async function until(fn) {
  for (let i = 0; i < 150; i++) {
    try { const result = await fn(); if (result) return result; } catch {}
    await wait(150);
  }
  throw Error("Timed out waiting for " + fn);
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve,reject) => {
    socket.addEventListener("open", resolve, {once:true});
    socket.addEventListener("error", reject, {once:true});
  });
  let id = 0;
  const tasks = new Map();
  socket.addEventListener("message", ({data}) => {
    const reply = JSON.parse(data);
    if (!reply.id) return;
    const {resolve,reject} = tasks.get(reply.id);
    tasks.delete(reply.id);
    reply.error ? reject(Error(reply.error.message)) : resolve(reply.result);
  });
  return {
    close: () => socket.close(),
    send: (method,params = {},sessionId) => new Promise((resolve,reject) => {
      tasks.set(++id,{resolve,reject});
      socket.send(JSON.stringify({id,method,params,sessionId}));
    })
  };
}

const browsers = [];
try {
  await mkdir(out,{recursive:true});
  await until(async () => (await fetch(base + "/health")).ok);
  const browser = await connect((await until(async () => (await fetch(debug + "/json/version")).json())).webSocketDebuggerUrl);
  browsers.push(browser);
  const make = async (index) => {
    const {browserContextId} = await browser.send("Target.createBrowserContext");
    const {targetId} = await browser.send("Target.createTarget",{url:"about:blank",browserContextId});
    const {sessionId} = await browser.send("Target.attachToTarget",{targetId,flatten:true});
    const send = (m,p) => browser.send(m,p,sessionId);
    const evaluate = async (expression) => {
      const reply = await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if (reply.exceptionDetails) throw Error(reply.result.description);
      return reply.result.value;
    };
    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride",{width:1100,height:800,deviceScaleFactor:2,mobile:false});
    await send("Page.addScriptToEvaluateOnNewDocument",{source: `
      localStorage.setItem('sleigh-guest-name', ${JSON.stringify(["Jingle","Cocoa","Tinsel","Mittens"][index])});
      localStorage.setItem('sleigh-guest-id','capture-${index}');
      localStorage.setItem('sleigh-profile', JSON.stringify({
        tut:true, races:12, coins:950, char:${index === 0 ? 1 : index === 1 ? 0 : index},
        owned:{teams:['dasher','comet'],sleighs:['classic','rocket']},equip:{teams:'comet',sleighs:'rocket'}
      }));
      Element.prototype.requestFullscreen = async function() {};
    `});
    const goto = (url) => send("Page.navigate",{url});
    const click = (sel) => evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);
    const snapshot = async (name, selector, inset=0) => {
      const clip = await evaluate(`(async()=>{await document.fonts.ready;
        const el=document.querySelector(${JSON.stringify(selector)});
        el.scrollIntoView({block:'center'});
        await new Promise(r=>setTimeout(r,120));
        const b=el.getBoundingClientRect(), x=Math.max(0,b.left-${inset}), y=Math.max(0,b.top-${inset});
        return {x,y,width:Math.min(document.documentElement.clientWidth-x,b.width+${inset}*2),height:Math.min(document.documentElement.clientHeight-y,b.height+${inset}*2),scale:1};
      })()`);
      console.log("capturing",name,clip); const shot = await send("Page.captureScreenshot",{format:"png",clip,captureBeyondViewport:false});
      await writeFile(new URL(name+".png",out),Buffer.from(shot.data,"base64"));
    };
    return {goto,evaluate,click,snapshot};
  };
  const clients = await Promise.all([0,1,2,3].map(make));
  const [host,...guests] = clients;
  const game = base + "/?platform=local#day";
  await host.goto(game);
  await until(() => host.evaluate("document.querySelector('#friends')?.onclick && document.querySelector('#welcome').hidden ? true : false"));
  await host.click("#toshop");
  const rocket = '.item:has(canvas[data-prev="rocket"])';
  await host.snapshot("workshop-before",rocket,4);
  await host.click('button[data-a="up"][data-id="rocket"]');
  await host.snapshot("workshop-after",rocket,4);
  if (!await host.evaluate(`document.querySelector(${JSON.stringify(rocket)}).textContent.includes('Lv 2/3')`)) throw Error("Upgrade did not land");
  await host.evaluate("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  await host.click("#friends");
  const code = await until(() => host.evaluate("document.querySelector('.code')?.textContent"));
  await Promise.all(guests.map(c => c.goto(base + "/?platform=local&room="+code+"#day")));
  await until(() => host.evaluate("document.querySelectorAll('#lobbycard .slot.full').length === 4"));
  await host.evaluate("document.querySelector('#lobbycard [data-track=town]').click()");
  await host.snapshot("lobby",".slots",0);
  console.log("Four real relay clients joined the private room and Rocket Sled reached Lv 2");

  const recorder = `async (duration,ctrl=false) => {
    const c=window.stageCanvas || document.getElementById('c'), started=performance.now();
    const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;
    const ctx=copy.getContext('2d');
    const stream=copy.captureStream(30);
    const rec=new MediaRecorder(stream,{mimeType:'video/mp4;codecs=avc1.42001f',videoBitsPerSecond:2500000});
    const chunks=[];
    const end=new Promise(resolve=>rec.onstop=resolve);
    rec.ondataavailable=e=>chunks.push(e.data);
    rec.start();
    window.captureEvents=[]; window.captureStart=started;
    const key=(key,down)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key}));
    let last=-1;
    await new Promise(resolve=>{
      const frame=(now)=>{
        const t=(now-started)/1000;
        ctx.drawImage(c,0,0);
        if(ctrl){
          key('d',true);
          key('s',t>3.0&&t<3.45 || t>5.1&&t<5.4);
          key('w',t>6.2&&t<6.6);
          if(Math.floor(t*4)!==last){
            last=Math.floor(t*4);
            for(const k of [' ','e','x']){key(k,true);key(k,false)}
          }
        }
        if(t<duration) requestAnimationFrame(frame);else resolve();
      };requestAnimationFrame(frame);
    });
    rec.stop(); await end;

    stream.getTracks().forEach(t=>t.stop());
    const encoded=await new Promise(resolve=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(new Blob(chunks,{type:'video/mp4'}));
    });
    return {encoded,events:window.captureEvents};
  }`;
  const save = async (name,recording) => {
    const {encoded,events} = await recording;
    await writeFile(new URL(name+".mp4",out),Buffer.from(encoded,"base64"));
    await writeFile(new URL(name+".json",out),JSON.stringify(events,null,2));
    console.log(name,events.slice(0,30));
  };
  await host.click("#lb-start");
  await until(() => host.evaluate("document.body.dataset.screen === 'race'"));
  await Promise.all(guests.map((g,i) => g.evaluate(`
    (()=>{let n=0;const tick=()=>{const key=(k,type)=>dispatchEvent(new KeyboardEvent(type,{key:k}));
      key('d','keydown');
      if(n<${i*6} || n>${40+i*8}&&n<${54+i*8})key('s','keydown');else key('s','keyup');
      for(const k of [' ','e','x']){key(k,'keydown');key(k,'keyup')}
      if(n++<140)setTimeout(tick,100);
    };tick();return true;})()`)));
  await save("friends",host.evaluate(`(${recorder})(12,true)`));

  const staged = async (name,biome,theme,seed,length) => {
    await host.evaluate(`(async()=>{
      const game=window.stageGame ||= await (async()=>{
        let source=await (await fetch('/src/game/game.js')).text();
        source=source.replaceAll('from "../','from "/src/').replaceAll('from "./','from "/src/game/');
        source=source.replace('function useItem(r){const it=r.item;if(!it)return;',
          'function useItem(r){const it=r.item;if(!it)return;if(r.isPlayer)window.markCapture(it,r);');
        source=source.replace('o.delivered++;','o.delivered++;if(o.isPlayer)window.markCapture("deliver",o);');
        source=source.replace('if(inp.jingle&&r.meter>=1){','if(inp.jingle&&r.meter>=1){if(r.isPlayer)window.markCapture("jingle",r);');
        window.markCapture=(name,r)=>window.captureEvents?.push({name,at:(performance.now()-window.captureStart)/1000,y:r.y});
        source=source.replaceAll('from "/src/', 'from "'+location.origin+'/src/');
        const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        try{
          const module=await import(url);
          window.stageCanvas=document.createElement('canvas');
          window.stageCanvas.width=480;window.stageCanvas.height=270;
          module.initGame(window.stageCanvas,{});
          return module;
        }finally{URL.revokeObjectURL(url)}
      })();
      const gear={team:'comet',sleigh:'rocket',tl:2,sl:2};
      game.startMatch({seed:${seed},theme:'${theme}',biome:'${biome}',online:false,trailer:true,myPeer:'me',hostPeer:'me',order:[2,0,1,3],
        lineup:['Jingle','Cocoa','Tinsel','Mittens'].map((name,i)=>({human:i===0,peer:i===0?'me':undefined,name,char:(i+1)%4,lo:i===0?gear:{team:'dasher',sleigh:'classic',tl:1,sl:1}}))
      });
    })()`);
    await save(name,host.evaluate(`(${recorder})(${length})`));
  };
  await staged("rooftops","town","day",42,37);
  await staged("night","lake","night",39,40);
} finally {
  browsers.forEach(b=>b.close());
  edge.kill(); server.kill();
}





