'use strict';
const {createHash}=require('node:crypto'),slots=['body','head','accessory'];
const canonical=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const revision=owner=>createHash('sha256').update(JSON.stringify(canonical({outfit:owner.outfit,inventory:owner.inventory||{},revisions:owner.outfitRevisions||{}}))).digest('hex');
function quantity(owner,slot,id){if(id===(slot==='accessory'?'none':'classic'))return 1;const owned=Object.hasOwn(owner.inventory?.[slot]||{},id)?Number(owner.inventory[slot][id])||0:0;return Math.max(0,owned,owner.outfit?.[slot]===id?1:0);}
function publicOwner(owner){return {id:owner.id,name:owner.petName||owner.name,login:owner.login,outfit:{...owner.outfit},inventory:structuredClone(owner.inventory||{}),revision:revision(owner)};}
function fail(message,code='invalid_outfit',status=400){const error=Error(message);error.code=code;error.status=status;throw error;}
function equipOwned(store,id,input,catalog,expected){const owner=store.state.owners[String(id)];if(!owner||owner.status==='pending')fail('Сначала нужен свой барашек.','no_pet',404);if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||Object.keys(input).some(k=>!slots.includes(k)))fail('Выбери три части образа.');const next={};
 for(const slot of slots){const value=input[slot];if(typeof value!=='string'||!catalog[slot]?.some(item=>item.id===value))fail('Эта вещь больше недоступна.','item_missing',409);if(quantity(owner,slot,value)<=0)fail('Эта вещь ещё не получена.','not_owned',403);next[slot]=value;}
 const current=revision(owner),same=slots.every(slot=>owner.outfit[slot]===next[slot]);if(expected!==current&&!same)fail('Коллекция обновилась. Проверь образ ещё раз.','stale',409);if(same)return {ok:true,unchanged:true,owner:publicOwner(owner)};
 owner.outfitRevisions||={};for(const slot of slots)if(owner.outfit[slot]!==next[slot]){owner.outfitRevisions[slot]=++store.state.lootSequence;for(const r of Object.values(store.state.redemptions))if(r.kind==='loot'&&r.userId===id&&r.slot===slot&&r.equipped&&r.revealAt>store.now())r.equipped=false;}
 owner.outfit=next;store.commit();return {ok:true,owner:publicOwner(owner)};
}
module.exports={slots,revision,quantity,publicOwner,equipOwned};
