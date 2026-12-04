const fs=require('node:fs'),assert=require('node:assert/strict'),sharp=require('sharp'),WS=require('next/dist/compiled/ws');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
process.env.STUDIO_BROWSER_PORT ||= '9348';
const out=process.env.STUDIO_QA_OUTPUT||'/private/tmp/studio-window-qa-images';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const target=await require('./incognito.cjs')(),ws=new WS(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let id=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(m.error):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const capture=async name=>{const {data}=await send('Page.captureScreenshot',{format:'png'});const b=Buffer.from(data,'base64');fs.writeFileSync(`${out}/${name}.png`,b);return b;};
 const difference=async(a,b)=>{const x=await sharp(a).removeAlpha().raw().toBuffer(),y=await sharp(b).removeAlpha().raw().toBuffer();let count=0;for(let i=0;i<x.length;i+=3)if(Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2])>18)count++;return count;};
 try{
  await send('Page.enable');await send('Runtime.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.studioDraws=0;const p=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays']){const f=p[k];p[k]=function(...args){window.studioDraws++;return f.apply(this,args)}}`});
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:process.env.STUDIO_BASE_URL||'http://localhost:3002/'});
  for(let i=0;i<120;i++){await wait(250);if(await run(`(()=>{const p=document.querySelector('[class*="posterFrame"]');return !!p&&getComputedStyle(p).opacity==='0'})()`))break;}
  await run("document.querySelector('nextjs-portal')?.remove()");
  await wait(1000);const a=await capture('window-a');await wait(3000);const b=await capture('window-b');const movingPixels=await difference(a,b);
  console.log(JSON.stringify({incognito:target.incognito,movingPixels,errors,out}));
  assert.ok(movingPixels>120,'The outside view should visibly move while the room and camera stay still');
  const stillCrop={left:850,top:450,width:400,height:300};
  assert.equal(await difference(await sharp(a).extract(stillCrop).png().toBuffer(),await sharp(b).extract(stillCrop).png().toBuffer()),0,'Desk and monitor remain still');
  await run(`window.__lenis.scrollTo((document.getElementById('top').offsetHeight-document.getElementById('top').firstElementChild.clientHeight)*.8,{immediate:true})`);await wait(1000);
  const draws=await run('window.studioDraws');await wait(700);assert.equal(await run('window.studioDraws'),draws,'Ambient rendering stops when the window leaves view');
  const bounds=()=>run(`(()=>{const r=document.querySelector('[class*="monitorPlane"]').getBoundingClientRect();return [r.left/innerWidth,r.top/innerHeight,r.width/innerWidth,r.height/innerHeight]})()`);
  const beforeResize=await bounds();
  await send('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});await wait(500);
  await run(`window.__lenis.resize();window.__lenis.scrollTo((document.getElementById('top').offsetHeight-document.getElementById('top').firstElementChild.clientHeight)*.8,{immediate:true})`);await wait(500);
  const afterResize=await bounds();
  const resizeError=Math.max(...afterResize.map((v,i)=>Math.abs(v-beforeResize[i])));console.log(JSON.stringify({resizeError}));
  assert.ok(resizeError<.005,'Monitor overlay follows same-aspect viewport resize');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await wait(700);assert.equal(await run("document.querySelectorAll('canvas').length"),0,'Reduced motion uses a static poster');
  assert.deepEqual(errors,[]);console.log('Window motion, stationary room, offscreen suspension, same-aspect resize and reduced motion passed.');
 } finally {await send('Page.close');ws.close();}
})().catch(e=>{console.error(e);process.exit(1)});
