'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),instance=crypto.createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,24),config=JSON.parse(fs.readFileSync(path.join(root,'config/settings.json'),'utf8').replace(/^\uFEFF/,''));
(async()=>{
 let running;try{running=JSON.parse(fs.readFileSync(path.join(root,'data/run.json'),'utf8'));}catch{}
 const ports=[...new Set([running?.port,config.server.port].filter(Number.isInteger))];
 for(const port of ports){try{const base='http://127.0.0.1:'+port,h=await(await fetch(base+'/health',{signal:AbortSignal.timeout(1200)})).json();if(h.app!=='stream-pets'||h.instance!==instance)continue;const info=await(await fetch(base+'/api/config')).json();const response=await fetch(base+'/api/shutdown',{method:'POST',headers:{'Content-Type':'application/json','X-Pets-Key':info.adminToken},body:'{}'});if(!response.ok)throw Error('Shutdown failed');console.log('StreamPets stopped.');return;}catch{}}
 console.log('This copy of StreamPets is not running.');
})().catch(error=>{console.error(error.message);process.exitCode=1});
