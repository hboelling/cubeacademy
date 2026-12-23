import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {grid,colors,normal,angle} from './model.js';
const vec=a=>new THREE.Vector3(...a);
const unitZ=new THREE.Vector3(0,0,1);
export class CubeScene{
 constructor(host,onPick){
  this.host=host;this.onPick=onPick;this.scene=new THREE.Scene();
  this.camera=new THREE.PerspectiveCamera(36,1,.1,100);this.camera.position.set(6,5.1,7.7);
  this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));this.renderer.setClearColor(0,0);host.append(this.renderer.domElement);this.renderer.domElement.setAttribute("aria-label","Drehbarer 3D-Würfel");
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.enablePan=false;this.controls.minDistance=5.8;this.controls.maxDistance=15;this.controls.rotateSpeed=.7;this.controls.target.set(0,0,0);
  this.scene.add(new THREE.AmbientLight(0xffffff,2.1));const key=new THREE.DirectionalLight(0xffffff,2.4);key.position.set(5,8,7);this.scene.add(key);const fill=new THREE.DirectionalLight(0x9cbaff,1.3);fill.position.set(-5,2,-5);this.scene.add(fill);
  this.root=new THREE.Group();this.scene.add(this.root);this.hints=new THREE.Group();this.scene.add(this.hints);
  this.plastic=new THREE.MeshStandardMaterial({color:0x151b26,roughness:.5,metalness:.15});this.baseGeometry=new THREE.BoxGeometry(.965,.965,.965);
  const shape=new THREE.Shape(),r=.085,s=.405;shape.moveTo(-s+r,-s);shape.lineTo(s-r,-s);shape.quadraticCurveTo(s,-s,s,-s+r);shape.lineTo(s,s-r);shape.quadraticCurveTo(s,s,s-r,s);shape.lineTo(-s+r,s);shape.quadraticCurveTo(-s,s,-s,s-r);shape.lineTo(-s,-s+r);shape.quadraticCurveTo(-s,-s,-s+r,-s);
  this.stickerGeometry=new THREE.ShapeGeometry(shape,4);this.materials=Object.fromEntries(Object.entries(colors).map(([k,c])=>[k,new THREE.MeshStandardMaterial({color:c,roughness:.38,metalness:.02,side:THREE.FrontSide})]));
  this.obs=new ResizeObserver(()=>this.resize());this.obs.observe(host);this.resize();
  this.renderer.domElement.addEventListener('pointerdown',e=>{this.down={x:e.clientX,y:e.clientY};});
  this.renderer.domElement.addEventListener('pointerup',e=>{if(!this.down||Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)>7||this.animation)return;const rect=this.renderer.domElement.getBoundingClientRect();const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),this.camera);const obj=ray.intersectObjects(this.stickers||[],false)[0]?.object;if(obj)this.onPick(obj.userData.face,obj.userData.index);});
  this.renderer.setAnimationLoop(time=>this.frame(time));
 }
 resize(){const w=this.host.clientWidth,h=this.host.clientHeight;this.visible=!!(w&&h);if(!this.visible)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);}
 render(state){this.root.clear();this.cubies=[];this.stickers=[];const map=new Map();
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){if(!x&&!y&&!z)continue;const group=new THREE.Group();group.position.set(x,y,z);group.add(new THREE.Mesh(this.baseGeometry,this.plastic));group.userData.pos=[x,y,z];map.set([x,y,z].join(),group);this.root.add(group);this.cubies.push(group);}
  grid.forEach((g,i)=>{const sticker=new THREE.Mesh(this.stickerGeometry,this.materials[state[i]]);sticker.position.copy(vec(g.n).multiplyScalar(.486));sticker.quaternion.setFromUnitVectors(unitZ,vec(g.n));sticker.userData.face=g.face;sticker.userData.index=i;map.get(g.pos.join()).add(sticker);this.stickers.push(sticker);});
 }
 setHint(move,position){this.hints.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});this.hints.clear();
  if(position){const box=new THREE.BoxGeometry(1.02,1.02,1.02),edges=new THREE.EdgesGeometry(box);box.dispose();const outline=new THREE.LineSegments(edges,new THREE.LineBasicMaterial({color:0xffffff,depthTest:true}));outline.position.copy(vec(position));outline.renderOrder=12;this.hints.add(outline);}
  if(!move)return;
  const n=vec(normal[move[0]]);const plane=new THREE.Group();plane.position.copy(n.clone().multiplyScalar(1.63));plane.quaternion.setFromUnitVectors(unitZ,n);this.hints.add(plane);
  const dir=move.endsWith("'")?1:-1;const start=dir===1?-.7:2.4;const span=move.endsWith('2')?Math.PI*1.52:Math.PI*1.15;
  const points=[];for(let i=0;i<=56;i++){const t=start+dir*span*i/56;points.push(new THREE.Vector3(1.73*Math.cos(t),1.73*Math.sin(t),0));}
  const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),56,.032,8,false);
  const mat=new THREE.MeshBasicMaterial({color:0xd9fc72,transparent:true,opacity:.95,depthTest:false});const ring=new THREE.Mesh(tube,mat);ring.renderOrder=10;plane.add(ring);
  const end=points.at(-1),past=points.at(-3),d=end.clone().sub(past).normalize();const arrow=new THREE.Mesh(new THREE.ConeGeometry(.12,.34,12),mat.clone());arrow.position.copy(end).addScaledVector(d,.1);arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d);arrow.renderOrder=11;plane.add(arrow);
  // Four corner brackets locate the entire layer, independently of sticker colors.
  for(const x of [-1,1])for(const y of [-1,1]){const p=[new THREE.Vector3(x*1.55,y*1.18,0),new THREE.Vector3(x*1.55,y*1.55,0),new THREE.Vector3(x*1.18,y*1.55,0)];const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(p),new THREE.LineBasicMaterial({color:0xd9fc72,depthTest:false,transparent:true,opacity:.75}));line.renderOrder=9;plane.add(line);}
 }
 focus(face){const n=vec(normal[face]);const offset=Math.abs(n.y)>.5?new THREE.Vector3(2.6,0,3.8):new THREE.Vector3(n.z*2.7,2.6,-n.x*2.7);this.targetCamera=n.multiplyScalar(8).add(offset).normalize().multiplyScalar(10);}
 resetView(){this.targetCamera=new THREE.Vector3(6,5.1,7.7);}
 turn(move,duration=420){if(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches)duration=Math.min(duration,100);return new Promise(resolve=>{const n=vec(normal[move[0]]),pivot=new THREE.Group();this.root.add(pivot);for(const g of this.cubies){if(vec(g.userData.pos).dot(n)===1)pivot.attach(g);}this.animation={pivot,n,a:angle(move),duration,start:null,resolve};this.hints.visible=false;});}
 frame(t){if(!this.visible&&!this.animation)return;if(this.targetCamera){this.camera.position.lerp(this.targetCamera,.12);if(this.camera.position.distanceTo(this.targetCamera)<.03)this.targetCamera=null;}
  const a=this.animation;if(a){if(a.start===null)a.start=t;const u=Math.min((t-a.start)/a.duration,1);const ease=u*u*(3-2*u);a.pivot.quaternion.setFromAxisAngle(a.n,a.a*ease);if(u===1){this.animation=null;this.hints.visible=true;a.resolve();}}
  if(this.hints.children.length)this.hints.children.at(-1).scale.setScalar(1+Math.sin(t/370)*.018);
  this.controls.update();this.renderer.render(this.scene,this.camera);
 }
 dispose(){if(this.disposed)return;this.disposed=true;this.obs.disconnect();this.renderer.setAnimationLoop(null);this.controls.dispose();this.animation?.resolve();this.animation=null;this.hints.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.baseGeometry.dispose();this.stickerGeometry.dispose();this.plastic.dispose();Object.values(this.materials).forEach(m=>m.dispose());this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();}
}
