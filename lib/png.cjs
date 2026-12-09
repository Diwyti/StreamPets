'use strict';
const zlib=require('node:zlib');
const signature=Buffer.from([137,80,78,71,13,10,26,10]),MAX_BYTES=8*1024*1024;
const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc(bytes){let n=0xffffffff;for(const byte of bytes)n=table[(n^byte)&255]^(n>>>8);return (n^0xffffffff)>>>0;}
function inspect(png){
 if(!Buffer.isBuffer(png)||png.length>MAX_BYTES||png.length<57||!png.subarray(0,8).equals(signature))throw Error('Нужен настоящий PNG размером до 8 МБ');
 let offset=8,width=0,height=0,depth=0,color=0,interlace=0,ended=false,seenData=false,dataEnded=false,palette=false;const compressed=[];
 while(offset<png.length){
  if(offset+12>png.length)throw Error('PNG обрезан');const length=png.readUInt32BE(offset),end=offset+12+length;if(end>png.length)throw Error('PNG обрезан');
  const type=png.toString('ascii',offset+4,offset+8),data=png.subarray(offset+8,end-4);if(!/^[A-Za-z]{4}$/.test(type)||crc(png.subarray(offset+4,end-4))!==png.readUInt32BE(end-4))throw Error('PNG повреждён: неверная контрольная сумма');
  if(offset===8&&type!=='IHDR')throw Error('Нет заголовка PNG');
  if(type==='IHDR'){
   if(width||length!==13)throw Error('Некорректный заголовок PNG');width=data.readUInt32BE(0);height=data.readUInt32BE(4);depth=data[8];color=data[9];interlace=data[12];
   const depths={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};if(!width||!height||width>8192||height>8192||width*height>16*1024*1024)throw Error('PNG слишком большой: до 8192 px по стороне и до 16 млн пикселей');
   if(!depths[color]?.includes(depth)||data[10]||data[11]||interlace>1)throw Error('Неподдерживаемый заголовок PNG');
  }else if(type==='PLTE'){if(seenData||length<3||length%3||length>768)throw Error('Некорректная палитра PNG');palette=true;}
  else if(type==='IDAT'){if(dataEnded||color===3&&!palette)throw Error('Некорректные данные PNG');seenData=true;compressed.push(data);}
  else if(type==='IEND'){if(length||!seenData||end!==png.length)throw Error('Некорректное завершение PNG');ended=true;offset=end;break;}
  else {if(seenData)dataEnded=true;if(type==='acTL')throw Error('Нужен статичный PNG; анимированный APNG пока не поддерживается');if(type[0]===type[0].toUpperCase())throw Error('Неизвестный критический блок PNG');}
  offset=end;
 }
 if(!ended)throw Error('PNG обрезан');const channels={0:1,2:3,3:1,4:2,6:4}[color],passes=interlace?[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]],rows=[];let expected=0;
 for(const [x,y,dx,dy]of passes){const w=Math.ceil((width-x)/dx),h=Math.ceil((height-y)/dy);if(w<=0||h<=0)continue;const bytes=Math.ceil(w*channels*depth/8);rows.push([h,bytes]);expected+=(bytes+1)*h;}
 let raw;try{raw=zlib.inflateSync(Buffer.concat(compressed),{maxOutputLength:expected});}catch{throw Error('Не удалось прочитать пиксели PNG');}if(raw.length!==expected)throw Error('Неверный размер пикселей PNG');let p=0;for(const [count,bytes]of rows)for(let y=0;y<count;y++){if(raw[p]>4)throw Error('Некорректный фильтр PNG');p+=bytes+1;}
 return {width,height,bytes:png.length};
}
function decode(value){if(typeof value!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length>Math.ceil(MAX_BYTES/3)*4+40)throw Error('Выбери PNG до 8 МБ');const png=Buffer.from(value.slice(22),'base64');return {png,...inspect(png)};}
function chunk(type,data){const bytes=Buffer.from(type),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);bytes.copy(out,4);data.copy(out,8);out.writeUInt32BE(crc(Buffer.concat([bytes,data])),out.length-4);return out;}
function transparent(size=212){const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;return Buffer.concat([signature,chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(Buffer.alloc((size*4+1)*size))),chunk('IEND',Buffer.alloc(0))]);}
module.exports={inspect,decode,transparent,MAX_BYTES};
