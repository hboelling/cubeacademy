/** objyDB collection grants, per native permissions contract. App accounts in
 * players are business records (passwordHash, not native password). */
import {definitions} from './templates.mjs';
export const SERVICE_READ=Object.freeze(definitions.map(d=>d.name).sort());
export const SERVICE_WRITE=Object.freeze(SERVICE_READ.filter(c=>c!=='academyConfig'));
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&[...a].sort().every((v,i)=>v===b[i]);
export function strictServiceUser(user,username){
 return !!user&&user.username===username&&(user.admin===undefined||user.admin===false)&&String(user.role||'').toLowerCase()!=='admin'&&
  Object.keys(user.collectionPermissions||{}).length===2&&same(user.collectionPermissions?.read,SERVICE_READ)&&same(user.collectionPermissions?.write,SERVICE_WRITE)&&
  (!Object.hasOwn(user,'permissions')||Array.isArray(user.permissions)&&!user.permissions.length);
}
export function serviceUserObject(username,password){
 return {username,password,collectionPermissions:{read:[...SERVICE_READ],write:[...SERVICE_WRITE]}};
}
