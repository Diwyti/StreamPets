'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const packageRoot=path.resolve(__dirname,'..');
function fixture(){const root=fs.mkdtempSync(path.join(os.tmpdir(),'StreamPets-'));for(const dir of ['config','themes','docs','streamerbot','engine'])fs.cpSync(path.join(packageRoot,dir),path.join(root,dir),{recursive:true});fs.copyFileSync(path.join(root,'config/settings.example.json'),path.join(root,'config/settings.json'));return root;}
function remove(root){assert(path.resolve(root).startsWith(path.join(path.resolve(os.tmpdir()),'StreamPets-')),'Unsafe test cleanup path');fs.rmSync(root,{recursive:true,force:true});}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
module.exports={fixture,remove,wait,packageRoot};
