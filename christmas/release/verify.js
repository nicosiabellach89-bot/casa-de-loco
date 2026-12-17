'use strict';
// A separate disposable server instance, never the real multiplayer room.
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const root=process.argv[2]||path.resolve(__dirname,'..');
const port=18764,base='http://127.0.0.1:'+port,code='CASATEST',pin='CASA-test-only';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const chapters=JSON.parse(html.match(/const chapters=(\[.*?\]);/s)[1]);
assert.equal(chapters.length,12);
assert.match(html,/id="chapter-art"/);
assert.match(html,/chapter-art'\)\.src=c\.image/);
const hashes=chapters.map(c=>require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,c.image))).digest('hex'));
assert.equal(new Set(hashes).size,12,'Chapter image files must be distinct');
const previews=chapters.map((c,i)=>'/assets/preview-'+String(i+1).padStart(2,'0')+'.webp');
const previewHashes=previews.map(p=>require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex'));
assert.equal(new Set(previewHashes).size,12,'Original preview images must be distinct');
assert.match(html,/id="preview-art"/);


const child=spawn(process.execPath,[path.join(root,'server.js')],{cwd:root,env:{...process.env,PORT:String(port),ROOM_CODE:code,ADMIN_PIN:pin},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
async function request(url,body,token){
 const r=await fetch(base+url,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(3000)});
 return {status:r.status,data:await r.json()};
}
async function ok(url,body,token){const r=await request(url,body,token);assert.equal(r.status,200,JSON.stringify(r.data));return r.data}
async function main(){
 for(let i=0;i<60;i++){try{await ok('/health');break}catch(e){if(i===59)throw e;await new Promise(r=>setTimeout(r,100))}}
 for(const p of ['/','/regie']){const r=await fetch(base+p);assert.equal(r.status,200);assert.match(await r.text(),/CASA DE LOCO/)}
 for(const p of ['/assets/cover.webp',...chapters.map(c=>c.image),...previews,'/assets/banishment.webp','/assets/happyend.webp','/assets/scene.jpg','/assets/cover.jpg']){
  const r=await fetch(base+p);assert.equal(r.status,200,p);assert.match(r.headers.get('content-type'),/image\/webp/);const b=Buffer.from(await r.arrayBuffer());assert.equal(b.toString('ascii',0,4),'RIFF',p);assert.equal(b.toString('ascii',8,12),'WEBP',p);assert.ok(b.length>1000,p);
 }
 assert.equal((await fetch(base+'/assets/chapter-99.webp')).status,404);
 await ok('/health');
 assert.equal((await request('/api/state')).status,401);
 assert.equal((await request('/api/login',{role:'markus',code:'wrong'})).status,403);
 assert.equal((await request('/api/login',{role:'regie',pin:'wrong'})).status,403);
 const m=(await ok('/api/login',{role:'markus',code})).token;
 const a=(await ok('/api/login',{role:'andrea',code})).token;
 const r=(await ok('/api/login',{role:'regie',pin})).token;
 const act=(t,body)=>ok('/api/action',body,t),state=t=>ok('/api/state',null,t);
 const runId=(await state(m)).runId;
 const expectedArchive=[0,3,5].map(i=>({chapter:i+1,code:chapters[i].answer}));
 const ac=new AbortController();let reader;
 try{
  const stream=await fetch(base+'/api/stream?token='+r,{signal:ac.signal});assert.equal(stream.status,200);
  reader=stream.body.getReader();const dec=new TextDecoder();assert.match(dec.decode((await reader.read()).value),/ready/);
  await act(m,{action:'draft',stage:0,text:'TEST-M'});
  assert.match(dec.decode((await reader.read()).value),/changed/);
  await act(a,{action:'draft',stage:0,text:'TEST-A'});
  await act(m,{action:'screen',view:{stage:0,answer:'TEST-M',selected:'Karton A',controls:'Position 1: 4',scroll:23}});
  await act(a,{action:'screen',view:{stage:0,answer:'TEST-A',selected:'Karton B',controls:'Position 1: 7',scroll:49}});
  const snap=await state(r);assert.equal(snap.drafts.markus,'TEST-M');assert.equal(snap.drafts.andrea,'TEST-A');assert.equal(snap.screens.markus.controls,'Position 1: 4');assert.equal(snap.screens.andrea.selected,'Karton B');assert.equal(snap.screens.andrea.scroll,49);
  assert.equal((await state(m)).screens,undefined);assert.equal((await state(a)).drafts,undefined);
 }finally{ac.abort();if(reader)await reader.cancel().catch(()=>{})}
 assert.equal((await act(m,{action:'answer',answer:'wrong'})).ok,false);
 await act(r,{action:'pause'});assert.equal((await request('/api/action',{action:'answer',answer:chapters[0].answer},m)).status,409);await act(r,{action:'pause'});
 for(let i=0;i<chapters.length;i++){
  const answer=chapters[i].answer;
  for(const player of [m,a]){
   const snapshot=await state(player);
   assert.equal(snapshot.stage,i);
   assert.equal(snapshot.runId,runId);
   assert.deepEqual(snapshot.finaleArchive,i===chapters.length-1?expectedArchive:[]);
  }
  const first=await act(m,{action:'answer',answer});assert.equal(first.ok,true);assert.equal(first.waiting,true);assert.equal((await state(a)).stage,i);
  assert.equal((await request('/api/action',{action:'answer',answer},m)).status,409);
  const second=await act(a,{action:'answer',answer});assert.equal(second.ok,true);assert.equal(second.stage,i+1);
  assert.equal((await request('/api/action',{action:'answer',stage:i,answer},m)).status,409);
  const snap=await state(r);assert.equal(snap.stage,i+1);assert.equal(snap.drafts.markus,'');assert.equal(snap.screens.markus,null);
 }
 assert.equal((await state(r)).stage,12);
 assert.ok((await state(r)).messages.some(m=>m.text.includes('Weihnachten gerettet')));
 await act(r,{action:'reset'});
 const reset=await state(m);
 assert.equal(reset.stage,0);
 assert.equal(reset.solved.andrea,-1);
 assert.notEqual(reset.runId,runId);
 assert.deepEqual(reset.finaleArchive,[]);
 console.log('CASA RELEASE TEST PASSED: 12 chapter images + cover + 2 finale images; missing-file handling; 3 logins; SSE; live drafts and controls; pause; all 12 cooperative unlocks; finale archive; stale answer rejection; reset.');
}
main().catch(e=>{console.error('CASA RELEASE TEST FAILED:',e.message,output.slice(-1200));process.exitCode=1}).finally(()=>child.kill());
