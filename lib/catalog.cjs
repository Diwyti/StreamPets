'use strict';
const fs=require('node:fs'),path=require('node:path');
const slots=['body','head','accessory'];
function catalog(root){
 let manifest={};try{manifest=JSON.parse(fs.readFileSync(path.join(root,'items.json'),'utf8'));}catch{}
 const result={},priority={'.png':0,'.webp':1,'.gif':2,'.svg':3};
 for(const slot of slots){
  const dir=path.join(root,'assets',slot),seen=new Set();
  result[slot]=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(png|webp|gif|svg)$/i.test(e.name)&&!/^[.]|[\\/]/.test(e.name)).sort((a,b)=>priority[path.extname(a.name).toLowerCase()]-priority[path.extname(b.name).toLowerCase()]||a.name.localeCompare(b.name)).flatMap(e=>{
   const id=e.name.replace(/\.[^.]+$/,'');if(seen.has(id))return [];seen.add(id);
   const m=manifest.items?.[slot]?.[id]||{},rarity=manifest.rarities?.[m.rarity]||{},stat=fs.statSync(path.join(dir,e.name)),version=stat.mtimeMs.toString(36)+'-'+stat.size.toString(36);
   return [{id,name:m.name||(id==='classic'?(slot==='head'?'Без шапки':'Без костюма'):id),url:'/pets/assets/'+slot+'/'+encodeURIComponent(e.name)+'?v='+version,rarity:m.rarity||'',drop:m.drop===true,color:rarity.color||'',weight:rarity.weight||0,rarityName:rarity.name||''}];
  });
  if(slot==='accessory')result[slot].unshift({id:'none',name:'Без аксессуара',url:'',drop:false});
 }
 return {slots:result,rarities:manifest.rarities||{},rewards:manifest.rewards||{}};
}
function pick(items,rarities,random){const pool=items.filter(i=>i.drop&&rarities[i.rarity]?.weight>0);const groups=Object.entries(rarities).filter(([id,r])=>r.weight>0&&pool.some(i=>i.rarity===id)),sum=groups.reduce((n,[,r])=>n+r.weight,0);if(!sum)return null;let value=random()*sum,group=groups.at(-1)[0];for(const [id,r]of groups){value-=r.weight;if(value<0){group=id;break;}}const choices=pool.filter(i=>i.rarity===group);return choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];}
module.exports={catalog,pick,slots};
