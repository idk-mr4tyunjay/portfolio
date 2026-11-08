// Every review target belongs to an explicit off-the-record browser context.
const WebSocket = require('next/dist/compiled/ws');
module.exports = async function createIncognitoTarget() {
 const info = await (await fetch(`http://127.0.0.1:${process.env.STUDIO_BROWSER_PORT || 9344}/json/version`)).json();
 const ws = new WebSocket(info.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
 let id = 0; const pending = new Map();
 ws.onmessage = e => {const m = JSON.parse(e.data); if(m.id) {pending.get(m.id)?.(m); pending.delete(m.id);}};
 const send = (method, params={}) => new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(m.error):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
 const { browserContextId } = await send('Target.createBrowserContext', {disposeOnDetach:false});
 const { targetId } = await send('Target.createTarget',{url:'about:blank',browserContextId,newWindow:true});
 const { targetInfo } = await send('Target.getTargetInfo',{targetId});
 if(targetInfo.browserContextId !== browserContextId)throw Error('Incognito context verification failed');
 const targets = await (await fetch(`http://127.0.0.1:${process.env.STUDIO_BROWSER_PORT || 9344}/json/list`)).json();
 const target = targets.find(t=>t.id === targetId);
 ws.close(); return {...target,browserContextId,incognito:true};
};
