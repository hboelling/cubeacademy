import http from 'node:http';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
export async function makeMockObjy(){
 const databases=new Map([['_global',new Map()]]),calls=[];
 const json=(res,status,value,headers={})=>{res.writeHead(status,{'Content-Type':'application/json',...headers});res.end(JSON.stringify(value));};
 const server=http.createServer(async(req,res)=>{
  const raw=[];for await(const c of req)raw.push(c);const body=raw.length?JSON.parse(Buffer.concat(raw)):undefined;
  const path=req.url.split('/').filter(Boolean).map(decodeURIComponent);const [,db,c,operation,id]=path;
  calls.push({method:req.method,path:req.url,cas:req.headers['x-objydb-cas'],ifVersion:req.headers['x-objydb-if-version']});
  if(c==='users'&&operation==='auth'&&req.method==='POST'){const account=[...(databases.get(db)?.get(c)?.items?.values()||[])].find(x=>x.data.username===body.username)?.data;const user=account?Object.fromEntries(Object.entries(account).filter(([k])=>k!=='password')):{username:body.username,role:'admin'};return json(res,200,{accessToken:'token-'+db,expiresIn:3600,user});}
  if(db==='databases'){
   if(req.headers.authorization!=='Bearer token-_global')return json(res,403,{error:'permission'});
   if(req.method==='GET')return json(res,200,{databases:[...databases.keys()]});
   if(req.method==='POST'){if(databases.has(body.name))return json(res,409,{error:'duplicate'});databases.set(body.name,new Map([['users',{meta:{indexes:['username']},items:new Map()}]]));return json(res,200,{name:body.name,created:true,meta:body.meta});}
  }
  if(!['Bearer token-_global','Bearer token-'+db].includes(req.headers.authorization))return json(res,401,{error:'auth'});
  const database=databases.get(db);if(!database)return json(res,404,{error:'db'});
  if(c==='collections'){
   if(req.method==='GET')return json(res,200,{database:db,collections:[...database.keys()]});
   if(req.method==='POST'){if(database.has(body.name))return json(res,409,{error:'duplicate'});database.set(body.name,{meta:body.meta,items:new Map()});return json(res,200,{name:body.name,created:true,meta:body.meta});}
  }
  const collection=database.get(c);if(!collection)return json(res,404,{error:'collection'});
  if(operation==='meta'){if(req.method==='GET')return json(res,200,collection.meta);if(req.method==='PUT'){collection.meta=body;return json(res,200,body);}}
  if(operation==='search'&&req.method==='POST'){
   const matches=(row,query)=>Object.entries(query).filter(([k])=>!k.startsWith('$')).every(([k,v])=>{
    const a=row[k];if(v&&typeof v==='object'&&!Array.isArray(v)){
     if('$in' in v)return v.$in.includes(a);
     if('$gt' in v)return a>v.$gt;
     if('$lte' in v)return a<=v.$lte;
     if('$elemMatch' in v)return Array.isArray(a)&&a.some(x=>matches(x,v.$elemMatch));
    }
    return a===v;
   });
   const rows=[...collection.items.values()].map(x=>x.data).filter(x=>matches(x,body)).sort((a,b)=>a._id<b._id?-1:a._id>b._id?1:0);
   return json(res,200,rows.slice(body.$skip||0,(body.$skip||0)+Math.min(body.$limit||250,250)));
  }
  if(operation!=='object')return json(res,404,{error:'unknown'});
  if(req.method==='POST'){if(c==='users'&&!body._id)body._id=randomUUID();if(collection.items.has(body._id))return json(res,409,{error:'duplicate'});collection.items.set(body._id,{data:structuredClone(body),version:randomUUID()});return json(res,200,body);}
  const row=collection.items.get(id);
  if(req.method==='GET'){if(!row)return json(res,404,{error:'missing'});if(req.headers['x-objydb-cas']!=='1')return json(res,400,{error:'CAS required by test'});return json(res,200,row.data,{'X-ObjyDB-Version':row.version});}
  if(req.method==='PUT'||req.method==='DELETE'){
   if(!row||req.headers['x-objydb-if-version']!==row.version)return json(res,412,{error:'version mismatch'});
   if(req.method==='DELETE'){collection.items.delete(id);res.writeHead(204);return res.end();}
   const replacement={data:{...structuredClone(body),_id:id},version:randomUUID()};collection.items.set(id,replacement);return json(res,200,replacement.data,{'X-ObjyDB-Version':replacement.version});
  }
  return json(res,404,{error:'unknown'});
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 return {url:'http://127.0.0.1:'+server.address().port,calls,databases,close:()=>new Promise(ok=>{server.close(ok);server.closeAllConnections?.();})};
}
