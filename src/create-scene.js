import {CubeScene} from './scene.js';
import {CanvasCubeScene} from './canvas-scene.js';

// Every mode uses the same WebGL fallback and cleanup behavior.
export function createScene(host,onPick){
 try{return new CubeScene(host,onPick);}
 catch{
  host.replaceChildren();
  return new CanvasCubeScene(host,onPick);
 }
}
