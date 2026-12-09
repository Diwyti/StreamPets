'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {PetStore}=require('../lib/store.cjs'),resident=require('../lib/resident.cjs'),{catalog}=require('../lib/catalog.cjs'),{read,storeConfig}=require('../lib/config.cjs'),{fixture,remove}=require('./helpers.cjs');
module.exports=async()=>{
 const root=fixture();try{
  const settings=read(path.join(root,'config/settings.json'));settings.channel.login='recipient';
  const config=storeConfig(root,settings),file=path.join(root,'data/channels/recipient/pets.json'),items=()=>catalog(path.join(root,'themes/salted-carp'));
  let now=Date.now(),store=new PetStore({file,config,now:()=>now,lootCatalog:items});
  const chat={user_id:resident.id,user_login:'diwiti',user_name:'Diwiti',text:'Привет!',broadcaster:{login:'recipient'}};
  assert.equal(store.snapshot().owners.length,0);assert.equal(store.snapshot().pets.length,0,'resident appeared before first chat');
  for(const event of [{...chat,user_id:'8008'}, {...chat,isFromSharedChatGuest:true}, {...chat,broadcaster:{login:'other'}}, {...chat,text:''}, {...chat,isTest:true}])assert.equal(store.chat(event),false);
  assert.equal(store.snapshot().owners.length,0,'a display name, test, empty or foreign chat granted the resident');
  assert.equal(store.chat(chat),true);const pet=store.snapshot().pets[0];assert.equal(pet.name,'Diwiti');assert.equal(pet.outfit.__resident,'diwiti');assert.equal(pet.status,'owned');assert.equal(store.pending().length,0);
  assert.equal(store.chat({...chat,user_name:'Other display name'}),false);assert.equal(store.snapshot().pets.length,1);assert.equal(store.snapshot().pets[0].name,'Diwiti');
  assert.throws(()=>store.outfit(resident.id,{head:'classic'},items().slots),/постоянные/);assert.throws(()=>store.equipOwned(resident.id,{},items().slots),/постоянные/);
  const reward=key=>({id:randomUUID(),reward:{id:randomUUID(),title:settings.rewards[key].title,cost:settings.rewards[key].cost},user_id:resident.id,user_login:'diwiti',user_name:'Diwiti',user_input:'Другое имя',broadcaster:{login:'recipient'},status:'UNFULFILLED'});
  for(const key of ['purchase','rename','head','body','accessory']){const tx=store.redeem(reward(key));assert.equal(tx.status,'cancel',key+' spent points on the fixed resident');assert.equal(tx.reason,key==='purchase'?'already-owned':'resident-locked');assert(tx.notice?.message);store.resolved(tx.id,'cancel');}
  const inspect=store.redeem(reward('inspect'));assert.equal(inspect.status,'fulfill');store.resolved(inspect.id,'fulfill');assert.equal(store.inspections().length,1);
  store.state.owners[resident.id].outfit={head:'other',body:'other',accessory:'other'};store.state.owners[resident.id].petName='Changed';store.commit();assert.equal(store.state.owners[resident.id].petName,'Diwiti');assert.equal(store.state.owners[resident.id].outfit.__resident,'diwiti');
  store=new PetStore({file,config,now:()=>now,lootCatalog:items});assert.equal(store.snapshot().pets.length,1);store.endStream();assert.equal(store.snapshot().pets.length,0);now+=60000;store.beginStream(new Date(now).toISOString());assert.equal(store.snapshot().pets.length,0);assert.equal(store.chat(chat),true);
  const own=new PetStore({config:{...config,channel:'diwiti',broadcasterId:resident.id}});assert.equal(own.chat({...chat,broadcaster:{login:'diwiti'}}),true,'broadcaster exclusion removed the author resident');
  const another=new PetStore({config:{...config,channel:'another'}});assert.equal(another.snapshot().pets.length,0);assert.equal(another.chat({...chat,broadcaster:{login:'another'}}),true,'fresh installation required a purchase');
  const art=resident.presentation();assert(art.slots.head[0].url.startsWith('data:image/png;base64,'));assert(art.slots.body[0].url.startsWith('data:image/png;base64,'));assert.equal(art.imageRendering,'pixelated');
  for(const slot of ['head','body'])assert.equal(Buffer.from(art.slots[slot][0].url.split(',')[1],'base64').equals(fs.readFileSync(path.join(root,'themes/sheep/assets',slot,'classic.png'))),true);
  art.slots.head[0].url='changed';assert(resident.presentation().slots.head[0].url.startsWith('data:image/png;base64,'));
 }finally{remove(root);}
};
