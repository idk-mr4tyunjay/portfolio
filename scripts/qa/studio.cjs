// Run against the local production preview; see scripts/qa/README.md.
const fs=require('fs');
const assert=require('node:assert/strict');
const WebSocket=require('next/dist/compiled/ws');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const out=process.env.STUDIO_QA_OUTPUT || require('path').join(require('os').tmpdir(),'studio-polish-qa');fs.mkdirSync(out,{recursive:true});
const target=await require('./incognito.cjs')();
fs.writeFileSync(out+'/final-target.json',JSON.stringify(target));
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let seq=0;const pending=new Map(),errors=[],consoleErrors=[],results=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')consoleErrors.push(m.params.args.map(a=>a.value||a.description).join(' '));};
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,m=>m.error?reject(m.error):resolve(m.result));ws.send(JSON.stringify({id,method,params}));});
const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const screenshot=async name=>{let r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(out+'/'+name+'.png',Buffer.from(r.data,'base64'));};
const nav=async path=>{await send('Page.navigate',{url:(process.env.STUDIO_BASE_URL || 'http://127.0.0.1:3001')+path});await sleep(1700);};
const size=async(width,height)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await sleep(150);};
await send('Page.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});await send('Page.bringToFront');await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.bufferWrites=0;for(const key of ['width','height']){const d=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,key);Object.defineProperty(HTMLCanvasElement.prototype,key,{...d,set(v){if(this[key]!==v)window.bufferWrites++;d.set.call(this,v)}})}`});
await size(1440,900);await nav('/');await sleep(2000);
const progress=async p=>{await evaluate(`(()=>{let j=document.getElementById('top');window.__lenis.scrollTo(${p}*(j.offsetHeight-j.firstElementChild.clientHeight),{immediate:true})})()`);await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');await sleep(100)};
for(const [width,height] of [[1440,900],[390,844],[320,568],[844,390],[568,320],[768,1024]]){
 await size(width,height);await progress(0);await sleep(150);
 const opening=await evaluate(`(()=>{let f=document.querySelector('[aria-label="An illustrated developer at a minimal workstation"]'),i=document.getElementById('hero-heading').parentElement,c=f.querySelector('[class*="sceneContent"]'),s=document.getElementById('top').firstElementChild;let v=f.style.clipPath.split('round')[0].match(/[\\d.]+/g).map(Number),[t,r,b,l]=[v[0],v[1]??v[0],v[2]??v[0],v[3]??v[1]??v[0]],ir=i.getBoundingClientRect(),cr=c.getBoundingClientRect();return{width:innerWidth,height:innerHeight,stageHeight:s.clientHeight,overflow:document.documentElement.scrollWidth>innerWidth,overlap:ir.right>l&&ir.bottom>t,canvasCoversCrop:cr.top<=t+1&&cr.bottom>=s.clientHeight-b-1,clip:[t,r,b,l]}})()`);
 results.push({name:'opening',...opening});assert.equal(opening.overflow,false);assert.equal(opening.overlap,false);assert.equal(opening.canvasCoversCrop,true);await screenshot('opening-'+width);
 let before=await evaluate('window.bufferWrites');for(let i=1;i<=15;i++)await progress(.23*i/15);let writes=await evaluate('window.bufferWrites')-before;assert.equal(writes,0);results.push({name:'buffer writes during expansion',width,writes});
 for(const p of [.33,.48,.7,.80,.87,.90,.92,.94,.97,.985,1,.94,.7,0]){
  await progress(p);
  if(width===390 && [.48,.7,.80,.87,.90,.92,.94,.97,1].includes(p))await screenshot('phone-'+p);
  if(p===1){let handoff=await evaluate(`(()=>{let j=document.getElementById('top'),w=document.getElementById('index');return{opacity:getComputedStyle(j.firstElementChild).opacity,pointerEvents:getComputedStyle(j).pointerEvents,workTop:w.getBoundingClientRect().top,ratio:-j.getBoundingClientRect().top/(j.offsetHeight-j.firstElementChild.clientHeight),scroll:scrollY,height:j.offsetHeight,stage:j.firstElementChild.clientHeight,style:j.firstElementChild.style.cssText}})()`);console.log(JSON.stringify({width,...handoff}));assert.equal(handoff.opacity,'0');assert.equal(handoff.pointerEvents,'none');assert.ok(Math.abs(handoff.workTop)<2);results.push({name:'handoff',width,...handoff})}
 }
}
await size(1440,900);await progress(0);
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await sleep(150);
const reduced=await evaluate('({canvas:!!document.querySelector(\"canvas\"),height:document.getElementById(\"top\").offsetHeight})');assert.equal(reduced.canvas,false);results.push({name:'reduced motion',...reduced});
await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Network.emulateNetworkConditions',{offline:false,latency:700,downloadThroughput:-1,uploadThroughput:-1});
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await sleep(150);
let loading=await evaluate(`({posterOpacity:getComputedStyle(document.querySelector('img[alt*="anonymous"]').closest('[class*=\"posterFrame\"]')).opacity,canvas:!!document.querySelector('canvas')})`);assert.equal(loading.posterOpacity,'1');results.push({name:'remount loading',...loading});
await sleep(3500);let loaded=await evaluate(`({posterOpacity:getComputedStyle(document.querySelector('img[alt*="anonymous"]').closest('[class*=\"posterFrame\"]')).opacity,canvas:!!document.querySelector('canvas')})`);assert.equal(loaded.posterOpacity,'0');assert.equal(loaded.canvas,true);results.push({name:'remount loaded',...loaded});
await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});await progress(.71);await evaluate(`document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()`);await sleep(350);
results.push({name:'context loss mid-scroll',state:await evaluate(`({canvas:!!document.querySelector('canvas'),workTop:document.getElementById('index').getBoundingClientRect().top,posterOpacity:getComputedStyle(document.querySelector('img[alt*="anonymous"]').closest('[class*=\"posterFrame\"]')).opacity})`)});
assert.ok(Math.abs(results.at(-1).state.workTop)<2);
await size(320,568);await send('Emulation.setScriptExecutionDisabled',{value:true});await nav('/');await screenshot('no-js-320');results.push({name:'no JavaScript',state:await evaluate(`({h1:document.querySelector('h1').innerText,canvas:!!document.querySelector('canvas'),workLinks:document.querySelectorAll('#index a').length,overflow:document.documentElement.scrollWidth>innerWidth})`)});
await send('Emulation.setScriptExecutionDisabled',{value:false});
assert.equal(errors.length,0,'Uncaught browser errors');assert.equal(consoleErrors.length,0,'Console errors');
fs.writeFileSync(out+'/checks.json',JSON.stringify({results,errors,consoleErrors},null,2));console.log(JSON.stringify({results,errors,consoleErrors},null,2));await send('Page.close');ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
