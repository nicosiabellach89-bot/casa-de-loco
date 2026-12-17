'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const port=process.env.PORT||3000,ROOM=process.env.ROOM_CODE||'XMAS15',PIN=process.env.ADMIN_PIN||'Flamosia-Weihnacht-2026';
const answers=["4826", "715", "MINUIT", "724", "NORD", "2512", "286", "PUDDING", "85", "1487", "57", "445"];
const archiveChapters=[0,3,5];
const players=['markus','andrea'];const state={runId:crypto.randomUUID(),stage:0,solved:{markus:-1,andrea:-1},messages:[],events:[],online:{},hints:{markus:0,andrea:0},drafts:{markus:'',andrea:''},screens:{markus:null,andrea:null},started:null,paused:false};const sessions=new Map(),clients=new Set();
function broadcast(){for(const c of clients){try{c.write('data: changed\n\n')}catch{clients.delete(c)}}}
function record(type,data){state.events.push({time:Date.now(),type,data});state.events=state.events.slice(-80);broadcast()}
function send(res,code,data){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
async function parse(req){let raw='';for await(const part of req){raw+=part;if(raw.length>10000)throw Error('Zu groß')}return JSON.parse(raw||'{}')}
function getRole(req,url){const token=(req.headers.authorization||'').replace(/^Bearer /,'')||url.searchParams.get('token');return sessions.get(token)}
function snapshot(role){
 const finaleArchive=state.stage>=answers.length-1
  ? archiveChapters.map(index=>({chapter:index+1,code:answers[index]}))
  : [];
 return {runId:state.runId,finaleArchive,stage:state.stage,solved:state.solved,messages:state.messages,paused:state.paused,started:state.started,online:state.online,events:role==='regie'?state.events:[],drafts:role==='regie'?state.drafts:undefined,hints:role==='regie'?state.hints:undefined,screens:role==='regie'?state.screens:undefined}}
http.createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost');try{
if(req.method==='GET'&&(u.pathname==='/'||u.pathname==='/regie')){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return fs.createReadStream(path.join(__dirname,'index.html')).pipe(res)}
if(req.method==='GET'&&/^\/assets\/(?:cover\.(?:jpg|webp)|scene\.jpg|(?:chapter|preview)-\d{2}\.webp|banishment\.webp|happyend\.webp)$/.test(u.pathname)){const file=u.pathname==='/assets/scene.jpg'?'/assets/chapter-01.webp':u.pathname==='/assets/cover.jpg'?'/assets/cover.webp':u.pathname;const assetPath=path.join(__dirname,file);if(!fs.existsSync(assetPath)){res.writeHead(404,{'Content-Type':'text/plain'});return res.end('Image not found')}res.writeHead(200,{'Content-Type':file.endsWith('.webp')?'image/webp':'image/jpeg','Cache-Control':'public,max-age=3600'});const input=fs.createReadStream(assetPath);input.on('error',()=>res.destroy());return input.pipe(res)}
if(req.method==='GET'&&u.pathname==='/health')return send(res,200,{ok:true,version:'christmas-ultimate-6-preview'});
if(req.method==='POST'&&u.pathname==='/api/login'){const d=await parse(req);if(![...players,'regie'].includes(d.role))return send(res,400,{error:'Ungültige Rolle'});if(d.role==='regie'?d.pin!==PIN:String(d.code||'').trim().toUpperCase()!==ROOM)return send(res,403,{error:'Falscher Zugangscode'});const token=crypto.randomBytes(24).toString('hex');sessions.set(token,d.role);state.online[d.role]=Date.now();record('login',d.role);return send(res,200,{token,role:d.role,state:snapshot(d.role)})}
const role=getRole(req,u);if(!role)return send(res,401,{error:'Bitte anmelden'});
if(req.method==='GET'&&u.pathname==='/api/state')return send(res,200,snapshot(role));
if(req.method==='GET'&&u.pathname==='/api/stream'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write('data: ready\n\n');clients.add(res);const ping=setInterval(()=>{try{res.write(': ping\n\n')}catch{}},22000);req.on('close',()=>{clearInterval(ping);clients.delete(res)});return}
if(req.method==='POST'&&u.pathname==='/api/action'){const d=await parse(req);if(d.action==='chat'){const text=String(d.text||'').trim().slice(0,320);if(!text)return send(res,400,{error:'Leere Nachricht'});const as=role==='regie'?(d.as==='grimas'?'GRIMAS':'Flamosia'):(role==='markus'?'Flamarkus':'Flandrea');state.messages.push({as,text,time:Date.now()});state.messages=state.messages.slice(-60);record('chat',as);return send(res,200,{ok:true})}
if(d.action==='draft'&&role!=='regie'){if(d.stage!=null&&d.stage!==state.stage)return send(res,200,{ok:true,stale:true});state.drafts[role]=String(d.text||'').slice(0,70);record('draft',role);return send(res,200,{ok:true})}
if(d.action==='screen'&&role!=='regie'){
 const t=d.view||{};if(t.stage!=null&&t.stage!==state.stage)return send(res,200,{ok:true,stale:true});
 const safe=(v,n=120)=>String(v==null?'':v).slice(0,n);
 state.screens[role]={stage:state.stage,updated:Date.now(),answer:safe(t.answer,70),selected:safe(t.selected,140),controls:safe(t.controls,160),scroll:Math.max(0,Math.min(100,Number(t.scroll)||0))};
 broadcast();return send(res,200,{ok:true});
}
if(d.action==='hint'&&role!=='regie'){state.hints[role]++;record('hint',role);return send(res,200,{ok:true})}
if(d.action==='answer'&&role!=='regie'){if(d.stage!=null&&d.stage!==state.stage)return send(res,409,{error:'Die Akte wurde bereits gewechselt. Bitte aktuelle Akte prüfen.'});if(state.paused)return send(res,409,{error:'Flamosia hat die Zeit angehalten!'});if(state.stage>=answers.length)return send(res,409,{error:'Das Finale ist bereits geschafft'});if(state.solved[role]===state.stage)return send(res,409,{error:'Du hast bereits richtig gelöst. Warte auf die andere Person.'});const input=String(d.answer||'').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]/g,'');const ok=input===answers[state.stage];if(ok){if(!state.started)state.started=Date.now();state.solved[role]=state.stage;record('correct',{role,stage:state.stage});if(players.every(p=>state.solved[p]===state.stage)){state.stage++;state.drafts={markus:'',andrea:''};state.screens={markus:null,andrea:null};record('unlock',state.stage);if(state.stage===answers.length){state.messages.push({as:'GRIMAS',text:'UHLALAAA! Ihr habt Weihnachten gerettet. SCH wurde endlich erwischt!',time:Date.now()});record('finale','complete')}}}else record('wrong',{role,stage:state.stage});return send(res,200,{ok,stage:state.stage,waiting:ok&&state.solved[role]===state.stage})}
if(role==='regie'&&d.action==='surprise'){const texts=['🦝 GRIMAS: Ich helfe euch! SCH hat wieder Zimt mit Glitzer vertauscht.','🧟‍♀️ SCH: Ist ein Lebkuchenhaus eigentlich essbare Immobilien?','🦆 QUAK! Die Ente verlangt 13. Monatsplätzchen!','🐯 Der Tiger knurrt: Wer den Stollen klaut, muss den Abwasch machen!'];const text=texts[Math.floor(Math.random()*texts.length)];state.messages.push({as:'GRIMAS',text,time:Date.now()});record('surprise',text);return send(res,200,{ok:true})}
if(role==='regie'&&d.action==='pause'){state.paused=!state.paused;record('pause',state.paused);return send(res,200,{ok:true})}
if(role==='regie'&&d.action==='reset'){state.runId=crypto.randomUUID();state.stage=0;state.solved={markus:-1,andrea:-1};state.started=null;state.messages=[];state.drafts={markus:'',andrea:''};state.hints={markus:0,andrea:0};state.screens={markus:null,andrea:null};state.paused=false;record('reset','regie');return send(res,200,{ok:true})}
return send(res,403,{error:'Nicht erlaubt'})}
return send(res,404,{error:'Nicht gefunden'})
}catch(e){return send(res,400,{error:e.message})}}).listen(port,'0.0.0.0',()=>console.log('CASA Christmas listening',port));
