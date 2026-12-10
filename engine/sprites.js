(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DWSheepSprites=factory();})(globalThis,()=>{
 'use strict';
 const slots=['body','head','accessory'];const layerSettings=()=>globalThis.StreamPetsBoot?.theme?.layers||{};const canvasSize=Number(globalThis.StreamPetsBoot?.theme?.canvas?.width)||212;
 // The bottom width×width square is the original costume canvas. Additional
 // head rows extend upwards; previews fit the entire stack with one scale.
 function skin(el,outfit={},catalog={},options={}){
  const resident=globalThis.StreamPetsBoot?.resident,fixed=resident&&outfit.__resident===resident.key?resident:null,source=fixed?fixed.slots:catalog,layers=fixed?fixed.layers:layerSettings(),canvas=fixed?fixed.canvas.width:canvasSize;
  el.classList.add('dw-sheep-sprite');el.style.overflow='visible';
  const measure=()=>{
   const head=el.querySelector('img[data-slot=head]'),ratio=head?.naturalWidth>0?head.naturalHeight/head.naturalWidth:1,extent=Math.max(1,ratio),scale=options.fit?1/extent:1;
   el.dataset.sheepRatio=String(extent);
   for(const img of el.querySelectorAll('img[data-slot]')){const layer=layers[img.dataset.slot]||{},factor=Number(layer.scale)||1;
    Object.assign(img.style,{position:'absolute',inset:'auto',left:((1-scale)*50+(Number(layer.x)||0)/canvas*scale*100)+'%',bottom:((Number(layer.y)||0)/canvas*scale*100)+'%',top:'auto',right:'auto',width:scale*100*factor+'%',height:scale*100*factor*(img.dataset.slot==='head'?ratio:1)+'%',objectFit:'fill',imageRendering:fixed?.imageRendering||globalThis.StreamPetsBoot?.appearance?.imageRendering||'pixelated',zIndex:String(layer.zIndex||1)});
   }
   options.changed?.({ratio:extent,headRatio:ratio,scale});
  };
  for(const slot of slots){
   const id=fixed?(slot==='accessory'?'none':'classic'):outfit[slot]||(slot==='accessory'?'none':'classic'),item=(source[slot]||[]).find(i=>i.id===id)||(source[slot]||[]).find(i=>i.id==='classic');let img=el.querySelector('img[data-slot='+slot+']');
   if(!item?.url){img?.remove();continue;}
   if(!img){img=el.ownerDocument.createElement('img');img.dataset.slot=slot;img.alt='';img.draggable=false;el.append(img);}
   img.onload=measure;
   img.onerror=()=>{const fallback=(source[slot]||[]).find(i=>i.id==='classic');if(fallback?.url&&img.getAttribute('src')!==fallback.url)img.src=fallback.url;else{img.hidden=true;measure();}};
   if(img.getAttribute('src')!==item.url){img.hidden=false;img.src=item.url;}
  }
  measure();return el;
 }
 function hit({x,y,size=106,angle=0,impactX=0,impactY=0},point,ratio=1){
  const dx=(point.x-x)/Math.max(.1,1+impactX),dy=(point.y-y)/Math.max(.1,1+impactY),cos=Math.cos(angle),sin=Math.sin(angle),localX=cos*dx+sin*dy,localY=-sin*dx+cos*dy;
  return Math.abs(localX)<=size*.58&&localY>=size*.5-size*Math.max(1,ratio)-27&&localY<=size*.55;
 }
 // Bend the assembled layers together, keeping hats and accessories attached.
 // The source is cached; only narrow columns move while the pet is walking.
 class Swim{
  constructor(el,{base=canvasSize,reverse=false}={}){
   this.el=el;this.base=base;this.reverse=reverse;this.weight=0;this.phase=0;this.dirty=true;this.ready=false;
   this.canvas=el.ownerDocument.createElement('canvas');this.canvas.className='pet-swim-canvas';this.canvas.setAttribute('aria-hidden','true');
   Object.assign(this.canvas.style,{position:'absolute',pointerEvents:'none',display:'none'});el.append(this.canvas);
   this.source=el.ownerDocument.createElement('canvas');this.onLoad=()=>this.invalidate();el.addEventListener('load',this.onLoad,true);el.addEventListener('error',this.onLoad,true);
  }
  invalidate(){this.dirty=true;}
  compose(){
   const images=[...this.el.querySelectorAll('img[data-slot]')].filter(img=>!img.hidden);
   if(!images.length||images.some(img=>!img.complete||!img.naturalWidth))return false;
   const base=this.base,number=v=>parseFloat(v)||0,layers=images.map(img=>{const w=number(img.style.width)*base/100,h=number(img.style.height)*base/100;return {img,x:number(img.style.left)*base/100,y:base-number(img.style.bottom)*base/100-h,w,h,z:number(img.style.zIndex)};}).sort((a,b)=>a.z-b.z);
   const left=Math.floor(Math.min(0,...layers.map(l=>l.x))),top=Math.floor(Math.min(0,...layers.map(l=>l.y))),right=Math.ceil(Math.max(base,...layers.map(l=>l.x+l.w))),bottom=Math.ceil(Math.max(base,...layers.map(l=>l.y+l.h)));
   this.source.width=right-left;this.source.height=bottom-top;const context=this.source.getContext('2d');
   this.smooth=layers.some(l=>l.img.style.imageRendering!=='pixelated');context.imageSmoothingEnabled=this.smooth;
   for(const l of layers)context.drawImage(l.img,l.x-left,l.y-top,l.w,l.h);
   this.pad=Math.ceil(base*.03)+2;this.left=left;this.canvas.width=this.source.width;this.canvas.height=this.source.height+this.pad*2;
   Object.assign(this.canvas.style,{left:left/base*100+'%',top:(top-this.pad)/base*100+'%',width:this.source.width/base*100+'%',height:this.canvas.height/base*100+'%',display:''});
   this.el.dataset.swimming='true';this.dirty=false;this.ready=true;return true;
  }
  step(body,dt=1/60,reducedMotion=false){
   const wasDirty=this.dirty;
   if(this.dirty&&!this.compose()){this.canvas.style.display='none';delete this.el.dataset.swimming;this.ready=false;return;}
   const speed=Math.abs(body.vx),target=!reducedMotion&&body.mode==='walking'&&speed>2?Math.min(1,speed/22):0,previous=this.weight;
   this.weight+=(target-this.weight)*(1-Math.exp(-Math.min(.05,dt)*12));if(this.weight<.001)this.weight=0;
   if(!wasDirty&&!previous&&!this.weight)return;
   this.phase+=Math.min(.05,dt)*(5.5+Math.min(speed,80)*.025);
   const context=this.canvas.getContext('2d'),width=this.source.width,height=this.source.height;context.clearRect(0,0,this.canvas.width,this.canvas.height);context.imageSmoothingEnabled=this.smooth;
   const amplitude=this.base*.025*this.weight;
   if(!amplitude){context.drawImage(this.source,0,this.pad);return;}
   for(let x=0;x<width;x+=2){const u=Math.max(0,Math.min(1,(x+this.left)/this.base)),tail=this.reverse?u:1-u,offset=Math.sin(this.phase-u*Math.PI*2*.85)*amplitude*(.35+.65*tail),slice=Math.min(2,width-x);context.drawImage(this.source,x,0,slice,height,x,this.pad+offset,slice,height);}
  }
  destroy(){this.el.removeEventListener('load',this.onLoad,true);this.el.removeEventListener('error',this.onLoad,true);delete this.el.dataset.swimming;this.canvas.remove();}
 }
 return {skin,hit,Swim};
});
