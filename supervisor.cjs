'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const root=__dirname,settings=JSON.parse(fs.readFileSync(path.join(root,'config/settings.json'),'utf8').replace(/^\uFEFF/,'')),port=settings.server.port,instance=crypto.createHash('sha256').update(path.resolve(root).toLowerCase()).digest('hex').slice(0,24);
let child,timer,stopped=false,opened=false;
function open(){if(opened||!process.argv.includes('--open'))return;opened=true;spawn('wscript.exe',[path.join(root,'scripts/open-panel.vbs'),'http://127.0.0.1:'+port+'/'],{windowsHide:true,stdio:'ignore'}).unref();}
async function probe(){try{return await(await fetch('http://127.0.0.1:'+port+'/health',{signal:AbortSignal.timeout(1000)})).json();}catch{return null;}}
async function start(){
 if(stopped)return;const existing=await probe();if(existing){if(existing.app==='stream-pets'&&existing.instance===instance)open();else console.error('Порт занят другим приложением или другой копией StreamPets. Поменяй server.port в config/settings.json.');return;}
 fs.mkdirSync(path.join(root,'logs'),{recursive:true});
 const handles=['service.log','error.log'].map(name=>{const file=path.join(root,'logs',name);if(fs.existsSync(file)&&fs.statSync(file).size>2*1024*1024)fs.renameSync(file,file+'.'+Date.now());return fs.openSync(file,'a');});
 child=spawn(process.execPath,[path.join(root,'server.cjs')],{cwd:root,windowsHide:true,stdio:['ignore',...handles,'ipc']});for(const fd of handles)fs.closeSync(fd);
 child.on('message',m=>{if(m.type==='ready')open();if(m.type==='stop')stopped=true;});
 let retried=false;const retry=()=>{if(retried)return;retried=true;child=null;if(!stopped)timer=setTimeout(start,3000);};child.once('exit',retry);child.once('error',retry);
}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{stopped=true;clearTimeout(timer);child?.kill();});
start().catch(e=>console.error('StreamPets: '+e.message));
