const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('next/dist/compiled/ws');
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
process.env.STUDIO_BROWSER_PORT ||= '9346';
const out = process.env.ALPINE_QA_OUTPUT || '/private/tmp/alpine-qa';
fs.mkdirSync(out,{recursive:true});
(async () => {
  const target = await require('./incognito.cjs')();
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen=r);
  let id=0; const pending=new Map(), errors=[];
  ws.onmessage=e=>{ const m=JSON.parse(e.data); if(m.id) {pending.get(m.id)?.(m);pending.delete(m.id);} else if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(x=>x.value||x.description).join(' ')); };
  const send=(method,params={})=>new Promise((resolve,reject)=>{const k=++id;pending.set(k,m=>m.error?reject(m.error):resolve(m.result));ws.send(JSON.stringify({id:k,method,params}));});
  const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const capture=async name=>{await wait(800);const {data}=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));};
  await send('Runtime.enable');await send('Page.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  const width=Number(process.argv[2] || 1440),height=Number(process.argv[3] || 900);
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600});
  await send('Page.navigate',{url:process.env.ALPINE_BASE_URL || 'http://localhost:3002/'});
  for(let attempt=0;attempt<60;attempt++){await wait(500);if(await run("document.querySelector('[data-scene]')?.dataset.scene === 'ready'"))break;}
  await run('document.fonts.ready'); await run("document.querySelector('nextjs-portal')?.remove()");
  const measure=()=>run(`({scene:document.querySelector('[data-scene]')?.dataset.scene,phase:document.querySelector('[data-phase]')?.dataset.phase,overflow:document.documentElement.scrollWidth>innerWidth,canvases:document.querySelectorAll('canvas').length,scroll:scrollY,hero:document.getElementById('top').offsetHeight,contact:document.getElementById('contact').offsetHeight})`);
  const start=await measure(); await capture(width+'-opening');
  await run(`window.__lenis?.scrollTo((document.getElementById('top').offsetHeight-innerHeight)*.55,{immediate:true})`);await capture(width+'-descent');
  await run(`window.__lenis?.scrollTo('#index',{immediate:true})`);await capture(width+'-work');
  await run(`window.__lenis?.scrollTo(document.documentElement.scrollHeight,{immediate:true})`);await capture(width+'-landing');
  if(process.argv[4]==='poster'){
    await run("document.querySelector('footer').style.visibility='hidden'");
    const offset=await run('scrollY');
    const r=await send('Page.captureScreenshot',{format:'webp',quality:86,captureBeyondViewport:false,clip:{x:0,y:offset+height*.64,width,height:height*.36,scale:1}});
    fs.writeFileSync('public/alpine/meadow-poster.webp',Buffer.from(r.data,'base64'));
    await run("document.querySelector('footer').style.visibility=''");
  }
  const end=await measure();
  await run(`window.__lenis?.scrollTo(0,{immediate:true})`);await capture(width+'-reverse');
  console.log(JSON.stringify({incognito:target.incognito,start,end,errors,output:out}));
  await send('Page.close');ws.close();
  if(errors.length || start.overflow || start.scene!=='ready')process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
