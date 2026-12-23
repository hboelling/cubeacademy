import Cube from '../vendor/cubejs/index.js';
export * from './cube-rules.js';
export function createCube(seq=[]){const cube=new Cube();if(seq.length)cube.move(seq.join(' '));return cube;}
export {Cube};
