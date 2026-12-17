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
// Keep the twelve illustrations from the approved original preview as a separate visual layer.
// Their pixels originate from the checksummed release package; do not overwrite them with the new country art.
for(let i=1;i<=12;i++){
 const number=String(i).padStart(2,'0');
 const from=path.resolve(__dirname,'..','assets','chapter-'+number+'.webp');
 const to=path.resolve(__dirname,'..','assets','preview-'+number+'.webp');
 fs.copyFileSync(from,to);
}
// Overlay tested live-director and illustrated ending upgrade.
const chapterAssets=Array.from({length:12},(_,i)=>'assets/chapter-'+String(i+1).padStart(2,'0')+'.webp');
for(const name of ['index.html','server.js','assets/banishment.webp','assets/happyend.webp',...chapterAssets]){
 const source=path.resolve(__dirname,'..','upgrade',name);
 const dest=path.resolve(__dirname,'..',name);
 if(!fs.existsSync(source))throw Error('Missing Christmas live upgrade '+name);
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source,dest);
}
console.log('CASA LIVE REGIE: two synchronized player views and finale illustrations installed.');
console.log('CASA CHRISTMAS ULTIMATE: '+Object.keys(entries).length+' Dateien mit hochauflösenden Szenen installiert.');


const root=path.resolve(__dirname,'..');
const {execFileSync}=require('node:child_process');
execFileSync(process.execPath,[path.join(__dirname,'verify.js'),root],{stdio:'inherit',timeout:45000});
console.log('CASA Regie: parallele Spieler-Szenen und Aktionen aktiviert.');
