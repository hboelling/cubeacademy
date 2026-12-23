import {grid,colors,normal,angle} from './model.js';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,n)=>a.map(v=>v*n),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rot=(v,n,a)=>add(add(mul(v,Math.cos(a)),mul(cross(n,v),Math.sin(a))),mul(n,dot(n,v)*(1-Math.cos(a))));
const basis=n=>Math.abs(n[1])===1?[[1,0,0],[0,0,n[1]===1?-1:1]]:[[n[2],0,-n[0]],[0,1,0]];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function shade(hex,k){return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');}
function inside(x,y,poly){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
export class CanvasCubeScene{
 constructor(host,onPick){this.host=host;this.onPick=onPick;this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-label','Drehbarer 3D-Würfel');host.append(this.canvas);this.ctx=this.canvas.getContext('2d');if(!this.ctx)throw Error('Canvas nicht verfügbar');this.yaw=.63;this.pitch=.46;this.distance=9;this.state='';this.hit=[];this.resizeObs=new ResizeObserver(()=>this.resize());this.resizeObs.observe(host);this.resize();
 this.canvas.addEventListener('pointerdown',e=>{this.drag={x:e.clientX,y:e.clientY,a:e.clientX,b:e.clientY};this.target=null;this.canvas.setPointerCapture(e.pointerId);});
 this.canvas.addEventListener('pointermove',e=>{if(!this.drag)return;this.yaw-=(e.clientX-this.drag.x)*.008;this.pitch=clamp(this.pitch+(e.clientY-this.drag.y)*.008,-1.47,1.47);this.drag.x=e.clientX;this.drag.y=e.clientY;});
 this.canvas.addEventListener('pointerup',e=>{const d=this.drag;this.drag=null;if(!d||this.anim||Math.hypot(e.clientX-d.a,e.clientY-d.b)>7)return;const rect=this.canvas.getBoundingClientRect();const hit=[...this.hit].reverse().find(p=>inside(e.clientX-rect.left,e.clientY-rect.top,p.poly));if(hit)this.onPick(hit.face,hit.index);});
 this.canvas.addEventListener('pointercancel',()=>this.drag=null);this.canvas.addEventListener('wheel',e=>{e.preventDefault();this.distance=clamp(this.distance+e.deltaY*.008,6,14);},{passive:false});
 this.loop=t=>{this.frame(t);this.raf=requestAnimationFrame(this.loop);};this.raf=requestAnimationFrame(this.loop);
 }
 resize(){this.w=this.host.clientWidth;this.h=this.host.clientHeight;this.dpr=Math.min(devicePixelRatio,2);this.canvas.width=this.w*this.dpr;this.canvas.height=this.h*this.dpr;}
 render(state){this.state=state;this.parts=[];const map=new Map(grid.map((g,i)=>[g.pos.join()+':'+g.n.join(),state[i]]));for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){if(!x&&!y&&!z)continue;const p=[x,y,z];for(const [f,n] of Object.entries(normal)){this.parts.push({p,n,f,c:map.get(p.join()+':'+n.join())});}}}
 setHint(m,position){this.hint=m;this.tracked=position;}
 resetView(){this.target=[.63,.46];this.distance=9;}
 focus(f){const n=normal[f];if(n[1])this.target=[.55,n[1]*1.18];else {const a=Math.atan2(n[0],n[2]);this.target=[this.yaw+Math.atan2(Math.sin(a-this.yaw),Math.cos(a-this.yaw)),.23];}}
 turn(move,duration=420){if(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches)duration=Math.min(duration,100);return new Promise(resolve=>{this.anim={n:normal[move[0]],a:angle(move),duration,start:null,resolve};});}
 frame(t){if(!this.w||!this.h)return;if(this.target){this.yaw+=(this.target[0]-this.yaw)*.12;this.pitch+=(this.target[1]-this.pitch)*.12;if(Math.abs(this.target[0]-this.yaw)+Math.abs(this.target[1]-this.pitch)<.005)this.target=null;}
 let a=0,axis=null,finished=null;if(this.anim){const an=this.anim;if(an.start===null)an.start=t;let u=Math.min((t-an.start)/an.duration,1);a=an.a*u*u*(3-2*u);axis=an.n;if(u===1)finished=an;}
 const f=[Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch)],right=[Math.cos(this.yaw),0,-Math.sin(this.yaw)],up=cross(f,right);const scale=Math.min(this.w,this.h)*1.62;
 const project=p=>{const z=dot(p,f),d=scale/(this.distance-z);return [this.w/2+dot(p,right)*d,this.h/2-dot(p,up)*d,z];};
 const ctx=this.ctx;ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.clearRect(0,0,this.w,this.h);
 const shadow=ctx.createRadialGradient(this.w/2,this.h*.84,4,this.w/2,this.h*.84,Math.min(this.w,this.h)*.34);shadow.addColorStop(0,'#0006');shadow.addColorStop(1,'#0000');ctx.save();ctx.translate(this.w/2,this.h*.84);ctx.scale(1,.27);ctx.translate(-this.w/2,-this.h*.84);ctx.fillStyle=shadow;ctx.fillRect(0,0,this.w,this.h*2);ctx.restore();
 const list=[];for(const part of this.parts||[]){const {p,n,f:face,c}=part;if(!c&&!this.anim)continue;const [u,v]=basis(n);const active=axis&&dot(p,axis)===1;const transform=q=>active?rot(q,axis,a):q;const nn=transform(n),center=transform(add(p,mul(n,.487)));if(dot(nn,add(mul(f,this.distance),mul(center,-1)))<=0)continue;
 const poly=(s,round)=>{const k=s-round;const pts=round?[[s,k],[k,s],[-k,s],[-s,k],[-s,-k],[-k,-s],[k,-s],[s,-k]]:[[s,s],[-s,s],[-s,-s],[s,-s]];return pts.map(([i,j])=>project(transform(add(add(add(p,mul(n,.487)),mul(u,i)),mul(v,j)))));};
 list.push({face,c,index:c?grid.findIndex(g=>g.face===face&&g.pos.join()===p.join()):-1,tracked:!this.anim&&this.tracked?.join()===p.join(),depth:dot(center,f),body:poly(.49,0),sticker:poly(.407,.055),light:clamp(.76+dot(nn,[.2,.53,.42])*.28,.67,1)});
 }
 list.sort((a,b)=>a.depth-b.depth);this.hit=[];
 const fill=(p,color,stroke)=>{ctx.beginPath();p.forEach((v,i)=>i?ctx.lineTo(v[0],v[1]):ctx.moveTo(v[0],v[1]));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}};
 for(const p of list){fill(p.body,'#151c27','#080c13');if(p.c){fill(p.sticker,shade(colors[p.c],p.light),p.tracked?'#fff':'#ffffff25');if(p.tracked){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();}this.hit.push({face:p.face,index:p.index,poly:p.sticker});}}
 if(this.hint&&!this.anim){const n=normal[this.hint[0]],[u,v]=basis(n),dir=this.hint.endsWith("'")?1:-1,start=dir===1?-.7:2.4,span=this.hint.endsWith('2')?Math.PI*1.52:Math.PI*1.15;
 const pts=[];for(let i=0;i<55;i++){const t=start+dir*span*i/54;const r=1.69+Math.sin(performance.now()/400)*.025;pts.push(project(add(mul(n,1.65),add(mul(u,r*Math.cos(t)),mul(v,r*Math.sin(t))))));}
 ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.lineWidth=3.5;ctx.strokeStyle='#d8fb72';ctx.lineCap='round';ctx.shadowColor='#182013';ctx.shadowBlur=5;ctx.stroke();const e=pts.at(-1),q=pts.at(-4),theta=Math.atan2(e[1]-q[1],e[0]-q[0]);fill([e,[e[0]-17*Math.cos(theta-.45),e[1]-17*Math.sin(theta-.45)],[e[0]-17*Math.cos(theta+.45),e[1]-17*Math.sin(theta+.45)]],'#d8fb72');ctx.shadowBlur=0;
 }
 if(finished){this.anim=null;finished.resolve();}
 }
 dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);this.resizeObs.disconnect();this.anim?.resolve();this.anim=null;this.canvas.remove();}
}
