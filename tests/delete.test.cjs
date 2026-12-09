'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {createService}=require('../server.cjs'),{catalog}=require('../lib/catalog.cjs'),{fixture,remove}=require('./helpers.cjs');
module.exports=async()=>{
 const root=fixture(),theme='salted-carp',themeRoot=path.join(root,'themes',theme),settingsFile=path.join(root,'config/settings.json'),settings=JSON.parse(fs.readFileSync(settingsFile,'utf8'));settings.channel.login='recipient';fs.writeFileSync(settingsFile,JSON.stringify(settings));
 let store;const service=createService({root,port:0,watch:false,bridgeFactory:s=>{store=s;return {close(){},sync(){}};}});await service.listen();const base='http://127.0.0.1:'+service.server.address().port,info=await(await fetch(base+'/api/config')).json();
 const post=async(route,data,headers={})=>{const r=await fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json','X-Pets-Key':info.adminToken,...headers},body:JSON.stringify(data)});return {status:r.status,data:await r.json()};},png='data:image/png;base64,'+fs.readFileSync(path.join(themeRoot,'assets/head/classic.png')).toString('base64');
 const request={theme,slot:'head',id:'classic'};
 try{
  for(const [data,headers]of [[request,{}],[{...request,id:'none'},{}],[{...request,id:'../escape'},{}],[{...request,id:'missing'},{}],[{...request,slot:'../outside'},{}],[{...request,theme:'sheep'},{}],[request,{'X-Pets-Key':'wrong'}],[request,{Origin:'http://example.invalid'}]])assert.equal((await post('/api/customization/delete',data,headers)).status,400);
  assert(fs.existsSync(path.join(themeRoot,'assets/head/classic.png')));
  const items={};for(const slot of ['head','body','accessory']){const r=await post('/api/customization/item',{theme,slot,mode:'create',name:'Удаляемый '+slot,rarity:'epic',drop:true,png});assert.equal(r.status,200);items[slot]=r.data.id;}
  fs.writeFileSync(path.join(themeRoot,'assets/head',items.head+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="212" height="212"></svg>');
  const event={id:randomUUID(),reward:{id:randomUUID(),title:settings.rewards.purchase.title,cost:settings.rewards.purchase.cost},user_id:'1001',user_login:'viewer',user_name:'Viewer',status:'FULFILLED',broadcaster:{login:'recipient'}};store.redeem(event);store.outfit('1001',items,catalog(themeRoot).slots);
  store.chat({user_id:'502666421',user_login:'diwiti',user_name:'Diwiti',text:'Привет',broadcaster:{login:'recipient'}});
  const normalCatalog=store.lootCatalog;store.lootCatalog=()=>{const c=catalog(themeRoot);return {...c,slots:{...c.slots,head:c.slots.head.filter(i=>i.id===items.head)}};};
  const roll=store.redeem({...event,id:randomUUID(),status:'UNFULFILLED',reward:{id:randomUUID(),title:settings.rewards.head.title,cost:settings.rewards.head.cost}});assert.equal(roll.item.id,items.head);const busy=await post('/api/customization/delete',{theme,slot:'head',id:items.head});assert.equal(busy.status,400);assert(busy.data.error.includes('разыгрывается'));assert(fs.existsSync(path.join(themeRoot,'assets/head',items.head+'.png')));store.resolved(roll.id,'cancel');store.lootCatalog=normalCatalog;
  const original=JSON.parse(JSON.stringify(store.state.owners['1001'])),backups={};
  for(const slot of ['head','body','accessory']){
   const r=await post('/api/customization/delete',{theme,slot,id:items[slot]});assert.equal(r.status,200);backups[slot]=r.data.backup;assert(fs.existsSync(path.join(root,r.data.backup,'assets',slot,items[slot]+'.png')));assert(!fs.existsSync(path.join(themeRoot,'assets',slot,items[slot]+'.png')));assert(!catalog(themeRoot).slots[slot].some(i=>i.id===items[slot]));assert(!JSON.parse(fs.readFileSync(path.join(themeRoot,'items.json'),'utf8')).items[slot][items[slot]]);
   assert.equal((await fetch(base+'/pets/assets/'+slot+'/'+items[slot]+'.png')).status,404);assert.equal((await post('/api/customization/delete',{theme,slot,id:items[slot]})).status,400);
   const shown=service.snapshot().pets.find(p=>p.id==='1001');assert.equal(shown.outfit[slot],slot==='accessory'?'none':'classic');
  }
  assert(!fs.existsSync(path.join(themeRoot,'assets/head',items.head+'.svg')),'an alternate format resurrected the deleted item');assert.deepEqual(store.state.owners['1001'],original,'deletion erased ownership history shared with other themes');
  const author=service.snapshot().pets.find(p=>p.id==='502666421');assert.equal(author.name,'Diwiti');assert.equal(author.outfit.__resident,'diwiti');
  for(const slot of ['head','body','accessory'])fs.copyFileSync(path.join(root,backups[slot],'assets',slot,items[slot]+'.png'),path.join(themeRoot,'assets',slot,items[slot]+'.png'));
  assert.deepEqual(service.snapshot().pets.find(p=>p.id==='1001').outfit,original.outfit,'restored artwork did not regain its original equipped ID');
 }finally{await service.close();remove(root);}
};
