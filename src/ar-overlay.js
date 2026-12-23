import {ref,onMounted,onUnmounted,watch} from 'vue';
import {turnArc} from './ar-tracking.js';
// Native canvas renders a direction indicator over the registered 3×3 square.
export const ArOverlay={props:{move:String,level:Number},setup(props){
 const canvas=ref(null);let raf=0,start=0;const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 function paint(time){const c=canvas.value;if(!c)return;const ctx=c.getContext('2d');const w=300;ctx.clearRect(0,0,w,w);if(props.level>1&&props.move){
 const p=reduced?1:Math.min(1,Math.max(.15,((time-start)%2200)/1450));const a=turnArc(props.move,p);const radius=99,cx=150,cy=150;
 if(props.level===3){ctx.fillStyle='#c9fc6b18';ctx.fillRect(4,4,292,292);ctx.strokeStyle='#c9fc6bba';ctx.lineWidth=3;ctx.strokeRect(4,4,292,292);}
 const endX=cx+radius*Math.cos(a.end),endY=cy+radius*Math.sin(a.end),tangent=a.end+a.direction*Math.PI/2;
 const stroke=(color,width)=>{ctx.beginPath();ctx.arc(cx,cy,radius,a.start,a.end,a.direction<0);ctx.lineWidth=width;ctx.lineCap='round';ctx.strokeStyle=color;ctx.stroke();ctx.beginPath();ctx.moveTo(endX,endY);ctx.lineTo(endX-27*Math.cos(tangent-.55),endY-27*Math.sin(tangent-.55));ctx.moveTo(endX,endY);ctx.lineTo(endX-27*Math.cos(tangent+.55),endY-27*Math.sin(tangent+.55));ctx.stroke();};stroke('#101824',17);stroke('#d7ff70',10);
 if(props.level===3){ctx.fillStyle='#101824e8';ctx.beginPath();ctx.roundRect(104,127,92,46,12);ctx.fill();ctx.font='bold 23px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#d7ff70';ctx.fillText(props.move.endsWith('2')?'180°':'90°',150,150);}
 }
 if(!reduced)raf=requestAnimationFrame(paint);
 }
 function restart(){cancelAnimationFrame(raf);start=performance.now();paint(start);}
 onMounted(restart);watch(()=>[props.move,props.level],restart);onUnmounted(()=>cancelAnimationFrame(raf));return {canvas};
},template:'<canvas ref="canvas" class="ar-overlay" width="300" height="300" aria-hidden="true"></canvas>'};
