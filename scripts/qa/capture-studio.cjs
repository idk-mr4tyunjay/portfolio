// Capture the composed WebGL and DOM screen at progress0 in Incognito.
const fs = require('fs');
const WebSocket = require('next/dist/compiled/ws');
const wait = ms => new Promise(r=>setTimeout(r,ms));
(async()=>{
 const target = await require('./incognito.cjs')();
 const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
 let id=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const k=++id;pending.set(k,m=>m.error?reject(m.error):resolve(m.result));ws.send(JSON.stringify({id:k,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});await send('Emulation.setDeviceMetricsOverride',{width:Number(process.argv[2]||1600),height:Number(process.argv[3]||1200),deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:process.env.STUDIO_BASE_URL || 'http://localhost:3001/'});await wait(10000);await run('document.fonts.ready');await wait(800);
 const out=process.env.STUDIO_QA_OUTPUT || require('path').join(require('os').tmpdir(),'studio-polish-qa');fs.mkdirSync(out,{recursive:true});
 await run(`(()=>{
  document.querySelector('header').style.visibility='hidden';
  document.querySelector('[class*="intro"]').style.visibility='hidden';
  document.querySelector('[class*="cue"]').style.visibility='hidden';
  document.querySelector('[aria-label="An illustrated developer at a minimal workstation"]').style.clipPath='none';
  document.querySelector('[class*="sceneContent"]').style.transform='none';
  document.querySelector('nextjs-portal')?.remove();
 })()`);
 await wait(200);
 await send('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width:Number(process.argv[2]||1600),height:Number(process.argv[3]||1200),scale:1}}).then(x=>fs.writeFileSync(out+'/scene-'+(process.argv[4]||'desktop')+'.png',Buffer.from(x.data,'base64')));
 console.log(JSON.stringify({incognito:target.incognito,errors}));
 await send('Page.close');
 ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
