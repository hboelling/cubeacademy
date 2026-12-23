import {readdir,readFile,writeFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export async function collectBuildFiles(directory){
 const root=resolve(directory),entries=Object.create(null);
 async function walk(dir){
  for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
   const file=resolve(dir,entry.name),rel=relative(root,file).replaceAll('\\','/');
   if(entry.isDirectory())await walk(file);
   else if(entry.isFile()){
    if(rel==='build-manifest.json')continue;
    const bytes=await readFile(file);
    entries[rel]={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
   }else throw Error('BUILD_ENTRY_INVALID');
  }
 }
 if(!(await lstat(root)).isDirectory())throw Error('BUILD_ENTRY_INVALID');
 await walk(root);
 return entries;
}
export async function buildManifest(directory){
 const root=resolve(directory),files=await collectBuildFiles(root);
 const manifest={version:1,files};
 await writeFile(resolve(root,'build-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 return manifest;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const result=await buildManifest(fileURLToPath(new URL('../dist/',import.meta.url)));
 console.log('Build manifest:',Object.keys(result.files).length,'files');
}
