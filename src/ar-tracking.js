// Frontal, axis-aligned face registration from sticker colors and dark grid seams.
// No 3D pose claim: ambiguous, tilted or unsupported surfaces are not registered.
import {classifyColor} from './camera-colors.js';
import {rotateFace} from './physical-rules.js';
const rgbAt=({data,width},x,y)=>{const i=(Math.round(y)*width+Math.round(x))*4;return [data[i],data[i+1],data[i+2]];};
const dark=(im,x,y)=>Math.max(...rgbAt(im,x,y))<85;
function orientations(stickers){const out=[];let s=stickers;for(let i=0;i<4;i++){out.push(s);s=rotateFace([...s]).join('');}return out;}
function inspect(im,x,y,size,patterns){
 if(x<1||y<1||x+size>=im.width-1||y+size>=im.height-1)return null;
 const cell=size/3,found=[];
 for(let i=0;i<9;i++){const cx=x+(i%3+.5)*cell,cy=y+(Math.floor(i/3)+.5)*cell;const r=classifyColor(...rgbAt(im,cx,cy));if(r.confidence<.62)return null;found.push(r.color);}
 if(!patterns.includes(found.join('')))return null;
 // Two horizontal and two vertical seams; sample the middle of every neighboring pair.
 let seams=0;for(let i=1;i<=2;i++)for(let j=0;j<3;j++){if(dark(im,x+i*cell,y+(j+.5)*cell))seams++;if(dark(im,x+(j+.5)*cell,y+i*cell))seams++;}
 if(seams<10)return null;
 // Four dark outer edges (not arbitrary background color patches).
 let edges=0;for(let j=0;j<3;j++){const v=(j+.5)*cell;if(dark(im,x,y+v))edges++;if(dark(im,x+size,y+v))edges++;if(dark(im,x+v,y))edges++;if(dark(im,x+v,y+size))edges++;}
 if(edges<8)return null;
 return {x,y,size,score:seams*2+edges};
}
export function locateFace(im,stickers,previous=null){
 if(!im||im.data?.length!==im.width*im.height*4||!stickers||stickers.length!==9)return null;
 const patterns=orientations(stickers),short=Math.min(im.width,im.height),step=short*.025;let best=null;
 const consider=(x,y,s)=>{if(s<short*.35||s>short*.93)return;const hit=inspect(im,x,y,s,patterns);if(hit&&(!best||hit.score>best.score||hit.score===best.score&&previous&&Math.abs(hit.x-previous.x)+Math.abs(hit.y-previous.y)+Math.abs(hit.size-previous.size)<Math.abs(best.x-previous.x)+Math.abs(best.y-previous.y)+Math.abs(best.size-previous.size)))best=hit;};
 if(previous)for(const a of [-1,0,1])for(const b of [-1,0,1])for(const c of [-1,0,1])consider(previous.x+a*step,previous.y+b*step,previous.size+c*step);
 if(!best)for(let f=.4;f<=.901;f+=.025){const s=f*short;for(let dx=-.2;dx<=.201;dx+=.025)for(let dy=-.2;dy<=.201;dy+=.025)consider((im.width-s)/2+dx*short,(im.height-s)/2+dy*short,s);}
 if(!best)return null;
 const first=best;for(const a of [-1,0,1])for(const b of [-1,0,1])for(const c of [-1,0,1])consider(first.x+a*step/2,first.y+b*step/2,first.size+c*step/2);
 return best;
}
export function overlayStyle(box,w,h){return {width:box.size/w*100+'%',height:box.size/h*100+'%',left:box.x/w*100+'%',top:box.y/h*100+'%'};}
/** Screen coordinate clockwise = increasing angle. Returns the exact requested travel. */
export function turnArc(move,progress=1){const direction=move.endsWith("'")?-1:1,travel=(move.endsWith('2')?Math.PI:Math.PI/2)*direction;return {start:-Math.PI/2,end:-Math.PI/2+travel*Math.max(0,Math.min(1,progress)),direction,travel};}
