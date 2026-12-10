'use strict';
const assert=require('node:assert/strict'),{Effects}=require('../engine/emotions.js');
const kinds=['drop','star','heart','puff','alarm','burst','anger','question','sleep','leaf','streak'];
function documentStub(){return {body:{append(){}},createElement(){const calls={images:0,rects:0},ctx={calls,save(){},restore(){},translate(){},rotate(){},clearRect(){},drawImage(){calls.images++;},fillRect(){calls.rects++;}};return {setAttribute(){},getContext(){return ctx;},remove(){}};}};}
module.exports=()=>{
 const body={id:'pet',mode:'walking',seed:1,size:106,radius:48,x:200,y:300,vx:100,vy:0};
 for(const disabled of kinds){const fx=new Effects({document:documentStub(),effects:{[disabled]:false}});for(const kind of kinds)fx.emit(body,kind,0,0);assert(!fx.state().kinds[disabled]);assert.equal(fx.particles.length,kinds.length-1);fx.destroy();}
 const fx=new Effects({document:documentStub(),effects:Object.fromEntries(kinds.map(k=>[k,false]))});
 for(const mode of ['dragging','lying','getting-up','air','walking','inspection']){body.mode=mode;body.vy=500;fx.impact(body,{speed:1000,axis:'x'});fx.step([body],.05,800,600);}
 for(const mood of ['angry','curious','sleepy','friendly','grazing','proud','playful']){body.mode='walking';body.social={mood};fx.step([body],.05,800,600);}
 assert.equal(fx.particles.length,0);assert.equal(fx.ctx.calls.images,0,'Disabled effects cannot bypass the selection through direct drawing');assert.equal(fx.ctx.calls.rects,0,'Disabled speed lines are also suppressed');
 fx.effects.heart=true;fx.emit(body,'heart',200,300);fx.draw([]);assert.equal(fx.particles.length,1);assert.equal(fx.ctx.calls.images,1);fx.effects.heart=false;fx.draw([]);assert.equal(fx.ctx.calls.images,1,'Previously emitted particles also obey the switches');fx.destroy();
};
