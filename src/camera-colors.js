// Analyze only nine small center patches of a centered square. No image bytes leave the device.
export const sampleSquare=(w,h)=>{const size=Math.min(w,h)*.75;return {x:(w-size)/2,y:(h-size)/2,size};};
export function classifyColor(r,g,b){
 const max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min,s=max?delta/max:0;
 if(max<65)return {color:'?',confidence:0};
 if(s<.19)return {color:max>=100?'U':'?',confidence:max>=100?Math.min(1,(.19-s)*5+.4):0};
 if(s<.31)return {color:'?',confidence:0};
 let hue=0;if(max===r)hue=60*((g-b)/delta%6);else if(max===g)hue=60*((b-r)/delta+2);else hue=60*((r-g)/delta+4);hue=(hue+360)%360;
 const ranges=[['R',0,13],['L',13,43],['D',43,78],['F',78,177],['B',177,267],['R',330,360]];
 const range=ranges.find(([,lo,hi])=>hue>=lo&&hue<hi);if(!range)return {color:'?',confidence:0};
 const [color,lo,hi]=range,margin=color==='R'?Math.min((hue+30)%360,(13-hue+360)%360):Math.min(hue-lo,hi-hue);const confidence=Math.min(1,.48+margin/35+s*.12);return {color,confidence};
}
export function sampleFace(image){
 const {width:w,height:h,data}=image;if(!w||!h||data?.length!==w*h*4)throw Error('Ungültiges Bild');const sq=sampleSquare(w,h),cell=sq.size/3,patch=Math.max(1,Math.floor(cell*.16));
 return Array.from({length:9},(_,i)=>{const x=Math.round(sq.x+(i%3+.5)*cell),y=Math.round(sq.y+(Math.floor(i/3)+.5)*cell),channels=[[],[],[]],step=Math.max(1,Math.floor(patch/7));for(let yy=Math.max(0,y-patch);yy<=Math.min(h-1,y+patch);yy+=step)for(let xx=Math.max(0,x-patch);xx<=Math.min(w-1,x+patch);xx+=step){const j=(yy*w+xx)*4;for(let c=0;c<3;c++)channels[c].push(data[j+c]);}const rgb=channels.map(a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)]);const result=classifyColor(...rgb);return {...result,rgb};});
}
