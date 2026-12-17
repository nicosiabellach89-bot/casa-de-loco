'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib');
const manifest={parts:8,length:1889344,sha256:'ec07e40ae2a9243f6f79aa3597deceb4ab34079aa6b468d41e75fdbc347d5914',files:20};
const data=Array.from({length:manifest.parts},(_,i)=>fs.readFileSync(path.join(__dirname,'part-'+String(i+1).padStart(2,'0')+'.b64'),'utf8').replace(/\s/g,'')).join('');
if(data.length!==manifest.length)throw Error('Christmas ULTIMATE release truncated');
const packed=Buffer.from(data,'base64');
if(crypto.createHash('sha256').update(packed).digest('hex')!==manifest.sha256)throw Error('Christmas ULTIMATE checksum mismatch');
const entries=JSON.parse(zlib.inflateSync(packed).toString('utf8'));
if(Object.keys(entries).length!==manifest.files)throw Error('Unexpected release file count');
for(const [name,entry] of Object.entries(entries)){
 if(!/^(?:index\.html|server\.js|package\.json|assets\/(?:chapter-\d{2}\.webp|cover\.(?:jpg|webp)|scene\.jpg))$/.test(name))throw Error('Invalid release path '+name);
 const target=path.resolve(__dirname,'..',name);
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.writeFileSync(target,entry.base64?Buffer.from(entry.base64,'base64'):entry.text);
}
// Overlay tested live-director and illustrated ending upgrade.
for(const name of ['index.html','server.js','assets/banishment.webp','assets/happyend.webp']){
 const source=path.resolve(__dirname,'..','upgrade',name);
 const dest=path.resolve(__dirname,'..',name);
 if(!fs.existsSync(source))throw Error('Missing Christmas live upgrade '+name);
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source,dest);
}
console.log('CASA LIVE REGIE: two synchronized player views and finale illustrations installed.');
console.log('CASA CHRISTMAS ULTIMATE: '+Object.keys(entries).length+' Dateien mit hochauflösenden Szenen installiert.');

const sp=path.resolve(__dirname,'..','server.js');
let srv=fs.readFileSync(sp,'utf8');
srv=srv.replace("drafts:{markus:'',andrea:''},started:null","drafts:{markus:'',andrea:''},interactions:{markus:'',andrea:''},started:null");
srv=srv.replace("drafts:role==='regie'?state.drafts:undefined,","drafts:role==='regie'?state.drafts:undefined,interactions:role==='regie'?state.interactions:undefined,");
srv=srv.replace("if(d.action==='hint'&&role!=='regie')","if(d.action==='interaction'&&role!=='regie'){state.interactions[role]=String(d.text||'').slice(0,120);record('interaction',{role,text:state.interactions[role]});return send(res,200,{ok:true})}\nif(d.action==='hint'&&role!=='regie')");
srv=srv.replace("state.drafts={markus:'',andrea:''};","state.drafts={markus:'',andrea:''};state.interactions={markus:'',andrea:''};");
fs.writeFileSync(sp,srv);
const hp=path.resolve(__dirname,'..','index.html');let page=fs.readFileSync(hp,'utf8');
page=page.replace("const hints=document.createElement('p');hints.textContent='💡 Tipps: '+s.hints[r];div.append(h,c,status,draft,hints)","const hints=document.createElement('p');hints.textContent='💡 Tipps: '+s.hints[r];const scene=document.createElement('img');scene.src=chapters[Math.min(s.stage,chapters.length-1)].image;scene.alt='Aktuelle Rätselszene';scene.style.cssText='width:100%;max-height:210px;object-fit:cover;border-radius:12px;margin:8px 0';const activity=document.createElement('p');activity.textContent='🎛️ Letzte Aktion: '+(s.interactions?.[r]||'–');div.append(h,scene,c,status,draft,activity,hints)");
page=page.replace("const host=$('puzzle-workbench');host.replaceChildren();","const host=$('puzzle-workbench');host.replaceChildren();");
page=page.replace('</body>',"<script>document.addEventListener('click',function(e){const b=e.target.closest('button');if(b&&b.closest('#puzzle-workbench')){try{if(role!=='regie'&&token)fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({action:'interaction',text:'Werkzeug: '+b.textContent.trim().slice(0,65)})})}catch(e){}}},true);document.addEventListener('input',function(e){if(e.target.type==='range'){try{if(role!=='regie'&&token)fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({action:'interaction',text:'Schieberegler: '+e.target.value})})}catch(e){}}},true);</script></body>");
fs.writeFileSync(hp,page);console.log('CASA Regie: parallele Spieler-Szenen und Aktionen aktiviert.');
