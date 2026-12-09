'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {PetStore}=require('../lib/store.cjs'),{catalog}=require('../lib/catalog.cjs'),{read,storeConfig}=require('../lib/config.cjs'),{fixture,remove}=require('./helpers.cjs');
module.exports=async()=>{
 const root=fixture();try{
  const settings=read(path.join(root,'config/settings.json'));settings.channel.login='test_channel';settings.rewards.purchase.cost=1234;settings.rewards.rename.cost=321;settings.rewards.inspect.cost=77;settings.rewards.head.cost=666;
  for(const r of Object.values(settings.rewards))r.id=randomUUID();const config=storeConfig(root,settings),file=path.join(root,'data/channels/test_channel/pets.json'),items=()=>catalog(path.join(root,'themes/sheep'));
  let now=Date.now(),store=new PetStore({file,config,now:()=>now,lootCatalog:items,random:()=>.1});
  const event=(key,id='1001',extra={})=>({id:randomUUID(),reward:{id:settings.rewards[key].id,title:settings.rewards[key].title,cost:settings.rewards[key].cost},user_id:id,user_login:'viewer'+id,user_name:'Viewer '+id,broadcaster:{login:'test_channel'},status:'UNFULFILLED',...extra});
  store.beginStream(new Date(now-5000).toISOString());const purchase=event('purchase'),tx=store.redeem(purchase);assert.equal(tx.status,'fulfill');assert.equal(store.state.owners['1001'].status,'pending');store.resolved(tx.id,'fulfill');assert.equal(store.state.owners['1001'].status,'owned');assert(store.redeem(purchase).duplicateEvent);
  const duplicate=store.redeem(event('purchase'));assert.equal(duplicate.status,'cancel');assert(duplicate.notice.message.includes('@viewer1001'));assert(!duplicate.notice.message.includes('{user}'));store.resolved(duplicate.id,'cancel');
  const noPet=store.redeem(event('head','2002'));assert.equal(noPet.reason,'no-pet');assert(noPet.notice.message.includes('Купить питомца'));assert.equal(noPet.status,'cancel');
  const rename=store.redeem(event('rename','1001',{user_input:'Карасик'}));store.resolved(rename.id,'fulfill');assert.equal(store.state.owners['1001'].petName,'Карасик');
  const roll=store.redeem(event('head'));assert.equal(roll.status,'fulfill');store.resolved(roll.id,'fulfill');const item=roll.item.id;assert.equal(store.state.owners['1001'].inventory.head[item],1);const next=store.redeem(event('head'));store.resolved(next.id,'fulfill');assert.equal(store.state.owners['1001'].inventory.head[item],2);assert.equal(store.resolved(next.id,'fulfill'),false);
  const inspect=store.redeem(event('inspect'));store.resolved(inspect.id,'fulfill');assert.equal(store.inspections().length,1);
  assert.equal(store.redeem(event('purchase','3003',{broadcaster:{login:'another_channel'}})),null);assert.equal(store.redeem(event('purchase','3003',{isFromSharedChatGuest:true})),null);
  config.enabledRewards.body=false;const disabled=store.redeem(event('body'));assert.equal(disabled.status,'cancel');assert.equal(disabled.reason,'reward-disabled');
  store.endStream();assert.equal(store.snapshot().pets.length,0);now+=60000;store.beginStream(new Date(now).toISOString());store.chat({user_id:'1001',user_login:'new_login',user_name:'New nick',text:'Hello'});assert.equal(store.snapshot().pets[0].name,'Карасик');
  store=new PetStore({file,config,lootCatalog:items});assert.equal(store.state.owners['1001'].inventory.head[item],2);assert.equal(store.state.owners['1001'].petName,'Карасик');
  const old=store.state.rewardId;config.rewardId=randomUUID();const replacement={...event('purchase','4004'),reward:{id:config.rewardId,title:'Changed',cost:1234}};assert(store.redeem(replacement));assert.notEqual(config.rewardId,old);
  fs.writeFileSync(file,'broken');const recovered=new PetStore({file,config,lootCatalog:items});assert(recovered.state.owners['1001']);fs.writeFileSync(file+'.bak','broken');assert.throws(()=>new PetStore({file,config}),/поврежд/);fs.unlinkSync(file);assert.throws(()=>new PetStore({file,config}),/поврежд/);
  const other=new PetStore({file:path.join(root,'data/channels/other/pets.json'),config:{...config,channel:'other'}});assert.equal(other.snapshot().owners.length,0);
  const parallel=new PetStore({config:storeConfig(root,settings),lootCatalog:items,random:()=>.1});
  const purchases=Array.from({length:32},(_,i)=>parallel.redeem(event('purchase',String(10000+i))));for(const tx of purchases.reverse())parallel.resolved(tx.id,'fulfill');
  const rolls=Array.from({length:64},(_,i)=>parallel.redeem(event('head',String(10000+i%32))));for(const tx of rolls.reverse()){parallel.resolved(tx.id,'fulfill');parallel.resolved(tx.id,'fulfill');}
  assert.equal(parallel.snapshot().owners.length,32);for(const owner of Object.values(parallel.state.owners))assert.equal(Object.values(owner.inventory.head).reduce((a,b)=>a+b,0),2,'parallel/duplicate acknowledgments changed inventory');
 }finally{remove(root);}
};
