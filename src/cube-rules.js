export const faces=['U','R','F','D','L','B'];
export const colors={U:'#f7f8f2',R:'#ef454c',F:'#24bd85',D:'#ffd54a',L:'#ff8a36',B:'#438bfa'};
export const names={U:'Oben',R:'Rechts',F:'Vorne',D:'Unten',L:'Links',B:'Hinten'};
export const colorNames={U:'Weiß',R:'Rot',F:'Grün',D:'Gelb',L:'Orange',B:'Blau'};
export const normal={U:[0,1,0],R:[1,0,0],F:[0,0,1],D:[0,-1,0],L:[-1,0,0],B:[0,0,-1]};
export const grid = faces.flatMap(face=>Array.from({length:9},(_,i)=>{
 const r=Math.floor(i/3),c=i%3;
 const pos={U:[c-1,1,r-1],R:[1,1-r,1-c],F:[c-1,1-r,1],D:[c-1,-1,1-r],L:[-1,1-r,c-1],B:[1-c,1-r,-1]}[face];
 return {face,pos,n:normal[face]};
}));
export const inverse=m=>m.endsWith('2')?m:m.endsWith("'")?m[0]:m+"'";
export const angle=m=>(m.endsWith("'")?1:-1)*Math.PI/2*(m.endsWith('2')?2:1);
export const movesOf=s=>s.trim().split(/\s+/).filter(Boolean);
export const inverseSeq=seq=>[...seq].reverse().map(inverse);
export function scramble(length=18) {
 const result=[]; while(result.length<length){const f=faces[Math.floor(Math.random()*6)]; if(result.at(-1)?.[0]===f)continue;result.push(f+['', "'", '2'][Math.floor(Math.random()*3)]);}return result;
}
export function description(m){const f=m[0];return {title:names[f]+' drehen',direction:m.endsWith('2')?'180° · halbe Drehung':m.endsWith("'")?'90° · gegen den Uhrzeigersinn':'90° · im Uhrzeigersinn',detail:'Schau direkt auf die '+colorNames[f].toLowerCase()+(f==='L'?'farbene':'e')+' Mittelfläche. Drehe nur diese Ebene '+(m.endsWith('2')?'um eine halbe Runde.':m.endsWith("'")?'ein Viertel nach links.':'ein Viertel nach rechts.')};}
export function stickerCorrect(state){return [...state].filter((x,i)=>x===faces[Math.floor(i/9)]).length;}
export function fullFaces(state){return faces.filter((f,i)=>state.slice(i*9,i*9+9)===f.repeat(9)).length;}
export function rotateVector(v,n,a){const [x,y,z]=v,[u,w,t]=n,c=Math.cos(a),s=Math.sin(a),d=x*u+y*w+z*t;return [x*c+(w*z-t*y)*s+u*d*(1-c),y*c+(t*x-u*z)*s+w*d*(1-c),z*c+(u*y-w*x)*s+t*d*(1-c)].map(Math.round);}
export function geometricMove(state,move){const n=normal[move[0]],a=angle(move);const result=Array(54);grid.forEach((g,i)=>{const selected=g.pos.reduce((sum,v,j)=>sum+v*n[j],0)===1;const p=selected?rotateVector(g.pos,n,a):g.pos;const nn=selected?rotateVector(g.n,n,a):g.n;const j=grid.findIndex(h=>h.pos.join()===p.join()&&h.n.join()===nn.join());result[j]=state[i];});return result.join('');}


export const SOLVED=faces.map(f=>f.repeat(9)).join('');
export const validMove=m=>typeof m==='string'&&/^[URFDLB](?:2|\')?$/.test(m);
export const validMoves=(seq,max=10000)=>Array.isArray(seq)&&seq.length<=max&&seq.every(validMove);
const perms=Object.fromEntries(faces.flatMap(f=>['',"'",'2'].map(s=>{const m=f+s;const chars=Array.from({length:54},(_,i)=>String.fromCharCode(65+i)).join('');return [m,[...geometricMove(chars,m)].map(c=>c.charCodeAt(0)-65)];})));
export function applyMove(state,move){if(!validMove(move)||typeof state!=='string'||state.length!==54)throw Error('INVALID_CUBE_MOVE');return perms[move].map(i=>state[i]).join('');}
export function stateFromMoves(moves){if(!validMoves(moves))throw Error('INVALID_MOVE_SEQUENCE');return moves.reduce(applyMove,SOLVED);}
