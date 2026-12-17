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
console.log('CASA CHRISTMAS ULTIMATE: '+Object.keys(entries).length+' Dateien mit hochauflösenden Szenen installiert.');
