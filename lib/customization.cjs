'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto'),{decode,transparent}=require('./png.cjs'),{catalog}=require('./catalog.cjs');
const slots=['head','body','accessory'];
function read(file){return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
function media(root){const theme=read(path.join(root,'theme.json'));return (theme.editableMedia||[]).filter(r=>r&&/^[a-z][a-z0-9_-]{0,39}$/.test(r.id)&&typeof r.title==='string'&&/^[a-zA-Z0-9_-]+\.png$/.test(r.file)).map(r=>{const file=path.join(root,'media',r.file);let version='';try{const stat=fs.statSync(file);version=stat.mtimeMs+'-'+stat.size;}catch{}return {...r,url:'/theme/media/'+r.file+'?v='+version,version};});}
function transaction(root,themeRoot,changes){
 const allowed=path.resolve(themeRoot)+path.sep;for(const c of changes)if(!path.resolve(c.file).startsWith(allowed))throw Error('Файл находится вне выбранной темы');
 const stamp=Date.now()+'-'+randomUUID(),backup=path.join(root,'data/customization-backups',stamp),previous=changes.map(c=>({...c,before:fs.existsSync(c.file)?fs.readFileSync(c.file):null,temp:c.file+'.upload-'+stamp+'.tmp'}));
 fs.mkdirSync(backup,{recursive:true});
 for(const c of previous){if(c.before){const rel=path.relative(themeRoot,c.file);const target=path.join(backup,rel);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,c.before);}fs.mkdirSync(path.dirname(c.file),{recursive:true});}
 fs.writeFileSync(path.join(backup,'changes.json'),JSON.stringify({theme:path.basename(themeRoot),createdAt:new Date().toISOString(),files:previous.map(c=>({path:path.relative(themeRoot,c.file).replaceAll('\\','/'),existed:c.before!==null,deleted:c.content===null}))},null,2));
 try{for(const c of previous)if(c.content!==null)fs.writeFileSync(c.temp,c.content,{flag:'wx'});for(const c of previous){if(c.content===null){if(c.before!==null)fs.unlinkSync(c.file);}else fs.renameSync(c.temp,c.file);}}
 catch(error){for(const c of previous){if(c.before!==null)fs.writeFileSync(c.file,c.before);else if(fs.existsSync(c.file))fs.unlinkSync(c.file);}throw error;}
 finally{for(const c of previous)if(fs.existsSync(c.temp))fs.unlinkSync(c.temp);}
 return path.relative(root,backup).replaceAll('\\','/');
}
function uploadItem({root,themeRoot,data}){
 const {png,width,height}=decode(data.png),base=data.mode==='base',slot=base?'body':data.slot;if(!slots.includes(slot)||!['create','replace','base'].includes(data.mode))throw Error('Выбери категорию и способ добавления');
 const name=typeof data.name==='string'?data.name.normalize('NFC').trim():'';if(!name||name.length>100||/[\u0000-\u001f]/.test(name))throw Error('Название: от 1 до 100 символов');
 const current=catalog(themeRoot),manifest=read(path.join(themeRoot,'items.json')),id=data.mode==='create'?'custom-'+randomUUID().replaceAll('-','').slice(0,20):base?'classic':String(data.id||'');
 if(data.mode!=='create'&&(!id||id==='none'||!current.slots[slot].some(i=>i.id===id)))throw Error('Предмет для замены не найден');
 if(/[\\/\u0000]/.test(id)||id==='__proto__'||id==='constructor'||id==='prototype')throw Error('Недопустимый ID');
 const basic=id==='classic',rarity=basic?'':String(data.rarity||''),drop=basic?false:data.drop;if(typeof drop!=='boolean'||rarity&&!Object.hasOwn(manifest.rarities,rarity)||drop&&!rarity)throw Error('Выбери редкость для предмета, который будет выпадать');
 manifest.items[slot]||={};manifest.items[slot][id]={...(Object.hasOwn(manifest.items[slot],id)?manifest.items[slot][id]:{}),name,rarity,drop};
 const changes=[{file:path.join(themeRoot,'assets',slot,id+'.png'),content:png}];
 if(base){const canvas=read(path.join(themeRoot,'theme.json')).canvas?.width||212;changes.push({file:path.join(themeRoot,'assets/head/classic.png'),content:transparent(Math.max(1,Math.min(2048,Math.round(canvas))))});}
 changes.push({file:path.join(themeRoot,'items.json'),content:JSON.stringify(manifest,null,2)+'\n'});
 const backup=transaction(root,themeRoot,changes);return {id,slot,name,width,height,base,backup,catalog:catalog(themeRoot)};
}
function uploadMedia({root,themeRoot,data}){const role=media(themeRoot).find(r=>r.id===data.role);if(!role)throw Error('Такой картинки нет в текущей теме');const {png,width,height}=decode(data.png),backup=transaction(root,themeRoot,[{file:path.join(themeRoot,'media',role.file),content:png}]);return {role:role.id,width,height,backup};}
function removeItem({root,themeRoot,data}){
 const slot=String(data.slot||''),id=String(data.id||'');if(!slots.includes(slot)||!id||/[\\/\u0000]/.test(id))throw Error('Некорректный предмет');
 if(['classic','none'].includes(id))throw Error('Базовые слои нельзя удалить. Используй «Заменить PNG»');
 const item=catalog(themeRoot).slots[slot].find(i=>i.id===id);if(!item)throw Error('Предмет уже удалён или не найден');
 const dir=path.join(themeRoot,'assets',slot),files=fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(png|webp|gif|svg)$/i.test(e.name)&&e.name.slice(0,e.name.lastIndexOf('.'))===id).map(e=>path.join(dir,e.name));
 const manifest=read(path.join(themeRoot,'items.json'));if(manifest.items?.[slot])delete manifest.items[slot][id];
 const backup=transaction(root,themeRoot,[...files.map(file=>({file,content:null})),{file:path.join(themeRoot,'items.json'),content:JSON.stringify(manifest,null,2)+'\n'}]);
 return {slot,id,name:item.name,backup,catalog:catalog(themeRoot)};
}
module.exports={media,uploadItem,uploadMedia,removeItem};
