// Encrypted local store. No network, no writes under a Git checkout.
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {constants,existsSync,lstatSync,statSync,fstatSync,realpathSync,openSync,closeSync,readFileSync,writeFileSync,fsyncSync,renameSync,unlinkSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {MemoryEvidenceStore} from './evidence.mjs';
import {validateContract} from './validate.mjs';

const aad=Buffer.from('PIE private store v1');
export function privateDirectory(path){
 const absolute=resolve(path);
 if(!existsSync(absolute)||lstatSync(absolute).isSymbolicLink())throw Error('Use an existing private directory');
 const dir=realpathSync(absolute),st=statSync(dir);
 if(!st.isDirectory()||typeof process.getuid!=='function'||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('Store must be owned by caller with mode 0700');
 for(let p=dir;;p=dirname(p)){
  if(existsSync(join(p,'.git')))throw Error('Store must be outside all Git checkouts');
  if(dirname(p)===p)break;
 }
 return dir;
}
export function keyFromHex(hex){
 if(typeof hex!=='string'||! /^[0-9a-f]{64}$/i.test(hex))throw Error('Set a 32-byte store key');
 return Buffer.from(hex,'hex');
}
function seal(state,key){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(aad);
 const data=Buffer.concat([c.update(JSON.stringify(state),'utf8'),c.final()]);
 return JSON.stringify({version:1,iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),ciphertext:data.toString('base64')})+'\n';
}
function unseal(envelope,key){
 const e=JSON.parse(envelope);
 if(e.version!==1)throw Error('Unsupported store version');
 const iv=Buffer.from(e.iv,'base64'),tag=Buffer.from(e.tag,'base64');
 if(iv.length!==12||tag.length!==16)throw Error('Invalid encrypted envelope');
 const d=createDecipheriv('aes-256-gcm',key,iv);d.setAAD(aad);d.setAuthTag(tag);
 return JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext,'base64')),d.final()]).toString('utf8'));
}
export function readSecure(path){
 const before=lstatSync(path);if(!before.isFile()||before.isSymbolicLink())throw Error('Unsafe store file');
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const s=fstatSync(fd);if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('Unsafe store file');return readFileSync(fd,'utf8')}
 finally{closeSync(fd)}
}
function atomicWrite(dir,path,body){
 const tmp=join(dir,'.state-'+randomBytes(12).toString('hex')+'.tmp');
 let fd;
 try{
  fd=openSync(tmp,'wx',0o600);writeFileSync(fd,body,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
  renameSync(tmp,path);
  const dfd=openSync(dir,'r');try{fsyncSync(dfd)}finally{closeSync(dfd)}
 }finally{if(fd!==undefined)closeSync(fd);if(existsSync(tmp))unlinkSync(tmp)}
}
export class PrivateStore{
 #dir;#file;#lock;#key;#store;#sync;#closed=false;
 constructor(path,key){
  if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Invalid store key');
  this.#dir=privateDirectory(path);this.#key=Buffer.from(key);
  this.#file=join(this.#dir,'evidence.enc.json');this.#lock=join(this.#dir,'writer.lock');
  // Exclusive lock survives crashes. Never automatically break an uncertain lock.
  const fd=openSync(this.#lock,'wx',0o600);closeSync(fd);
  try{
   let state={version:1,records:[],sync:{}};
   if(existsSync(this.#file)||lstatOrNull(this.#file))state=unseal(readSecure(this.#file),this.#key);
   if(state.version!==1||!Array.isArray(state.records)||!state.sync||typeof state.sync!=='object'||Array.isArray(state.sync))throw Error('Invalid private state');
   this.#store=new MemoryEvidenceStore(r=>validateContract('evidence',r));
   for(const r of state.records)this.#store.put(r);
   this.#sync=new Map(Object.entries(state.sync));
  }catch(err){this.close();throw Error('Cannot open private store',{cause:err})}
 }
 #check(){if(this.#closed)throw Error('Store closed')}
 put(r){this.#check();return this.#store.put(r)}
 all(){this.#check();return this.#store.all()}
 crossPostCandidates(){this.#check();return this.#store.crossPostCandidates()}
 cursor(sourceId){this.#check();return this.#sync.get(sourceId)?.cursor??null}
 assertSource(sourceId,fingerprint){this.#check();const old=this.#sync.get(sourceId);if(old?.source_fingerprint&&old.source_fingerprint!==fingerprint)throw Error('Source identity changed; use a new source ID')}
 coverage(sourceId){this.#check();return structuredClone(this.#sync.get(sourceId)??null)}
 commit(result){
  this.#check();
  if(!result||typeof result.source_id!=='string'||!['complete','partial','error'].includes(result.status)||result.complete!==(result.status==='complete'))throw Error('Invalid sync result');
  const old=this.#sync.get(result.source_id);
  if(result.source_fingerprint!==undefined){if(!/^[a-f0-9]{64}$/.test(result.source_fingerprint))throw Error('Invalid source fingerprint');this.assertSource(result.source_id,result.source_fingerprint)}
  if(!result.complete&&result.cursor!==(old?.cursor??null))throw Error('Partial run cannot advance cursor');
  const next=new Map(this.#sync);
  next.set(result.source_id,{cursor:result.cursor??null,status:result.status,complete:result.complete,observed_at:result.observed_at,last_success_at:result.complete?result.observed_at:old?.last_success_at??null,count:result.count,inserted:result.inserted,coverage:result.coverage??null,source_fingerprint:result.source_fingerprint??old?.source_fingerprint??null});
  // Evidence and its cursor commit in the same authenticated, atomically replaced snapshot.
  atomicWrite(this.#dir,this.#file,seal({version:1,records:this.#store.all(),sync:Object.fromEntries(next)},this.#key));
  this.#sync=next;
 }
 close(){if(!this.#closed){this.#closed=true;this.#key.fill(0);unlinkSync(this.#lock)}}
}
function lstatOrNull(p){try{return lstatSync(p)}catch(e){if(e.code==='ENOENT')return null;throw e}}
