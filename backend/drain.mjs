/** Work slots represent handlers, not sockets: abandoned clients cannot release
 * a slot while a write is still running. Probes remain accessible on saturation. */
export function createDrain({limit=128,monitor}={}){
 let active=0,draining=false,waiters=new Set();
 const signal=new AbortController();
 function acquire(){
  if(draining||active>=limit)return null;
  active++;monitor?.setWork(active);
  let released=false;
  return ()=>{if(released)return;released=true;active--;monitor?.setWork(active);if(!active)for(const done of waiters)done();};
 }
 function begin(){if(!draining){draining=true;monitor?.setDraining();signal.abort();}}
 function wait(){
  if(!active)return Promise.resolve();
  return new Promise(resolve=>{const done=()=>{waiters.delete(done);resolve();};waiters.add(done);});
 }
 return {acquire,begin,wait,signal:signal.signal,get draining(){return draining;},get active(){return active;}};
}
