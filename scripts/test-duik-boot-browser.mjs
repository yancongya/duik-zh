// Browser acceptance of the generated landing. Run after npm run landing:publish.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
const root=resolve('public'), delay=ms=>new Promise(r=>setTimeout(r,ms));
const remaps=new Map(JSON.parse(await readFile('components/brand/media-rewrites.json')).map(x=>[x.source,x.destination]));
const mimes={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.jpg':'image/jpeg'};
let events=[],mode='slow';
const instrumentation=`(()=>{
    const define=customElements.define.bind(customElements),fetchAsset=window.fetch.bind(window);
    let mountingHero=false;
    window.__heroManifestFallbacks=0;
    customElements.define=function(name,ctor,...rest){
      if(name==='character-rig'){
        const mount=ctor.prototype._mount;
        ctor.prototype._mount=function(...args){
          const old=mountingHero;mountingHero=this.hasAttribute('data-duik-hero-preload');
          try{return mount.apply(this,args);}finally{mountingHero=old;}
        };
      }
      return define(name,ctor,...rest);
    };
    window.fetch=function(url,...rest){
      if(mountingHero&&String(url).endsWith('/riglab-project/rig.json'))window.__heroManifestFallbacks++;
      return fetchAsset(url,...rest);
    };
  })()`;
const server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const slot=path.includes('HeroInputKP.');
  const lead=path==='/riglab-project/torso.png';
  events.push({path,phase:'start',time:Date.now()});
  if(mode==='slow'&&slot)await delay(3000);
  if(mode==='slow'&&lead)await delay(7500);
  if(mode==='error'&&lead){res.writeHead(503).end();return;}
  try{
    const target=resolve(root,'.'+(remaps.get(path)||(path==='/'?'/landing.html':path)));
    assert(target.startsWith(root+sep));
    const bytes=path==='/'?(await readFile(target,'utf8')).replace(/<head\b[^>]*>/,tag=>tag+'<script>'+instrumentation+'</script>'):await readFile(target);
    events.push({path,phase:'reply',time:Date.now()});
    res.writeHead(200,{'content-type':mimes[extname(target)]||'application/octet-stream','cache-control':'no-store'}).end(bytes);
  }catch{res.writeHead(404).end();}
});
await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done);});
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'duik-boot-browser-'));
const chrome=spawn(process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--disable-background-networking',
  '--enable-unsafe-swiftshader','--use-angle=swiftshader','--window-size=1360,900','about:blank',
],{stdio:['ignore','ignore','pipe']});
let ws,sequence=0;const pending=new Map();
try{
  const endpoint=await new Promise((done,fail)=>{
    let out='';const timer=setTimeout(()=>fail(Error('Chrome launch timeout')),15000);
    chrome.once('error',fail);
    chrome.stderr.on('data',data=>{out+=data;const m=out.match(/DevTools listening on (ws:\/\/\S+)/);if(m){clearTimeout(timer);done(m[1]);}});
  });
  const list=await(await fetch(new URL('/json/list',endpoint.replace(/^ws:/,'http:')))).json();
  ws=new WebSocket(list.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((done,fail)=>{ws.onopen=done;ws.onerror=fail;});
  ws.onmessage=event=>{const msg=JSON.parse(event.data);pending.get(msg.id)?.(msg);};
  function call(method,params={}){
    const id=++sequence;
    return new Promise((done,fail)=>{
      const timer=setTimeout(()=>{pending.delete(id);fail(Error('CDP: '+method));},12000);
      pending.set(id,msg=>{clearTimeout(timer);pending.delete(id);msg.error?fail(Error(msg.error.message)):done(msg.result);});
      ws.send(JSON.stringify({id,method,params}));
    });
  }
  async function evaluate(expression){
    const result=await call('Runtime.evaluate',{expression,returnByValue:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.text);
    return result.result.value;
  }
  async function until(predicate,ms=16000){
    const end=Date.now()+ms;
    let transient;
    while(Date.now()<end){
      try{if(await predicate())return;}catch(error){transient=error;}
      await delay(65);
    }
    throw Error('browser state timed out: '+String(predicate)+(transient?' ('+transient.message+')':''));
  }
  const state=()=>evaluate("({boot:document.querySelector('#duik-boot')?.dataset.state,mark:document.documentElement.dataset.duikBoot,hero:document.querySelector('.kp-home-hero-main-input-wrap .duik-character-stage')?.dataset.rigState})");
  await call('Page.navigate',{url:origin+'/'});
  await until(()=>events.some(x=>x.path==='/riglab-project/torso.png'));
  const manifestStart=events.find(x=>x.path==='/riglab-project/rig.json'&&x.phase==='start');
  const textureStart=events.find(x=>x.path==='/riglab-project/torso.png'&&x.phase==='start');
  await until(()=>events.some(x=>x.path.includes('HeroInputKP.')&&x.phase==='reply'));
  const slotReply=events.find(x=>x.path.includes('HeroInputKP.')&&x.phase==='reply');
  assert(manifestStart&&textureStart&&manifestStart.time<=textureStart.time&&textureStart.time<slotReply.time);
  const logoFrame=async()=>{
    const clip=await evaluate("(()=>{const r=document.querySelector('#duik-boot img').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:1};})()");
    return (await call('Page.captureScreenshot',{format:'png',clip})).data;
  };
  const firstFrame=await logoFrame();
  const readyAt=manifestStart.time+5650;
  await delay(Math.max(0,readyAt-Date.now()));
  assert.deepEqual(await state(),{boot:'loading',hero:'loading'},'Normal slow load must outlive the old five-second cap');
  assert.notEqual(await logoFrame(),firstFrame,'The logo frame must still animate while waiting');
  await until(async()=>{const s=await state();return s.hero==='ready'&&s.mark==='ready'&&!s.boot;});
  assert.equal(await evaluate('window.__heroManifestFallbacks'),0,'Hero must reuse the primed manifest');
  console.log('PASS: early manifest and texture before Vue, changing logo frames beyond 5 s, reused manifest, actual Hero ready');
  mode='error';events=[];
  await call('Page.navigate',{url:origin+'/?boot-error-test=1'});
  await until(async()=>{const s=await state();return s?.hero==='error'&&s.mark==='error'&&!s.boot;});
  assert(await evaluate("Boolean(document.querySelector('.duik-rig-viewport img') && !document.querySelector('[data-rig-retry]').hidden)"));
  console.log('PASS: failed texture releases the overlay and shows the static fallback plus retry');
}finally{
  ws?.close();
  const ended=new Promise(done=>chrome.once('close',done));
  chrome.kill();
  await Promise.race([ended,delay(3000)]);
  server.closeAllConnections();await new Promise(done=>server.close(done));
  await rm(profile,{recursive:true,force:true});
}
