'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createService}=require('../server.cjs'),{fixture,remove}=require('./helpers.cjs');
module.exports=async()=>{
 const root=fixture();let store;const service=createService({root,port:0,watch:false,bridgeFactory:s=>{store=s;return {close(){},sync(){}};}});
 await service.listen();const base='http://127.0.0.1:'+service.server.address().port;
 const get=async p=>{const r=await fetch(base+p);return {r,data:await r.json()};};let info;
 const post=async(p,data,headers={})=>{const r=await fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json','X-Pets-Key':info.adminToken,...headers},body:JSON.stringify(data)});return {r,data:await r.json()};};
 try{
  info=(await get('/api/config')).data;assert.equal(info.config.channel.login,'');assert.equal(info.config.streamerbot.password,'');assert.equal((await get('/health')).data.app,'stream-pets');
  const config=structuredClone(info.config);config.channel.login='test_channel';config.streamerbot.password='fixture-password';assert.equal((await post('/api/config',{config})).r.status,200);assert(store);
  info=(await get('/api/config')).data;assert.equal(info.passwordSet,true);assert.equal(info.config.streamerbot.password,'');assert.equal((await post('/api/config',{config:info.config,keepPassword:true})).r.status,200);assert.equal(service.settings().streamerbot.password,'fixture-password');
  assert.equal((await post('/api/test',{type:'summon'},{'X-Pets-Key':'bad'})).r.status,400);assert.equal((await post('/api/test',{type:'summon'},{Origin:'http://example.invalid'})).r.status,400);
  const before=JSON.stringify(store.state);await post('/api/test',{type:'burst',count:24,slot:'head'});assert.equal(JSON.stringify(store.state),before,'tests changed persistent owners or purchases');assert.equal(service.snapshot().testCommand.count,24);
  assert.equal((await fetch(base+'/config/settings.json')).status,404);assert.equal((await fetch(base+'/data/channels/test_channel/pets.json')).status,404);assert.equal((await fetch(base+'/pets/assets/head/..%5C..%5Cconfig%5Csettings.json')).status,404);
  const pond=await fetch(base+'/theme/media/pond.png');assert.equal(pond.status,200);assert.equal(pond.headers.get('content-type'),'image/png');assert((await pond.arrayBuffer()).byteLength>10000);
  assert.equal((await fetch(base+'/theme/media/carp.png')).headers.get('content-type'),'image/png');
  for(const name of ['..%5C..%5Cconfig%5Csettings.json','%2E%2E%2Ftheme.json','pond.png%00','missing.png','.hidden.png'])assert.equal((await fetch(base+'/theme/media/'+name)).status,404,'theme media escaped its public directory');
  const catalog=(await get('/pets/catalog')).data;assert(catalog.slots.head.length>4);const art=await fetch(base+catalog.slots.head.find(x=>x.id==='classic').url);assert.equal(art.status,200);assert.equal(art.headers.get('content-type'),'image/png');
  assert.equal((await post('/api/theme-copy',{name:'../escape'})).r.status,400);assert.equal((await post('/api/theme-copy',{name:'fish'})).r.status,200);assert(fs.existsSync(path.join(root,'themes/fish/admin.html')));
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'themes',config.appearance.theme,'items.json'),'utf8'));const piece=Object.keys(manifest.items.head).find(id=>id!=='classic');manifest.items.head[piece].name='Изменённое имя';assert.equal((await post('/api/items',manifest)).r.status,200);assert.equal((await get('/pets/catalog')).data.slots.head.find(i=>i.id===piece).name,'Изменённое имя');
  const backup=(await get('/api/backup')).data;assert.equal(backup.channel,'test_channel');assert.equal((await post('/api/restore',{...backup,channel:'other'})).r.status,400);assert.equal((await post('/api/restore',backup)).r.status,200);
  const purchase=store.redeem({id:require('node:crypto').randomUUID(),reward:{id:require('node:crypto').randomUUID(),title:'Купить питомца',cost:5000},user_id:'1234',user_login:'viewer',user_name:'Viewer',status:'FULFILLED'});assert(purchase);assert.equal(service.snapshot().owners.length,1);
  const other=structuredClone(info.config);other.channel.login='other_channel';await post('/api/config',{config:other,keepPassword:true});assert.equal(service.snapshot().owners.length,0);assert.equal(service.snapshot().channel,'other_channel');await post('/api/config',{config:info.config,keepPassword:true});assert.equal(service.snapshot().owners.length,1,'switching channels lost the previous channel registry');
  assert.equal((await fetch(base+'/overlay')).status,200);assert.equal((await fetch(base+'/docs/')).status,200);assert(!JSON.stringify((await get('/api/state')).data).includes('fixture-password'));
 }finally{await service.close();remove(root);}
};
